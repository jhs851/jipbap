import "server-only";

/**
 * v2 A3 먹은 뒤 평가 저장·지우기와 메뉴별 이력 (B2-13). 서버 전용이다.
 *
 * - 평가할 수 있는 칸의 판단은 domain/meal-rating.ts가 한다 (이번 주의 오늘·지난 점심·저녁 레시피 칸, v2 Q37·Q38).
 * - 쓰기 함수 하나가 사용자 동작 하나이고 트랜잭션 하나다 (R7). 거절은 값으로 돌려준다.
 * - 테스트는 db에 메모리 DB를, overrides에 오늘을 넘긴다. 앱용 API는 getTodayForApi의 값을 넘긴다.
 * - 첫 인자는 요청의 주인이다 (v3 B3-09). 평가 표(meal_ratings)는 주인 칸이 없고 식단(weekly_plans)을 거쳐 거른다.
 */
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { mealRatings, planItems, recipes, weeklyPlans } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import { weekStartOf } from "../domain/date.ts";
import {
  type ClearMealRatingResult,
  isMealRating,
  type MenuRatingCount,
  type RatingRefusal,
  ratingLockByDate,
  ratingLockOf,
  readRatingTarget,
  type SaveMealRatingResult,
  type StoredMealRating,
} from "../domain/meal-rating.ts";
import type { MealRef, PlanItem } from "../domain/plan.ts";
import { getToday } from "./today.ts";

/** 테스트에서만 넘기는 값. */
export type MealRatingOverrides = {
  /** 오늘 (YYYY-MM-DD). 생략하면 서버의 오늘이다. */
  today?: string;
};

type RatableCell = { planId: number; recipeId: number };

function toPlanItem(
  target: MealRef,
  row: { kind: PlanItem["kind"]; recipeId: number | null },
): PlanItem {
  if (row.kind !== "recipe")
    return { ...target, kind: row.kind, recipeId: null };
  if (row.recipeId === null) {
    throw new Error(`레시피 칸에 레시피가 없다: ${target.date} ${target.slot}`);
  }
  return { ...target, kind: "recipe", recipeId: row.recipeId };
}

/** 칸을 찾아 평가할 수 있는지 본다. 평가할 수 있으면 그 칸의 식단 id와 레시피 id를 돌려준다. */
async function findRatableCell(
  tx: Database,
  userId: UserId,
  target: MealRef,
  today: string,
): Promise<
  { ok: true; cell: RatableCell } | { ok: false; reason: RatingRefusal }
> {
  const byDate = ratingLockByDate(target, today);
  if (byDate !== null) return { ok: false, reason: byDate };

  const [row] = await tx
    .select({
      planId: weeklyPlans.id,
      kind: planItems.kind,
      recipeId: planItems.recipeId,
    })
    .from(weeklyPlans)
    .innerJoin(
      planItems,
      and(
        eq(planItems.planId, weeklyPlans.id),
        eq(planItems.date, target.date),
        eq(planItems.slot, target.slot),
      ),
    )
    .where(
      and(
        eq(weeklyPlans.userId, userId),
        eq(weeklyPlans.weekStart, weekStartOf(target.date)),
      ),
    );
  if (row === undefined) return { ok: false, reason: "no_plan" };

  const item = toPlanItem(target, row);
  const lock = ratingLockOf(item, today);
  if (lock !== null) return { ok: false, reason: lock };
  // ratingLockOf가 null이면 레시피 칸이다
  if (item.kind !== "recipe") return { ok: false, reason: "not_recipe_cell" };
  return { ok: true, cell: { planId: row.planId, recipeId: item.recipeId } };
}

/**
 * 끼니 하나에 평가를 저장한다 (B2-13 1·2번). input은 { date, slot, rating }이다.
 * 이미 평가가 있으면 새 평가로 바꾼다 (한 끼에 하나, v2 Q38). 평가는 그 칸의 지금 레시피에 붙는다.
 */
