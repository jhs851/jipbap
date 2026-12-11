import "server-only";

/**
 * 대화로 새 재료 만들기 줄 (v3 묶음 바 B3-64, docs/api-v3.md 14.3, design-v3 57장). 서버 전용이다. 값·타입은
 * domain/assistant-ingredient-action.ts.
 *
 * - resolveNewIngredient: AI가 말한 이름·카테고리·단위를 검사해 create_ingredient 줄로 정한다. 같은 이름(앞뒤 공백을 뗀 글자 그대로,
 *   설정 새 재료 C-5와 같은 비교)이 있으면 ingredient_exists, 단위가 목록 밖이면 unsupported_unit.
 * - resolveNewIngredientDependent: 상시 재고·검색어 도구가 같은 목록의 새 재료를 가리키면(이름이 공백·대소문자 무시로 같음) 이름으로
 *   가리키는 기대는 줄로 정한다. 새 재료는 적용 때 처음 생겨 미리 보기의 번호가 적용 때와 다르기 때문이다.
 * - runIngredientChatAction: 줄 하나 = 쓰기 하나. 새 재료는 상시 재고가 아닌 재료로 만들고(상시 재고는 기대는 줄이 넣는다),
 *   기대는 줄은 기존 함수(setStapleIngredient·setIngredientCoupangQuery)를 그 이름의 재료 번호로 부른다.
 * - loadIngredientChatState: 줄이 건드리는 값(이름으로 찾은 재료). 적용의 기준(basis)과 확인 화면의 fields에 쓴다.
 *   그사이 같은 이름 재료가 생기면 기준이 달라 changed_since_proposal이다 (design-v3 57.4).
 * - 사용자별: userId는 요청의 주인이다. 그 사람의 재료에서만 찾고 만든다.
 */
import { and, eq } from "drizzle-orm";
import type { Database } from "../../db/database.ts";
import { ingredients } from "../../db/schema.ts";
import type { UserId } from "../../domain/account.ts";
import type { AssistantActionOutcome } from "../../domain/assistant-action.ts";
import {
  type IngredientChatAction,
  type IngredientChatOutcome,
  type IngredientChatRequest,
  ingredientUnitOf,
} from "../../domain/assistant-ingredient-action.ts";
import {
  normalizeEntityName,
  type SettingsActionRequest,
} from "../../domain/assistant-settings-action.ts";
import { INGREDIENT_NAME_MAX_LENGTH } from "../../domain/ingredient.ts";
import { setIngredientCoupangQuery } from "../ingredient-query.ts";
import { setStapleIngredient } from "../staples.ts";

type Refused = Extract<AssistantActionOutcome, { ok: false }>;
type Resolved =
  | { ok: true; action: IngredientChatAction }
  | { ok: false; outcome: Refused };

type Value = string | number | boolean | null;

async function ingredientByName(tx: Database, userId: UserId, name: string) {
  const [row] = await tx
    .select({
      id: ingredients.id,
      name: ingredients.name,
      category: ingredients.category,
      unit: ingredients.unit,
      isStaple: ingredients.isStaple,
      coupangQuery: ingredients.coupangQuery,
    })
    .from(ingredients)
    .where(and(eq(ingredients.userId, userId), eq(ingredients.name, name)));
  return row;
}

/** 그 사람에게 이 이름(글자 그대로)의 재료가 있는가. 적용이 기대는 줄의 새 재료가 빠졌는지 볼 때 쓴다. */
export async function hasIngredientNamed(
  tx: Database,
  userId: UserId,
  name: string,
): Promise<boolean> {
  return (await ingredientByName(tx, userId, name)) !== undefined;
}

/** propose_create_ingredient → create_ingredient. 이름 검사는 설정 새 재료(parseNewStapleIngredient)와 같다. */
export async function resolveNewIngredient(
  tx: Database,
  userId: UserId,
  request: IngredientChatRequest,
): Promise<Resolved> {
  const name = request.name.trim();
  if (name === "" || [...name].length > INGREDIENT_NAME_MAX_LENGTH) {
    return {
      ok: false,
      outcome: {
        ok: false,
        reason: "invalid_input",
        errors: [
          { field: "name", code: name === "" ? "required" : "too_long" },
        ],
      },
    };
  }
  const unit = ingredientUnitOf(request.unit);
  if (unit === undefined) {
    return {
      ok: false,
      outcome: {
        ok: false,
        reason: "unsupported_unit",
        currentValues: [{ field: "unit", value: request.unit }],
      },
    };
  }
  if ((await ingredientByName(tx, userId, name)) !== undefined) {
    return { ok: false, outcome: { ok: false, reason: "ingredient_exists" } };
  }
  return {
    ok: true,
    action: {
      type: "create_ingredient",
      name,
      category: request.category,
      unit,
    },
  };
}

