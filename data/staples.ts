import "server-only";

/**
 * 설정 화면의 상시 재고 품목 읽기와 저장 (B-23). 서버 전용이다.
 *
 * - 읽기: getStapleSettingsView. 품목 줄(해제할 수 있는지 포함)과 추가 줄의 선택 칸이 한 번에 온다.
 * - 쓰기: setStapleIngredient. 품목 하나를 추가하거나 해제한다. 화면은 누를 때마다 바로 부른다 (docs/design.md 5.5).
 *   영양 기준·치팅밀 저장(data/settings.ts의 saveSettings, B-05)과는 따로다.
 * - 바뀌는 것은 ingredients.is_staple 하나뿐이다. 저장된 식단과 "집에 있음" 체크는 건드리지 않는다 (8번).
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
  isRemovableStaple,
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
 * - 분량을 정하지 않는 5개는 해제하지 않고 not_removable로 거절한다 (5번, N5). 상시 재고 그대로다.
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
      .select({ unit: ingredients.unit })
      .from(ingredients)
      .where(
        and(eq(ingredients.id, ingredientId), eq(ingredients.userId, userId)),
      )
      // 확인과 저장 사이에 다른 요청이 같은 재료를 바꾸지 못하게 그 줄을 잡아 둔다.
      .for("update");
    if (ingredient === undefined) {
      return { ok: false, reason: "unknown_ingredient" };
    }
    if (!isStaple && !isRemovableStaple(ingredient.unit)) {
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
