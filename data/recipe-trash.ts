import "server-only";

/**
 * 레시피 숨기기(화면 낱말 "삭제")·되살리기, 휴지통, 완전 삭제, 기준 조합 수 (v3 C-4, B3-21·B3-22). 서버 전용이다.
 *
 * - 숨김은 recipes.hidden_at 칸 하나다. 활성 여부(is_active)와 따로다. 레시피 풀(data/week-store.ts loadRecipePool)이
 *   숨긴 레시피를 "새로 고를 수 없음"으로 넘기므로 새로 짜기·교체 후보·외식 해제 채우기·일요일 초안에서 빠진다.
 *   저장된 식단 칸과 평가는 레시피를 id로 가리키므로 그대로 남는다.
 * - 완전 삭제는 휴지통에 있고 쓰인 적 없는(식단 칸·평가가 가리키지 않는) 레시피만 한다. 재료와 그 쿠팡 상품·상시 재고는 남는다.
 * - 사용자별: 첫 인자는 요청의 주인이다. 다른 사람의 레시피 번호는 없는 번호와 같은 not_found다.
 * - 테스트는 마지막 인자로 메모리 DB를 넘긴다. 앱에서는 생략한다.
 */
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { mealRatings, planItems, recipes } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import { type HidePreview, previewHide } from "../domain/daily-combos.ts";
import { slotsOfMeal } from "../domain/recipe.ts";
import type {
  PurgeRecipeResult,
  RecipeTrashView,
  SetRecipeHiddenResult,
} from "../domain/recipe-trash.ts";
import { loadBlankAmountRecipeIds, readRecipeId } from "./recipes.ts";
import { getSettings } from "./settings.ts";
import { loadRecipePool } from "./week-store.ts";

function recordOf(input: unknown): Record<string, unknown> {
  return typeof input === "object" && input !== null
    ? (input as Record<string, unknown>)
    : {};
}

/**
 * 그 레시피를 가리키는 식단 칸이나 평가가 있는가 ("쓰인 적 있는 레시피"). recipes 표를 읽는 select 안에서 쓴다.
 * 식단 칸·평가는 레시피 주인의 식단에만 있다. drizzle은 한 표 select에서 칸 이름의 표 이름을 빼므로
 * 바깥 레시피 줄을 "recipes".id로 직접 적는다 (빼면 안쪽 표의 id로 읽힌다).
 */
const usedBy = sql<boolean>`(exists (select 1 from ${planItems} as used_item where used_item.recipe_id = ${recipes}.id) or exists (select 1 from ${mealRatings} as used_rating where used_rating.recipe_id = ${recipes}.id))`;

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
 * 레시피마다 완전 삭제할 수 있는지(canPurge, B3-22 2번)가 온다.
 */
export async function getRecipeTrashView(
  userId: UserId,
  db: Database = getDb(),
): Promise<RecipeTrashView> {
  const blank = await loadBlankAmountRecipeIds(db, userId);
  const rows = await db
    .select({
      id: recipes.id,
      name: recipes.name,
      meal: recipes.meal,
      mainProtein: recipes.mainProtein,
      isActive: recipes.isActive,
      twoMeals: recipes.twoMeals,
      hiddenAt: recipes.hiddenAt,
      used: usedBy,
    })
    .from(recipes)
    .where(and(eq(recipes.userId, userId), isNotNull(recipes.hiddenAt)))
    .orderBy(desc(recipes.hiddenAt), desc(recipes.id));
  return {
    recipes: rows.flatMap(({ hiddenAt, meal, used, ...recipe }) =>
      hiddenAt === null
        ? []
        : [
            {
              ...recipe,
              meals: slotsOfMeal(meal),
              ...(blank.has(recipe.id) ? { hasBlankAmount: true } : {}),
              hiddenAt: hiddenAt.toISOString(),
              canPurge: !used,
            },
          ],
    ),
  };
}

/**
 * 완전 삭제 (B3-22). input은 { recipeId }다. 휴지통에 있고 쓰인 적 없는 레시피만 지운다.
 *
 * - 레시피와 그 재료 줄(recipe_ingredients, on delete cascade)이 지워진다. 재료 자체와 그 쿠팡 상품·상시 재고는 남는다 (1번).
 * - 식단 칸(과거·이번·미래 주)이나 평가가 가리키면 recipe_in_use이고 아무것도 지우지 않는다 (2번).
 * - 숨기지 않은 레시피는 not_in_trash다 (3번). 휴지통을 거쳐야 한다.
 * - 레시피 줄을 잠그고 확인한다. 그 사이 식단 칸이 이 레시피를 가리키려면 같은 줄의 잠금을 기다리므로(외래 키), 확인과 지우기가 엇갈리지 않는다.
 */
export async function purgeRecipe(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
): Promise<PurgeRecipeResult> {
  const recipeId = readRecipeId(recordOf(input).recipeId);
  if (recipeId === null) return { ok: false, reason: "not_found" };

  return db.transaction(async (tx) => {
    const [stored] = await tx
      .select({ hiddenAt: recipes.hiddenAt })
      .from(recipes)
      .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId)))
      .for("update");
    if (stored === undefined) return { ok: false, reason: "not_found" };
    if (stored.hiddenAt === null) return { ok: false, reason: "not_in_trash" };
    const [usage] = await tx
      .select({ used: usedBy })
      .from(recipes)
      .where(eq(recipes.id, recipeId));
    if (usage?.used !== false) return { ok: false, reason: "recipe_in_use" };
    await tx
      .delete(recipes)
      .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId)));
    return { ok: true };
  });
}

/**
 * 숨기기 전 확인 창의 기준 조합 수 (B3-22 4번, 화면 명세(v3) 36.2). 지금 값과 그 레시피를 숨긴 뒤 값이다.
 * 아무것도 바꾸지 않는다. 그런 레시피가 없으면 null이다. 이미 숨긴 레시피면 두 값이 같다.
 * 그 사람의 지금 하루 기준(설정)으로 센다 (6번). 비활성·숨긴 레시피는 세지 않는다.
 */
export async function getHidePreview(
  userId: UserId,
  recipeId: unknown,
  db: Database = getDb(),
): Promise<HidePreview | null> {
  const id = readRecipeId(recipeId);
  if (id === null) return null;
  return db.transaction(
    async (tx) => {
      const pool = await loadRecipePool(tx, userId);
      if (!pool.some((recipe) => recipe.id === id)) return null;
      return previewHide(pool, id, await getSettings(userId, tx));
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
