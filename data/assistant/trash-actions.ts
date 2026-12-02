import "server-only";

/**
 * 대화로 레시피를 휴지통으로 숨기기 (v3 B3-33 1번, B3-21). 줄 하나 = setRecipeHidden 하나 (B2-18과 같은 원칙, 저장은 적용에서만).
 *
 * - "오징어볶음 레시피 지워 줘" → 도구 propose_hide_recipe → hide_recipe_by_name → 숨기지 않은 레시피에서 이름으로 찾아 set_recipe_hidden.
 *   하나도 없으면 recipe_not_found, 여럿이면 recipe_ambiguous(후보와 함께). 이미 숨긴 레시피는 찾지 않는다(그래서 recipe_not_found).
 * - 완전 삭제와 되살리기는 대화로 하지 않는다 (팀 기본값 1번): 그런 도구가 없고, 지시문이 앱의 휴지통을 안내하게 한다 (prompt.ts).
 * - 지금 값은 { hidden }이다. 미리 보기와 적용 사이에 바뀌었으면 적용이 changed_since_proposal로 거절한다 (설정 줄과 같다).
 */
import { and, asc, eq } from "drizzle-orm";
import type { Database } from "../../db/database.ts";
import { recipes } from "../../db/schema.ts";
import type { UserId } from "../../domain/account.ts";
import type {
  AssistantActionOutcome,
  RecipeTrashAction,
} from "../../domain/assistant-action.ts";
import { matchByName } from "../../domain/assistant-settings-action.ts";
import { type Slot, slotsOfMeal } from "../../domain/recipe.ts";
import { setRecipeHidden } from "../recipe-trash.ts";

export type HideRecipeRequest = {
  type: "hide_recipe_by_name";
  recipeName: string;
  slot: Slot | null;
};

type Resolved =
  | { ok: true; action: RecipeTrashAction }
  | { ok: false; outcome: Extract<AssistantActionOutcome, { ok: false }> };

/** 이름으로 숨길 레시피를 찾는다. 숨긴 레시피는 후보가 아니다. */
export async function resolveHideRequest(
  tx: Database,
  userId: UserId,
  request: HideRecipeRequest,
): Promise<Resolved> {
  const rows = (
    await tx
      .select({
        id: recipes.id,
        name: recipes.name,
        meal: recipes.meal,
        hiddenAt: recipes.hiddenAt,
      })
      .from(recipes)
      .where(eq(recipes.userId, userId))
      .orderBy(asc(recipes.id))
  ).filter((row) => row.hiddenAt === null);
  const pool =
    request.slot === null
      ? rows
      : rows.filter((row) =>
          slotsOfMeal(row.meal).includes(request.slot as Slot),
        );
  const matched = matchByName(pool, request.recipeName);
  const [first] = matched;
  if (first === undefined) {
    return { ok: false, outcome: { ok: false, reason: "recipe_not_found" } };
  }
  if (matched.length > 1) {
    return {
      ok: false,
      outcome: {
        ok: false,
        reason: "recipe_ambiguous",
        candidates: matched.map((row) => ({
          name: row.name,
          slot: slotsOfMeal(row.meal)[0],
        })),
      },
    };
  }
  return {
    ok: true,
    action: { type: "set_recipe_hidden", recipeId: first.id, hidden: true },
  };
}

/** 줄이 건드리는 지금 값: 그 레시피가 휴지통에 있는가. 레시피가 없으면 exists false. */
export async function loadTrashState(
  tx: Database,
  userId: UserId,
  action: RecipeTrashAction,
): Promise<Record<string, boolean>> {
  const [row] = await tx
    .select({ hiddenAt: recipes.hiddenAt })
    .from(recipes)
    .where(and(eq(recipes.id, action.recipeId), eq(recipes.userId, userId)));
  if (row === undefined) return { exists: false };
  return { hidden: row.hiddenAt !== null };
}

export function runTrashAction(
  tx: Database,
  userId: UserId,
  action: RecipeTrashAction,
) {
  return setRecipeHidden(
    userId,
    { recipeId: action.recipeId, hidden: action.hidden },
    tx,
  );
}
