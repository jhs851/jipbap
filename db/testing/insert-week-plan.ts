/**
 * 메뉴 이름으로 적은 한 주 식단을 DB에 넣는다. 테스트의 시작 상태를 만드는 데 쓴다.
 * data/ 테스트(메모리 DB)와 E2E 준비 함수(db/e2e/)가 함께 쓴다. 앱 코드는 쓰지 않는다.
 *
 * 규칙 검사를 하지 않는다. 적은 그대로 들어간다 (규칙을 어긴 식단도 만들 수 있어야 테스트할 수 있다).
 * 같은 주에 식단이 이미 있으면 지우고 새로 넣는다.
 */
import { and, eq, isNull } from "drizzle-orm";
import { weekDates } from "../../domain/date.ts";
import { DAY_SLOTS, type PlanStatus } from "../../domain/plan.ts";
import { WEEKDAYS, type Weekday } from "../../domain/settings.ts";
import type { Database } from "../database.ts";
import { planItems, recipes, weeklyPlans } from "../schema.ts";

/** 칸 하나: 메뉴 이름, 또는 "cheat" / "eat_out" / "skip". */
export type MealSpec = string;

/** 하루: [점심, 간식, 저녁]. */
export type DaySpec = readonly [MealSpec, MealSpec, MealSpec];

export type WeekPlanSpec = {
  /** 그 주의 월요일. */
  weekStart: string;
  /** 생략하면 초안이다. */
  status?: PlanStatus;
  days: Record<Weekday, DaySpec>;
  /**
   * 식단의 주인 (v3 B3-09). 그 사람의 레시피에서 이름을 찾는다.
   * 생략하면 레시피 표의 주인이 한 명일 때 그 사람이다 (주인 없는 E2E DB는 주인 없음). 주인이 둘 이상이면 적어야 한다.
   */
  userId?: string;
};

const NON_RECIPE_KINDS = ["cheat", "eat_out", "skip"] as const;
type NonRecipeKind = (typeof NON_RECIPE_KINDS)[number];

function isNonRecipeKind(spec: MealSpec): spec is NonRecipeKind {
  return NON_RECIPE_KINDS.includes(spec as NonRecipeKind);
}

export async function insertWeekPlan(
  db: Database,
  spec: WeekPlanSpec,
): Promise<void> {
  const dates = weekDates(spec.weekStart);
  const userId = spec.userId ?? (await soleRecipeOwner(db));
  const ownedBy = (
    column: typeof recipes.userId | typeof weeklyPlans.userId,
  ) => (userId === null ? isNull(column) : eq(column, userId));
  const pool = await db
    .select({ id: recipes.id, slot: recipes.slot, name: recipes.name })
    .from(recipes)
    .where(ownedBy(recipes.userId));

  await db.transaction(async (tx) => {
    await tx
      .delete(weeklyPlans)
      .where(
        and(
          eq(weeklyPlans.weekStart, spec.weekStart),
          ownedBy(weeklyPlans.userId),
        ),
      );
    const [plan] = await tx
      .insert(weeklyPlans)
      .values({
        weekStart: spec.weekStart,
        status: spec.status ?? "draft",
        // 주인 없는 식단은 user_id를 비워 둘 수 있는 옛 모양 DB(마이그레이션 테스트)에서만 생긴다. 형만 맞춘다
        userId: userId as string,
      })
      .returning({ id: weeklyPlans.id });
    if (plan === undefined) throw new Error("식단을 넣지 못했다");

    await tx.insert(planItems).values(
      WEEKDAYS.flatMap((weekday, dayIndex) =>
        DAY_SLOTS.map((slot, slotIndex) => {
          const meal = spec.days[weekday][slotIndex];
          const base = { planId: plan.id, date: dates[dayIndex], slot };
          if (isNonRecipeKind(meal)) {
            return { ...base, kind: meal, recipeId: null };
          }
          // 같은 이름이 점심과 저녁에 따로 있어서 끼니까지 맞춰 찾는다.
          const recipe = pool.find(
            (candidate) => candidate.slot === slot && candidate.name === meal,
          );
          if (recipe === undefined) {
            throw new Error(`DB에 없는 레시피다: ${slot} "${meal}"`);
          }
          return { ...base, kind: "recipe" as const, recipeId: recipe.id };
        }),
      ),
    );
  });
}

/** 레시피 표의 주인. 주인 없는 줄만 있으면 null이고, 주인이 둘 이상이면 넘긴 쪽이 userId를 적어야 한다. */
async function soleRecipeOwner(db: Database): Promise<string | null> {
  const rows = await db
    .selectDistinct({ userId: recipes.userId })
    .from(recipes);
  if (rows.length > 1) {
    throw new Error(
      "레시피의 주인이 둘 이상이다. insertWeekPlan에 userId를 적는다",
    );
  }
  return rows[0]?.userId ?? null;
}
