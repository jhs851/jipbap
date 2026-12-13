import "server-only";

/**
 * 주간 식단을 DB에서 읽고 쓰는 질의. data/week-plan.ts와 data/meal-change.ts가 함께 쓴다.
 * 화면이 직접 부르는 함수는 여기에 없다. 모든 함수는 트랜잭션(tx)이나 DB를 첫 인자로 받는다.
 *
 * v3 B3-09: 식단(weekly_plans)과 레시피(recipes)는 주인(user_id)으로 거른다. 칸(plan_items)은 식단을 거쳐 거른다.
 * planId를 받는 함수는 넘긴 쪽이 그 사용자의 loadSavedWeek로 얻은 값만 넘긴다.
 */
import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { planItems, recipes, weeklyPlans } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import type { RecipeCarbFat } from "../domain/carb-fat-totals.ts";
import { addDays, weekDates } from "../domain/date.ts";
import {
  DAY_SLOTS,
  type MealRef,
  type PlanItem,
  type PlanStatus,
  type WeekBoundary,
  type WeekPlan,
} from "../domain/plan.ts";
import { type PoolRecipe, perMealValue } from "../domain/recipe.ts";
import type { DislikedNotExcludedReason } from "../domain/sunday-draft.ts";
import type { RecentMenuCount } from "../domain/week-balance.ts";

/** 한 주의 칸 수 (7일 × 3끼). */
const ITEMS_PER_WEEK = 21;

/** 식단 쓰기를 한 줄로 세우는 잠금의 첫 번호. 뜻이 있는 숫자가 아니라 이 용도로 정해 둔 값이다. 둘째 번호는 사용자다. */
const PLAN_WRITE_LOCK = 7001;

/**
 * 식단을 바꾸는 트랜잭션의 첫 줄에서 부른다. 다른 식단 쓰기가 끝날 때까지 기다렸다가 진행한다.
 *
 * 쓰기는 "지금 식단을 읽고 → 규칙을 검사하고 → 저장"하는 순서다. 두 요청이 동시에 읽으면
 * 서로의 변경을 모른 채 검사해서, 각자는 규칙을 지켰는데 합치면 어기는 식단이 남을 수 있다
 * (예: 화요일과 수요일 점심을 동시에 같은 메뉴로 교체). 앞뒤 주의 경계까지 보므로 주 하나만 잠가서는 모자란다.
 * 한 사람의 식단 쓰기 전체를 한 줄로 세워도 기다릴 일이 거의 없다.
 *
 * 잠금은 사용자마다다 (v3 B3-09): 번호 두 개짜리 잠금 (PLAN_WRITE_LOCK, 사용자 id의 32비트 해시)이다. 다른 사람의 쓰기는 기다리지 않는다.
 * 두 사용자의 해시가 우연히 같으면 그 둘이 한 줄로 설 뿐이라 결과는 같다.
 * 잠금은 트랜잭션이 끝나면(성공이든 취소든) 저절로 풀린다.
 */