/**
 * 상시 재고·검색어 도구가 같은 목록의 새 재료를 가리키면 기대는 줄로 정한다. 가리키지 않으면 null(지금처럼 기존 재료에서 찾는다).
 * created: 이 목록에서 앞서 만든 새 재료 (공백·대소문자를 뗀 이름 → 만든 이름).
 */
export function resolveNewIngredientDependent(
  request: Extract<
    SettingsActionRequest,
    { type: "set_staple_by_name" | "update_ingredient" }
  >,
  created: ReadonlyMap<string, string>,
): Resolved | null {
  const name = created.get(normalizeEntityName(request.ingredientName));
  if (name === undefined) return null;
  if (request.type === "set_staple_by_name") {
    return {
      ok: true,
      action: {
        type: "set_new_ingredient_staple",
        ingredientName: name,
        isStaple: request.isStaple,
      },
    };
  }
  if (request.changesNutrition) {
    return {
      ok: false,
      outcome: { ok: false, reason: "ingredient_nutrition_locked" },
    };
  }
  // 새 재료의 검색어는 이름이다. 비우라는 말·같은 검색어면 바뀌는 것이 없다
  const wanted = request.coupangQuery?.trim() ?? "";
  if (wanted === "" || wanted === name) {
    return {
      ok: false,
      outcome: {
        ok: false,
        reason: "already_set",
        currentValues: [{ field: "coupangQuery", value: name }],
      },
    };
  }
  return {
    ok: true,
    action: {
      type: "set_new_ingredient_query",
      ingredientName: name,
      coupangQuery: wanted,
    },
  };
}

/** 줄 하나를 돌린다. tx는 바깥 트랜잭션(미리 보기면 되돌리고, 적용이면 커밋). */
export async function runIngredientChatAction(
  tx: Database,
  userId: UserId,
  action: IngredientChatAction,
): Promise<AssistantActionOutcome> {
  switch (action.type) {
    case "create_ingredient": {
      const [created] = await tx
        .insert(ingredients)
        .values({
          userId,
          name: action.name,
          category: action.category,
          unit: action.unit,
          // 상시 재고는 기대는 줄(set_new_ingredient_staple)이 넣는다: 사람이 그 줄만 뺄 수 있게 (design-v3 57.0-2)
          isStaple: false,
          isFixedStaple: false,
          coupangQuery: action.name,
          packSize: null,
        })
        .onConflictDoNothing({ target: [ingredients.userId, ingredients.name] })
        .returning({ id: ingredients.id });
      if (created === undefined) return { ok: false, reason: "name_taken" };
      const outcome: IngredientChatOutcome = {
        ok: true,
        ingredient: {
          name: action.name,
          category: action.category,
          unit: action.unit,
        },
      };
      return outcome;
    }
    case "set_new_ingredient_staple":
    case "set_new_ingredient_query": {
      const row = await ingredientByName(tx, userId, action.ingredientName);
      if (row === undefined) {
        return { ok: false, reason: "new_ingredient_missing" };
      }
      return action.type === "set_new_ingredient_staple"
        ? setStapleIngredient(
            userId,
            { ingredientId: row.id, isStaple: action.isStaple },
            tx,
          )
        : setIngredientCoupangQuery(
            userId,
            { ingredientId: row.id, coupangQuery: action.coupangQuery },
            tx,
          );
    }
  }
}

/** 그 줄이 건드리는 지금 값. 재료가 없으면 null 값들. 번호는 넣지 않는다(미리 보기와 적용에서 다르다). */
export async function loadIngredientChatState(
  tx: Database,
  userId: UserId,
  action: IngredientChatAction,
): Promise<Record<string, Value>> {
  const name =
    action.type === "create_ingredient" ? action.name : action.ingredientName;
  const row = await ingredientByName(tx, userId, name);
  switch (action.type) {
    case "create_ingredient":
      return {
        name: row?.name ?? null,
        category: row?.category ?? null,
        unit: row?.unit ?? null,
      };
    case "set_new_ingredient_staple":
      return { isStaple: row?.isStaple ?? null };
    case "set_new_ingredient_query":
      return { coupangQuery: row?.coupangQuery ?? null };
  }
}