export async function saveMealRating(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
  overrides: MealRatingOverrides = {},
): Promise<SaveMealRatingResult> {
  const target = readRatingTarget(input);
  const rating = (input as { rating?: unknown } | null)?.rating;
  if (target === null || !isMealRating(rating)) {
    return { ok: false, reason: "invalid_input" };
  }
  const today = overrides.today ?? (await getToday());

  return db.transaction(async (tx) => {
    const found = await findRatableCell(tx, userId, target, today);
    if (!found.ok) return found;
    const values = {
      planId: found.cell.planId,
      date: target.date,
      slot: target.slot as "lunch" | "dinner",
      recipeId: found.cell.recipeId,
      rating,
    };
    await tx
      .insert(mealRatings)
      .values(values)
      .onConflictDoUpdate({
        target: [mealRatings.planId, mealRatings.date, mealRatings.slot],
        set: { recipeId: values.recipeId, rating, ratedAt: sql`now()` },
      });
    return { ok: true, rating };
  });
}

/**
 * 끼니 하나의 평가를 지운다 (B2-13 2번). input은 { date, slot }이다.
 * 평가가 없던 칸도 ok다. 평가할 수 없는 칸(과거 주, 미래, 간식, 치팅·외식·스킵)은 저장과 같은 사유로 거절한다.
 */
export async function clearMealRating(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
  overrides: MealRatingOverrides = {},
): Promise<ClearMealRatingResult> {
  const target = readRatingTarget(input);
  if (target === null) return { ok: false, reason: "invalid_input" };
  const today = overrides.today ?? (await getToday());

  return db.transaction(async (tx) => {
    const found = await findRatableCell(tx, userId, target, today);
    if (!found.ok) return found;
    await tx
      .delete(mealRatings)
      .where(
        and(
          eq(mealRatings.planId, found.cell.planId),
          eq(mealRatings.date, target.date),
          eq(mealRatings.slot, target.slot as "lunch" | "dinner"),
        ),
      );
    return { ok: true };
  });
}

/** 한 식단의 평가 전부. 화면용 식단(getWeekPlanView)이 칸에 붙인다. planId는 그 사용자의 loadSavedWeek로 얻은 값이다. */
export async function loadMealRatings(
  tx: Database,
  planId: number,
): Promise<StoredMealRating[]> {
  return tx
    .select({
      date: mealRatings.date,
      slot: mealRatings.slot,
      recipeId: mealRatings.recipeId,
      rating: mealRatings.rating,
    })
    .from(mealRatings)
    .where(eq(mealRatings.planId, planId));
}

/**
 * 메뉴별 평가 이력 (B2-13 4번). 메뉴(레시피의 지금 이름)마다 "또 먹을래"와 "별로" 횟수다.
 * - 점심과 저녁의 같은 이름은 같은 메뉴로 센다 (SPEC 3장 규칙 2·9가 메뉴 이름 기준).
 * - 칸의 레시피가 평가 뒤에 바뀐 평가는 세지 않는다 (그 칸에서 그 메뉴를 먹지 않은 것이 됐다).
 * - 비활성 레시피의 평가도 센다. 평가가 없는 메뉴는 목록에 없다. 이름순(DB 정렬)이다.
 * - 그 사용자의 식단에 붙은 평가만 센다 (B3-09).
 */
export async function getMenuRatingHistory(
  userId: UserId,
  db: Database = getDb(),
): Promise<MenuRatingCount[]> {
  const rows = await db
    .select({
      name: recipes.name,
      again: sql<number>`count(*) filter (where ${mealRatings.rating} = 'again')::int`,
      meh: sql<number>`count(*) filter (where ${mealRatings.rating} = 'meh')::int`,
    })
    .from(mealRatings)
    .innerJoin(
      planItems,
      and(
        eq(planItems.planId, mealRatings.planId),
        eq(planItems.date, mealRatings.date),
        eq(planItems.slot, mealRatings.slot),
        eq(planItems.recipeId, mealRatings.recipeId),
      ),
    )
    .innerJoin(
      weeklyPlans,
      and(
        eq(weeklyPlans.id, mealRatings.planId),
        eq(weeklyPlans.userId, userId),
      ),
    )
    .innerJoin(recipes, eq(recipes.id, mealRatings.recipeId))
    .groupBy(recipes.name)
    .orderBy(recipes.name);
  return rows;
}
