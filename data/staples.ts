import "server-only";

/**
 * 설정 화면의 상시 재고 품목 읽기와 저장 (B-23). 서버 전용이다.
 *
 * - 읽기: getStapleSettingsView. 품목 줄(해제할 수 있는지 포함)과 추가 줄의 선택 칸이 한 번에 온다.
 * - 쓰기: setStapleIngredient. 품목 하나를 추가하거나 해제한다. 화면은 누를 때마다 바로 부른다 (docs/design.md 5.5).
 *   createStapleIngredient (v3 B3-29): 이름·카테고리로 분량 없는 새 재료를 만들어 상시 재고에 넣는다.
 *   영양 기준·치팅밀 저장(data/settings.ts의 saveSettings, B-05)과는 따로다.
 * - 추가·해제로 바뀌는 것은 ingredients.is_staple 하나뿐이다. 저장된 식단과 "집에 있음" 체크는 건드리지 않는다 (8번).
 *   장보기는 읽을 때마다 지금의 is_staple로 합산하므로, 확정된 주의 장보기도 바로 바뀐다 (3번·4번).
 * - 테스트는 마지막 인자로 메모리 DB를 넘긴다. 앱에서는 생략한다.
 * - 사용자별 (v3 B3-10): 첫 인자는 요청의 주인이다. 그 사람의 재료만 읽고 바꾼다. 다른 사람의 재료 번호는 unknown_ingredient다.
 */
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { ingredients } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import {
  buildStapleSettingsView,
  type CreateStapleIngredientResult,
  parseNewStapleIngredient,
  type SetStapleIngredientInput,
  type SetStapleIngredientResult,
  type StapleSettingsView,
} from "../domain/staple-settings.ts";

/** 설정 화면의 상시 재고 카드에 보일 값을 읽는다. */
export async function getStapleSettingsView(
  userId: UserId,
  db: Database = getDb(),
): Promise<StapleSettingsView> {
  const rows = await db
    .select({
      id: ingredients.id,
      name: ingredients.name,
      unit: ingredients.unit,
      isStaple: ingredients.isStaple,
      isFixedStaple: ingredients.isFixedStaple,
    })
    .from(ingredients)
    .where(eq(ingredients.userId, userId))
    .orderBy(asc(ingredients.id));
  return buildStapleSettingsView(rows);
}

/** 양의 정수나 그런 글자("12")를 id로 읽는다. 선택 칸의 값을 그대로 넘겨도 된다. */
function readIngredientId(value: unknown): number | null {
  const number = typeof value === "string" ? Number(value.trim()) : value;
  if (
    typeof number !== "number" ||
    !Number.isSafeInteger(number) ||
    number <= 0
  ) {
    return null;
  }
  return number;
}

function readInput(input: unknown): SetStapleIngredientInput | null {
  if (typeof input !== "object" || input === null) return null;
  const { ingredientId, isStaple } = input as Record<string, unknown>;
  const id = readIngredientId(ingredientId);
  if (id === null || typeof isStaple !== "boolean") return null;
  return { ingredientId: id, isStaple };
}

/**
 * 재료 하나를 상시 재고로 추가(isStaple: true)하거나 해제(false)한다.
 *
 * - 기본 품목 5개(시드의 분량 없는 재료)는 해제하지 않고 not_removable로 거절한다 (5번, N5). 상시 재고 그대로다.
 *   사용자가 만든 분량 없는 재료는 해제할 수 있다 (v3 B3-29, Q-T3-4 B). 다시 추가할 수도 있다.
 * - 이미 그 상태면(이미 상시 재고인 품목을 다시 추가, 상시 재고가 아닌 품목을 해제) 바뀌는 것 없이 ok다 (7번).
 *   상시 재고는 재료 줄의 참/거짓 칸이라 중복 행이 생길 수 없다.
 * - 없는 재료는 unknown_ingredient. 아무것도 바뀌지 않는다 (7번).
 * - DB 오류는 예외로 던진다. 서버 액션이 잡아 unexpected로 바꾼다 (docs/archive/api.md 6장, V5).
 */
export async function setStapleIngredient(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
): Promise<SetStapleIngredientResult> {
  const parsed = readInput(input);
  if (parsed === null) return { ok: false, reason: "invalid_input" };
  const { ingredientId, isStaple } = parsed;

  return db.transaction(async (tx) => {
    const [ingredient] = await tx
      .select({ isFixedStaple: ingredients.isFixedStaple })
      .from(ingredients)
      .where(
        and(eq(ingredients.id, ingredientId), eq(ingredients.userId, userId)),
      )
      // 확인과 저장 사이에 다른 요청이 같은 재료를 바꾸지 못하게 그 줄을 잡아 둔다.
      .for("update");
    if (ingredient === undefined) {
      return { ok: false, reason: "unknown_ingredient" };
    }
    if (!isStaple && ingredient.isFixedStaple) {
      return { ok: false, reason: "not_removable" };
    }

    await tx
      .update(ingredients)
      .set({ isStaple })
      .where(
        and(eq(ingredients.id, ingredientId), eq(ingredients.userId, userId)),
      );
    return { ok: true, isStaple };
  });
}

/**
 * 설정의 새 재료 만들기 (v3 B3-29). input은 { name, category }다.
 *
 * - 분량 없는(단위 없는) 재료로 만들고 상시 재고에 넣는다. 장보기에는 그 주 식단과 상관없이 "재고 확인"으로 나오고,
 *   레시피 폼의 재료 목록에도 나온다 (1번). 기본 품목이 아니라 상시 재고에서 뺄 수 있다 (4번).
 * - 이름은 앞뒤 공백을 떼고 그 사람 안에서 비교한다. 같은 이름이 있으면 name_taken이고 아무것도 만들지 않는다 (2번).
 *   다른 사람의 같은 이름 재료와는 상관없다. 이름 겹침은 DB의 (user_id, name) 고유 조건이 마지막으로 막는다(동시에 두 번 눌러도 하나).
 * - 쿠팡 검색어는 재료 이름이다 (Q10). 묶음·영양 값은 없다 (분량 없는 재료, 10번).
 */
export async function createStapleIngredient(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
): Promise<CreateStapleIngredientResult> {
  const parsed = parseNewStapleIngredient(input);
  if (!parsed.ok) return parsed;

  const [created] = await db
    .insert(ingredients)
    .values({
      userId,
      name: parsed.name,
      category: parsed.category,
      unit: null,
      isStaple: true,
      isFixedStaple: false,
      coupangQuery: parsed.name,
      packSize: null,
    })
    .onConflictDoNothing({ target: [ingredients.userId, ingredients.name] })
    .returning({ id: ingredients.id, name: ingredients.name });
  if (created === undefined) return { ok: false, reason: "name_taken" };
  return {
    ok: true,
    ingredient: { ...created, removable: true, noAmount: true },
  };
}
