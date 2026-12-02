import "server-only";

/**
 * 레시피 숨기기(화면 낱말 "삭제")·되살리기와 휴지통 (v3 C-4, B3-21). 서버 전용이다.
 *
 * - 숨김은 recipes.hidden_at 칸 하나다. 활성 여부(is_active)와 따로다. 레시피 풀(data/week-store.ts loadRecipePool)이
 *   숨긴 레시피를 "새로 고를 수 없음"으로 넘기므로 새로 짜기·교체 후보·외식 해제 채우기·일요일 초안에서 빠진다.
 *   저장된 식단 칸과 평가는 레시피를 id로 가리키므로 그대로 남는다.
 * - 사용자별: 첫 인자는 요청의 주인이다. 다른 사람의 레시피 번호는 없는 번호와 같은 not_found다.
 * - 테스트는 마지막 인자로 메모리 DB를 넘긴다. 앱에서는 생략한다.
 */
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { recipes } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import { slotsOfMeal } from "../domain/recipe.ts";
import type {
  RecipeTrashView,
  SetRecipeHiddenResult,
} from "../domain/recipe-trash.ts";
import { readRecipeId } from "./recipes.ts";

function recordOf(input: unknown): Record<string, unknown> {
  return typeof input === "object" && input !== null
    ? (input as Record<string, unknown>)
    : {};
}

/**
 * 숨기기(hidden: true)나 되살리기(false)를 저장한다 (B3-21). input은 { recipeId, hidden }이다.
 *
 * - 숨기면 레시피 목록·새로 짜기·교체 후보·외식 해제 채우기·일요일 초안에서 빠진다. 저장된 식단과 평가는 그대로다 (1·2번).
 * - 활성 여부·끼니는 건드리지 않는다. 되살리면 숨기기 전 상태로 목록에 돌아온다 (3번).
 * - 이미 그 상태면 아무것도 바꾸지 않고 ok다. 이미 숨긴 레시피를 또 숨기면 숨긴 시각도 처음 그대로다 (7번).
 * - 같은 이름의 레시피가 목록에 있어도 되살린다 (5번, domain/recipe-trash.ts).
 */
export async function setRecipeHidden(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
): Promise<SetRecipeHiddenResult> {
  const raw = recordOf(input);
  const recipeId = readRecipeId(raw.recipeId);
  if (recipeId === null) return { ok: false, reason: "not_found" };
  if (typeof raw.hidden !== "boolean") {
    return { ok: false, reason: "invalid_input" };
  }
  const hidden = raw.hidden;

  return db.transaction(async (tx) => {
    const [stored] = await tx
      .select({ hiddenAt: recipes.hiddenAt })
      .from(recipes)
      .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId)))
      .for("update");
    if (stored === undefined) return { ok: false, reason: "not_found" };
    if ((stored.hiddenAt !== null) !== hidden) {
      await tx
        .update(recipes)
        .set({ hiddenAt: hidden ? sql`now()` : null })
        .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId)));
    }
    return { ok: true, hidden };
  });
}

/**
 * 휴지통: 그 사람의 숨긴 레시피 (B3-21, 화면 명세(v3) 36.4). 숨긴 시각이 늦은 것부터다.
 */
export async function getRecipeTrashView(
  userId: UserId,
  db: Database = getDb(),
): Promise<RecipeTrashView> {
  const rows = await db
    .select({
      id: recipes.id,
      name: recipes.name,
      meal: recipes.meal,
      mainProtein: recipes.mainProtein,
      isActive: recipes.isActive,
      hiddenAt: recipes.hiddenAt,
    })
    .from(recipes)
    .where(and(eq(recipes.userId, userId), isNotNull(recipes.hiddenAt)))
    .orderBy(desc(recipes.hiddenAt), desc(recipes.id));
  return {
    recipes: rows.flatMap(({ hiddenAt, meal, ...recipe }) =>
      hiddenAt === null
        ? []
        : [
            {
              ...recipe,
              meals: slotsOfMeal(meal),
              hiddenAt: hiddenAt.toISOString(),
            },
          ],
    ),
  };
}