export async function lockPlanWrites(
  tx: Database,
  userId: UserId,
): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(${PLAN_WRITE_LOCK}::int4, ${userLockKeyOf(userId)}::int4)`,
  );
}

/**
 * 사용자 id를 잠금 번호(부호 있는 32비트 정수)로 바꾼다. FNV-1a 32비트 해시다.
 * 문서화되지 않은 Postgres 내부 함수(hashtext)에 기대지 않으려고 앱에서 계산한다. 같은 id면 늘 같은 번호다.
 */
export function userLockKeyOf(userId: UserId): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < userId.length; index++) {
    hash ^= userId.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash | 0;
}

export type SavedWeek = {
  planId: number;
  status: PlanStatus;
  plan: WeekPlan;
  /** 일요일 초안이 싫어하는 재료를 빼지 못한 이유 (B2-15 9·10번). 없으면 null. */
  dislikedNotExcluded: DislikedNotExcludedReason | null;
};

function slotOrder(item: PlanItem): number {
  return DAY_SLOTS.indexOf(item.slot as (typeof DAY_SLOTS)[number]);
}

/** 그 주에 저장된 식단을 읽는다. 없으면 null이다. 칸은 날짜순, 같은 날은 점심·간식·저녁 순서다. */
export async function loadSavedWeek(
  tx: Database,
  userId: UserId,
  weekStart: string,
): Promise<SavedWeek | null> {
  const [row] = await tx
    .select({
      id: weeklyPlans.id,
      status: weeklyPlans.status,
      dislikedNotExcluded: weeklyPlans.dislikedNotExcluded,
    })
    .from(weeklyPlans)
    .where(
      and(eq(weeklyPlans.userId, userId), eq(weeklyPlans.weekStart, weekStart)),
    );
  if (row === undefined) return null;

  const rows = await tx
    .select({
      date: planItems.date,
      slot: planItems.slot,
      kind: planItems.kind,
      recipeId: planItems.recipeId,
      leftoverOfDate: planItems.leftoverOfDate,
      leftoverOfSlot: planItems.leftoverOfSlot,
    })
    .from(planItems)
    .where(eq(planItems.planId, row.id));
  const items = rows
    .map((item): PlanItem => {
      const ref = { date: item.date, slot: item.slot };
      if (item.kind !== "recipe") {
        return { ...ref, kind: item.kind, recipeId: null };
      }
      if (item.recipeId === null) {
        throw new Error(`레시피 칸에 레시피가 없다: ${item.date} ${item.slot}`);
      }
      // 남은 끼니 칸(B3-26)만 leftoverOf를 가진다. 보통 칸에는 항목을 두지 않는다
      return item.leftoverOfDate === null || item.leftoverOfSlot === null
        ? { ...ref, kind: "recipe", recipeId: item.recipeId }
        : {
            ...ref,
            kind: "recipe",
            recipeId: item.recipeId,
            leftoverOf: {
              date: item.leftoverOfDate,
              slot: item.leftoverOfSlot,
            },
          };
    })
    .sort(
      (a, b) => a.date.localeCompare(b.date) || slotOrder(a) - slotOrder(b),
    );
  if (items.length !== ITEMS_PER_WEEK) {
    throw new Error(
      `${weekStart} 주의 식단이 ${ITEMS_PER_WEEK}칸이 아니다: ${items.length}칸`,
    );
  }
  return {
    planId: row.id,
    status: row.status,
    plan: { weekStart, items },
    dislikedNotExcluded: row.dislikedNotExcluded,
  };
}

/**
 * 그 사용자의 레시피 풀. 비활성·숨긴 레시피도 들어 있다 (저장된 식단에 남아 있을 수 있다, S5·B3-21). id순이다.
 * 숨긴 레시피(휴지통, B3-21)는 isActive를 false로 넘긴다: 풀의 isActive는 "새로 고를 수 있는가"라서
 * 새로 짜기·교체 후보·외식 해제 채우기·일요일 초안이 숨긴 레시피를 고르지 않는다. 숨기기 전의 활성 여부는 DB에 그대로 있다.
 */
export async function loadRecipePool(
  tx: Database,
  userId: UserId,
): Promise<PoolRecipe[]> {
  const rows = await tx
    .select({
      id: recipes.id,
      name: recipes.name,
      meal: recipes.meal,
      mainProtein: recipes.mainProtein,
      kcal: recipes.kcal,
      proteinG: recipes.proteinG,
      isActive: recipes.isActive,
      hiddenAt: recipes.hiddenAt,
      twoMeals: recipes.twoMeals,
    })
    .from(recipes)
    .where(eq(recipes.userId, userId))
    .orderBy(asc(recipes.id));
  // 두 끼 레시피(B3-25)는 한 끼 몫(반)을 넘긴다: 생성·판정·교체 후보·하루 합계·기준 조합 수가 모두 한 끼 몫으로 본다
  return rows.map(({ hiddenAt, isActive, kcal, proteinG, ...recipe }) => ({
    ...recipe,
    kcal: perMealValue(kcal, recipe.twoMeals),
    proteinG: perMealValue(proteinG, recipe.twoMeals),
    isActive: isActive && hiddenAt === null,
    inTrash: hiddenAt !== null,
  }));
}

/**
 * 레시피 id별 탄수·지방 (v2 A4, B2-11). 화면용 식단의 칸·하루 합계에 쓴다. 식단 생성은 읽지 않는다 (v2 Q10).
 * 비활성 레시피도 넣는다 (저장된 식단에 남아 있을 수 있다).
 */
export async function loadRecipeCarbFat(
  tx: Database,
  userId: UserId,
): Promise<Map<number, RecipeCarbFat>> {
  const rows = await tx
    .select({
      id: recipes.id,
      carbG: recipes.carbG,
      fatG: recipes.fatG,
      estimated: recipes.carbFatEstimated,
      twoMeals: recipes.twoMeals,
    })
    .from(recipes)
    .where(eq(recipes.userId, userId));
  // 두 끼 레시피(B3-25)는 한 끼 몫
  return new Map(
    rows.map(
      ({ id, twoMeals, carbG, fatG, estimated }) =>
        [
          id,
          {
            carbG: perMealValue(carbG, twoMeals),
            fatG: perMealValue(fatG, twoMeals),
            estimated,
          },
        ] satisfies [number, RecipeCarbFat],
    ),
  );
}

/**
 * 앞 주 일요일과 뒤 주 월요일의 점심·저녁 메뉴 이름 (규칙 2의 주 경계, B-13 6번).
 * 그 주의 식단이 저장돼 있지 않으면 빈 배열이다. 초안이든 확정이든 저장된 식단이면 본다.
 */
export async function loadWeekBoundary(
  tx: Database,
  userId: UserId,
  weekStart: string,
): Promise<WeekBoundary> {
  const previousSunday = addDays(weekStart, -1);
  const nextMonday = addDays(weekStart, 7);
  // 칸(plan_items)에는 레시피의 id만 있어서 이름을 얻으려면 레시피 표와 이어 붙인다 (join).
  // 칸의 주인은 식단을 거쳐 정해진다 (B3-09).
  const rows = await tx
    .select({ date: planItems.date, name: recipes.name })
    .from(planItems)
    .innerJoin(weeklyPlans, eq(planItems.planId, weeklyPlans.id))
    .innerJoin(recipes, eq(planItems.recipeId, recipes.id))
    .where(
      and(
        eq(weeklyPlans.userId, userId),
        inArray(planItems.date, [previousSunday, nextMonday]),
        inArray(planItems.slot, ["lunch", "dinner"]),
      ),
    )
    .orderBy(asc(planItems.date), asc(planItems.id));
  const namesOn = (date: string) =>
    rows.filter((row) => row.date === date).map((row) => row.name);
  return {
    previousSundayMenuNames: namesOn(previousSunday),
    nextMondayMenuNames: namesOn(nextMonday),
  };
}

/** 고르게 쓰기(규칙 10)의 "최근"이 되는 주 수 (★27: 만들 주 바로 앞 4주). */
export const RECENT_WEEKS = 4;

/**
 * 만들 주 바로 앞 4주에 저장된 식단(확정·초안)에서 메뉴 이름별로 점심·저녁 레시피 칸을 센다 (B3-83 1번, ★27).
 * 남은 끼니 칸(B3-26)도 먹은 끼니라 센다. 식단이 없는 주는 셀 칸이 없어 0이다. 간식·치팅·외식·스킵은 세지 않는다.
 * 그 사람의 식단만 센다 (B3-09). 결과에 없는 메뉴는 0번이다.
 */
export async function loadRecentMenuCounts(
  tx: Database,
  userId: UserId,
  weekStart: string,
): Promise<RecentMenuCount[]> {
  const weekStarts = Array.from({ length: RECENT_WEEKS }, (_, index) =>
    addDays(weekStart, -7 * (index + 1)),
  );
  const count = sql<number>`count(*)::int`;
  const rows = await tx
    .select({ name: recipes.name, count })
    .from(planItems)
    .innerJoin(weeklyPlans, eq(planItems.planId, weeklyPlans.id))
    .innerJoin(recipes, eq(planItems.recipeId, recipes.id))
    .where(
      and(
        eq(weeklyPlans.userId, userId),
        eq(recipes.userId, userId),
        inArray(weeklyPlans.weekStart, weekStarts),
        inArray(planItems.slot, ["lunch", "dinner"]),
        eq(planItems.kind, "recipe"),
      ),
    )
    .groupBy(recipes.name)
    .orderBy(asc(recipes.name));
  return rows;
}

/**
 * 그 주의 식단에 "싫어하는 재료를 빼지 못함"의 이유를 적거나(일요일 초안) 비운다(손으로 새로 짜기) (B2-15 9·10번).
 * 식단이 저장된 뒤에 부른다.
 */
export async function setDislikedNotExcluded(
  tx: Database,
  userId: UserId,
  weekStart: string,
  reason: DislikedNotExcludedReason | null,
): Promise<void> {
  await tx
    .update(weeklyPlans)
    .set({ dislikedNotExcluded: reason })
    .where(
      and(eq(weeklyPlans.userId, userId), eq(weeklyPlans.weekStart, weekStart)),
    );
}

/**
 * 칸에 넣을 레시피가 모두 그 사용자의 것인지 본다 (설계 2장 "고른 레시피가 같은 사용자의 것인지 검사", B3-09).
 * 레시피는 그 사용자의 풀에서만 고르므로 어긋나면 넘긴 쪽의 실수다. 오류를 던져 트랜잭션 전체를 취소한다.
 */
async function assertOwnRecipes(
  tx: Database,
  userId: UserId,
  recipeIds: readonly number[],
): Promise<void> {
  const wanted = [...new Set(recipeIds)];
  if (wanted.length === 0) return;
  const owned = await tx
    .select({ id: recipes.id })
    .from(recipes)
    .where(and(eq(recipes.userId, userId), inArray(recipes.id, wanted)));
  if (owned.length !== wanted.length) {
    throw new Error("그 사용자의 것이 아닌 레시피를 칸에 넣으려 했다");
  }
}

/**
 * 그 사용자의 그 주 식단을 새 21칸으로 바꾼다. 식단 줄이 없으면 초안으로 만든다. 있으면 그 줄을 그대로 쓰고 칸만 바꾼다
 * (한 사용자의 같은 주에 식단은 하나뿐이다. 식단 줄을 지우지 않으므로 그 주의 "집에 있음" 체크는 건드리지 않는다).
 */
export async function replaceWeekItems(
  tx: Database,
  userId: UserId,
  plan: WeekPlan,
): Promise<void> {
  // 칸의 날짜가 그 주 안에 있어야 한다는 규칙은 DB가 지키지 못해서 여기서 지킨다 (db/README.md).
  const dates = weekDates(plan.weekStart);
  if (
    plan.items.length !== ITEMS_PER_WEEK ||
    plan.items.some((item) => !dates.includes(item.date))
  ) {
    throw new Error(`${plan.weekStart} 주의 21칸이 아닌 식단은 저장할 수 없다`);
  }

  await assertOwnRecipes(
    tx,
    userId,
    plan.items.flatMap((item) =>
      item.recipeId === null ? [] : [item.recipeId],
    ),
  );

  const [row] = await tx
    .insert(weeklyPlans)
    .values({ userId, weekStart: plan.weekStart })
    .onConflictDoUpdate({
      target: [weeklyPlans.userId, weeklyPlans.weekStart],
      set: { weekStart: plan.weekStart },
    })
    .returning({ id: weeklyPlans.id });
  if (row === undefined) throw new Error("식단을 저장하지 못했다");

  await tx.delete(planItems).where(eq(planItems.planId, row.id));
  await tx.insert(planItems).values(
    plan.items.map((item) => ({
      planId: row.id,
      date: item.date,
      slot: item.slot,
      kind: item.kind,
      recipeId: item.recipeId,
      ...leftoverColumnsOf(validLeftoverOf(plan, item)),
    })),
  );
}

/**
 * 칸의 남은 끼니 표시가 그 식단에서 아직 맞는가 (B3-26). 처음 끼니 칸이 같은 레시피 칸으로 남아 있을 때만 남긴다.
 * 새로 짜기(그대로 둘 날만 넘어온다)처럼 처음 끼니가 바뀐 식단을 통째로 저장할 때, 남은 끼니 칸은 보통 칸이 된다.
 */
function validLeftoverOf(plan: WeekPlan, item: PlanItem): MealRef | null {
  if (item.kind !== "recipe" || !item.leftoverOf) return null;
  const source = item.leftoverOf;
  const first = plan.items.find(
    (other) => other.date === source.date && other.slot === source.slot,
  );
  return first?.kind === "recipe" &&
    first.recipeId === item.recipeId &&
    !first.leftoverOf
    ? source
    : null;
}

function leftoverColumnsOf(source: MealRef | null) {
  return {
    leftoverOfDate: source?.date ?? null,
    leftoverOfSlot:
      source === null || source.slot === "snack" ? null : source.slot,
  };
}

/**
 * 칸 하나를 그 레시피로 바꾼다. planId는 그 사용자의 식단이다. 남은 끼니 표시는 지운다 (보통 칸이 된다, B3-26 7번).
 * leftoverOf를 주면 그 칸을 그 처음 끼니의 남은 끼니 칸으로 만든다 (B3-26, data/leftover.ts만 준다).
 */
export async function setMealRecipe(
  tx: Database,
  userId: UserId,
  planId: number,
  target: MealRef,
  recipeId: number,
  leftoverOf: MealRef | null = null,
): Promise<void> {
  await assertOwnRecipes(tx, userId, [recipeId]);
  await updateMeal(tx, planId, target, {
    kind: "recipe",
    recipeId,
    ...leftoverColumnsOf(leftoverOf),
  });
}

/** 칸 하나를 외식 또는 스킵으로 바꾼다. */
export async function setMealOut(
  tx: Database,
  planId: number,
  target: MealRef,
  kind: "eat_out" | "skip",
): Promise<void> {
  await updateMeal(tx, planId, target, {
    kind,
    recipeId: null,
    ...leftoverColumnsOf(null),
  });
}

async function updateMeal(
  tx: Database,
  planId: number,
  target: MealRef,
  values: Pick<PlanItem, "kind" | "recipeId"> &
    ReturnType<typeof leftoverColumnsOf>,
): Promise<void> {
  const updated = await tx
    .update(planItems)
    .set(values)
    .where(
      and(
        eq(planItems.planId, planId),
        eq(planItems.date, target.date),
        eq(planItems.slot, target.slot),
      ),
    )
    .returning({ id: planItems.id });
  if (updated.length !== 1) {
    throw new Error(`칸을 찾지 못했다: ${target.date} ${target.slot}`);
  }
}

export async function setWeekStatus(
  tx: Database,
  planId: number,
  status: PlanStatus,
): Promise<void> {
  await tx
    .update(weeklyPlans)
    .set({ status })
    .where(eq(weeklyPlans.id, planId));
}

const sameLeftover = (a: PlanItem, b: PlanItem) => {
  const left = a.kind === "recipe" ? (a.leftoverOf ?? null) : null;
  const right = b.kind === "recipe" ? (b.leftoverOf ?? null) : null;
  return left?.date === right?.date && left?.slot === right?.slot;
};

/**
 * 메모리에서 바꾼 식단(after)과 저장된 식단(before)의 다른 칸만 저장한다 (B3-26: 남은 끼니 넣기·옮기기와 그때의 다시 채우기).
 * 레시피 칸과 외식·스킵 칸만 바꾼다. 치팅 칸이 달라지면 넘긴 쪽의 실수라 던진다.
 */
export async function writeChangedItems(
  tx: Database,
  userId: UserId,
  planId: number,
  before: WeekPlan,
  after: WeekPlan,
): Promise<void> {
  for (const item of after.items) {
    const old = before.items.find(
      (other) => other.date === item.date && other.slot === item.slot,
    );
    if (
      old !== undefined &&
      old.kind === item.kind &&
      old.recipeId === item.recipeId &&
      sameLeftover(old, item)
    ) {
      continue;
    }
    if (item.kind === "recipe") {
      await setMealRecipe(
        tx,
        userId,
        planId,
        item,
        item.recipeId,
        item.leftoverOf ?? null,
      );
    } else if (item.kind === "eat_out" || item.kind === "skip") {
      await setMealOut(tx, planId, item, item.kind);
    } else {
      throw new Error(`치팅 칸은 바꾸지 않는다: ${item.date} ${item.slot}`);
    }
  }
}

/**
 * 그 레시피를 가리키는 그 사용자의 남은 끼니 칸을 모두 보통 칸으로 만든다 (B3-25 5번: 두 끼 표시를 끄면 남은 끼니 칸은 보통 칸이 되어
 * 재료가 장보기에 더해진다, 팀 기본값). 바꾼 칸 수를 돌려준다.
 */
export async function clearLeftoversOfRecipe(
  tx: Database,
  userId: UserId,
  recipeId: number,
): Promise<number> {
  const plans = tx
    .select({ id: weeklyPlans.id })
    .from(weeklyPlans)
    .where(eq(weeklyPlans.userId, userId));
  const updated = await tx
    .update(planItems)
    .set({ leftoverOfDate: null, leftoverOfSlot: null })
    .where(
      and(
        eq(planItems.recipeId, recipeId),
        isNotNull(planItems.leftoverOfDate),
        inArray(planItems.planId, plans),
      ),
    )
    .returning({ id: planItems.id });
  return updated.length;
}

/** 그 레시피를 가리키는 그 사용자의 남은 끼니 칸 수 (B3-26, 레시피 한 개 읽기). */
export async function countLeftoversOfRecipe(
  tx: Database,
  userId: UserId,
  recipeId: number,
): Promise<number> {
  const rows = await tx
    .select({ id: planItems.id })
    .from(planItems)
    .innerJoin(weeklyPlans, eq(weeklyPlans.id, planItems.planId))
    .where(
      and(
        eq(weeklyPlans.userId, userId),
        eq(planItems.recipeId, recipeId),
        isNotNull(planItems.leftoverOfDate),
      ),
    );
  return rows.length;
}
