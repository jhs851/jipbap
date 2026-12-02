import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { recipes, settings, weeklyPlans } from "../db/schema.ts";
import { seedUserDefaults } from "../db/seed/seed-database.ts";
import { SEED_SETTINGS } from "../db/seed/settings.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import {
  insertApprovedUser,
  seedTestOwner,
  TEST_OWNER,
} from "../db/testing/test-owner.ts";
import type { UserId } from "../domain/account.ts";
import type { MealRef } from "../domain/plan.ts";
import type { Weekday } from "../domain/settings.ts";
import { getLeftoverTargets, placeLeftover } from "./leftover.ts";
import { saveMealOut, saveMealSwap } from "./meal-change.ts";
import { saveMealRating } from "./meal-rating.ts";
import { setRecipeHidden } from "./recipe-trash.ts";
import { getRecipeEditView, updateRecipe } from "./recipes.ts";
import { getShoppingListViewForApp } from "./shopping-list.ts";
import { createSeededDatabase } from "./testing/seeded-database.ts";
import {
  confirmWeekPlan,
  getWeekPlanView,
  regenerateWeekPlan,
} from "./week-plan.ts";
import { loadSavedWeek } from "./week-store.ts";

// B3-26 남은 끼니 고르기·옮기기·되돌리기. 주는 2026-12-07(월)~12-13(일), 치팅은 일요일 점심,
// 처음 끼니는 수요일(12-09) 점심 "두부 김치찌개 + 밥"(두 끼, 두 끼 몫 1,400 kcal·100 g, 재료 두 배).
// 오늘은 따로 적지 않으면 2026-12-08(화, 같은 주).

const WEEK = "2026-12-07";
const NEXT_WEEK = "2026-12-14";
const TUE = "2026-12-08";
const WED = "2026-12-09";
const THU = "2026-12-10";
const FRI = "2026-12-11";
const SUN = "2026-12-13";
const STEW = "두부 김치찌개 + 밥";
const SHAKE = "셰이크 2스쿱 + 바나나";
const at = { today: TUE };
const Y = "user-y" as UserId;

const FIRST: MealRef = { date: WED, slot: "lunch" };

/** 규칙을 지키는 한 주. 수요일 점심이 두부 김치찌개, 목요일 저녁은 제육볶음. */
const DAYS: Record<Weekday, DaySpec> = {
  mon: ["소고기 등심 + 밥", SHAKE, "돼지 목살 구이 + 밥"],
  tue: ["오징어볶음 + 밥", SHAKE, "닭가슴살 스테이크 + 밥"],
  wed: [STEW, SHAKE, "연어 구이 + 밥"],
  thu: ["소고기 안심 + 밥", SHAKE, "제육볶음 + 밥"],
  fri: ["차돌박이 숙주볶음 + 밥", SHAKE, "대구 구이 + 밥"],
  sat: ["새우 볶음 + 밥", SHAKE, "돼지 목살 구이 + 밥"],
  sun: ["cheat", SHAKE, "닭가슴살 스테이크 + 밥"],
};

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
  await insertApprovedUser(test.db, Y);
});

beforeEach(async () => {
  await test.db.delete(weeklyPlans);
  await test.db.delete(recipes);
  await seedTestOwner(test.db);
  await seedUserDefaults(test.db, Y);
  await test.db.update(settings).set(SEED_SETTINGS);
  await insertWeekPlan(test.db, {
    userId: TEST_OWNER,
    weekStart: WEEK,
    days: DAYS,
  });
  await makeTwoMeals(STEW);
});

afterAll(async () => {
  await test.close();
});

async function recipeIdOf(name: string) {
  const rows = await test.db
    .select({ id: recipes.id })
    .from(recipes)
    .where(and(eq(recipes.userId, TEST_OWNER), eq(recipes.name, name)));
  if (rows[0] === undefined) throw new Error(`레시피가 없다: ${name}`);
  return rows[0].id;
}

/** 그 레시피를 두 끼(두 끼 몫 1,400 kcal·100 g)로 바꾼다. */
async function makeTwoMeals(name: string) {
  await test.db
    .update(recipes)
    .set({ twoMeals: true, kcal: 1400, proteinG: 100 })
    .where(and(eq(recipes.userId, TEST_OWNER), eq(recipes.name, name)));
}

async function place(target: MealRef, first: MealRef = FIRST, today = TUE) {
  return placeLeftover(
    TEST_OWNER,
    { ...first, targetDate: target.date, targetSlot: target.slot },
    test.db,
    { today },
  );
}

async function plan() {
  const saved = await loadSavedWeek(test.db, TEST_OWNER, WEEK);
  if (saved === null) throw new Error("식단이 없다");
  return saved.plan;
}

async function cell(ref: MealRef) {
  const item = (await plan()).items.find(
    (other) => other.date === ref.date && other.slot === ref.slot,
  );
  if (item === undefined) throw new Error("칸이 없다");
  return item;
}

async function view(today = TUE) {
  return getWeekPlanView(TEST_OWNER, WEEK, test.db, { today });
}

async function mealView(ref: MealRef, today = TUE) {
  const meal = (await view(today)).plan?.days
    .flatMap((day) => day.meals)
    .find((other) => other.date === ref.date && other.slot === ref.slot);
  if (meal === undefined) throw new Error("칸이 없다");
  return meal;
}

async function shoppingAmounts() {
  const list = await getShoppingListViewForApp(TEST_OWNER, WEEK, test.db, at);
  const amounts = new Map<string, number>();
  for (const item of list.list?.categories.flatMap((group) => group.items) ??
    []) {
    if (item.kind === "quantity") amounts.set(item.name, item.neededAmount);
  }
  return amounts;
}

describe("B3-26 1번: 목요일 저녁을 남은 끼니 칸으로", () => {
  it("메뉴가 두부 김치찌개(남은 끼니 칸)가 되고, 처음 끼니는 남은 끼니: 목요일 저녁, 하루 합계에 한 끼 몫(700 kcal)", async () => {
    const result = await place({ date: THU, slot: "dinner" });
    expect(result).toMatchObject({
      ok: true,
      warnings: ["consecutive_days"],
      unchanged: false,
      replaced: { name: "제육볶음 + 밥" },
      refills: [],
    });
    const stewId = await recipeIdOf(STEW);
    expect(await cell({ date: THU, slot: "dinner" })).toEqual({
      date: THU,
      slot: "dinner",
      kind: "recipe",
      recipeId: stewId,
      leftoverOf: FIRST,
    });
    expect(
      (await mealView({ date: THU, slot: "dinner" })).recipe,
    ).toMatchObject({ name: STEW, kcal: 700, proteinG: 50, twoMeals: true });
    expect(await mealView({ date: THU, slot: "dinner" })).toMatchObject({
      leftover: { role: "leftover", of: FIRST },
    });
    expect(await mealView(FIRST)).toMatchObject({
      leftover: { role: "first", at: { date: THU, slot: "dinner" } },
    });
    const thursday = (await view()).plan?.days.find((day) => day.date === THU);
    expect(result.ok && result.verdict).toEqual(thursday?.verdict);
  });

  it("확정한 주(10번)의 장보기: 목요일 저녁 원래 메뉴(제육볶음)의 재료가 빠지고, 두부 김치찌개 재료는 처음 끼니 몫 한 번뿐이다", async () => {
    await confirmWeekPlan(TEST_OWNER, WEEK, test.db, at);
    const before = await shoppingAmounts();
    expect(await place({ date: THU, slot: "dinner" })).toMatchObject({
      ok: true,
    });
    const after = await shoppingAmounts();
    // 제육볶음의 목살 180 g이 빠진다 (목살은 돼지 목살 구이 두 칸에도 쓰인다)
    expect((before.get("목살") ?? 0) - (after.get("목살") ?? 0)).toBe(180);
    // 두부는 처음 끼니(두 끼 몫)만큼 그대로
    expect(after.get("두부")).toBe(before.get("두부"));
  });

  it("남은 끼니 칸이 없는 처음 끼니는 at null(남은 한 끼 있음 · 아직 넣지 않음), 보통 칸은 leftover null", async () => {
    expect(await mealView(FIRST)).toMatchObject({
      leftover: { role: "first", at: null },
    });
    expect(await mealView({ date: THU, slot: "dinner" })).toMatchObject({
      leftover: null,
    });
  });
});

describe("B3-26 2·3번: 규칙 2·3·9는 적용하지 않고 경고만", () => {
  it("목요일 점심도 두부 김치찌개(처음 끼니 둘)여서 목요일 저녁이 주 단백질이 겹치고 같은 주에 세 번째여도 넣을 수 있다", async () => {
    await test.db.delete(weeklyPlans);
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: WEEK,
      days: { ...DAYS, thu: [STEW, SHAKE, "제육볶음 + 밥"] },
    });
    expect(await place({ date: THU, slot: "dinner" })).toMatchObject({
      ok: true,
      warnings: ["consecutive_days"],
    });
  });

  it("다음 날 점심·저녁은 이틀 연속, 같은 날 저녁은 같은 날, 이틀 뒤는 경고가 없다", async () => {
    const targets = await getLeftoverTargets(TEST_OWNER, FIRST, test.db, at);
    if (!targets.ok) throw new Error(targets.reason);
    const warningsOf = (date: string, slot: "lunch" | "dinner") => {
      const found = targets.targets.find(
        (target) => target.date === date && target.slot === slot,
      );
      return found?.ok ? found.warnings : found?.reason;
    };
    expect(warningsOf(WED, "dinner")).toEqual(["same_day"]);
    expect(warningsOf(THU, "lunch")).toEqual(["consecutive_days"]);
    expect(warningsOf(THU, "dinner")).toEqual(["consecutive_days"]);
    expect(warningsOf(FRI, "lunch")).toEqual([]);
    expect(await place({ date: WED, slot: "dinner" })).toMatchObject({
      ok: true,
      warnings: ["same_day"],
    });
  });
});

describe("B3-26 4·14번: 넣을 수 없는 칸 (Q-T3-3 A)", () => {
  it("자신, 앞 칸, 간식, 치팅, 외식·스킵, 다음 주(식단이 있어도)는 칸마다 거절 사유가 오고 아무것도 바뀌지 않는다. 일요일 저녁은 된다", async () => {
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: NEXT_WEEK,
      days: DAYS,
    });
    await saveMealOut(
      TEST_OWNER,
      { date: FRI, slot: "dinner", kind: "eat_out" },
      test.db,
      at,
    );
    await saveMealOut(
      TEST_OWNER,
      { date: FRI, slot: "lunch", kind: "skip" },
      test.db,
      at,
    );
    const before = await plan();
    for (const [target, reason] of [
      [FIRST, "not_after_first_meal"],
      [{ date: TUE, slot: "dinner" }, "not_after_first_meal"],
      [{ date: THU, slot: "snack" }, "not_lunch_dinner"],
      [{ date: SUN, slot: "lunch" }, "not_recipe_cell"],
      [{ date: FRI, slot: "dinner" }, "not_recipe_cell"],
      [{ date: FRI, slot: "lunch" }, "not_recipe_cell"],
      [{ date: "2026-12-14", slot: "lunch" }, "other_week"],
    ] as const) {
      expect(await place(target), `${target.date} ${target.slot}`).toEqual({
        ok: false,
        reason,
      });
    }
    expect(await plan()).toEqual(before);
    expect(await place({ date: SUN, slot: "dinner" })).toMatchObject({
      ok: true,
      warnings: [],
    });
  });

  it("14번: 처음 끼니가 일요일 저녁이면 넣을 수 있는 칸이 하나도 없고, 다음 주 월요일 점심은 other_week이며 처음 끼니는 그대로다", async () => {
    await test.db.delete(weeklyPlans);
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: WEEK,
      days: { ...DAYS, sun: ["cheat", SHAKE, STEW] },
    });
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: NEXT_WEEK,
      days: DAYS,
    });
    const sunday: MealRef = { date: SUN, slot: "dinner" };
    const targets = await getLeftoverTargets(TEST_OWNER, sunday, test.db, at);
    expect(targets).toMatchObject({ ok: true, current: null, targets: [] });
    expect(await place({ date: "2026-12-14", slot: "lunch" }, sunday)).toEqual({
      ok: false,
      reason: "other_week",
    });
    expect(await mealView(sunday)).toMatchObject({
      leftover: { role: "first", at: null },
    });
  });

  it("두 끼 레시피가 아닌 칸·남은 끼니 칸·외식 칸은 처음 끼니가 아니다 (not_two_meal)", async () => {
    await place({ date: THU, slot: "dinner" });
    for (const first of [
      { date: TUE, slot: "lunch" },
      { date: THU, slot: "dinner" },
      { date: SUN, slot: "lunch" },
    ] as const) {
      expect(
        await placeLeftover(
          TEST_OWNER,
          { ...first, targetDate: SUN, targetSlot: "dinner" },
          test.db,
          at,
        ),
      ).toEqual({ ok: false, reason: "not_two_meal" });
    }
  });

  it("모양이 틀린 입력은 invalid_input", async () => {
    expect(
      await placeLeftover(
        TEST_OWNER,
        { ...FIRST, targetDate: "abc", targetSlot: "dinner" },
        test.db,
        at,
      ),
    ).toEqual({ ok: false, reason: "invalid_input" });
  });
});

describe("B3-26 5번: 이번 주 안의 지난 날", () => {
  it("오늘이 금요일이면 처음 끼니(수 점심)의 남은 끼니를 목요일 저녁(지난 날)에 넣을 수 있다. 과거 주는 past_week", async () => {
    expect(
      await place({ date: THU, slot: "dinner" }, FIRST, FRI),
    ).toMatchObject({ ok: true });
    expect(
      await place({ date: THU, slot: "dinner" }, FIRST, "2026-12-15"),
    ).toEqual({ ok: false, reason: "past_week" });
  });
});

describe("B3-26 6번: 옮기기", () => {
  it("목요일 저녁 → 금요일 저녁: 금요일 저녁이 남은 끼니 칸, 목요일 저녁은 규칙을 지키는 메뉴로 채워지고, 남은 끼니 칸은 늘 하나다", async () => {
    await place({ date: THU, slot: "dinner" });
    const result = await place({ date: FRI, slot: "dinner" });
    expect(result).toMatchObject({
      ok: true,
      refills: [{ date: THU, slot: "dinner" }],
    });
    const stewId = await recipeIdOf(STEW);
    const thursday = await cell({ date: THU, slot: "dinner" });
    expect(thursday.kind).toBe("recipe");
    expect(thursday.recipeId).not.toBe(stewId);
    expect(thursday).not.toHaveProperty("leftoverOf");
    expect(result.ok && result.refills[0]?.recipe?.id).toBe(thursday.recipeId);
    const leftovers = (await plan()).items.filter(
      (item) => item.kind === "recipe" && item.leftoverOf,
    );
    expect(leftovers).toEqual([
      {
        date: FRI,
        slot: "dinner",
        kind: "recipe",
        recipeId: stewId,
        leftoverOf: FIRST,
      },
    ]);
    // 채운 목요일은 규칙 2·3을 지킨다 (화면용 판정에 잡히지 않는다)
    const thuView = (await view()).plan?.days.find((day) => day.date === THU);
    const lunch = thuView?.meals.find((meal) => meal.slot === "lunch");
    const dinner = thuView?.meals.find((meal) => meal.slot === "dinner");
    expect(dinner?.recipe?.mainProtein).not.toBe(lunch?.recipe?.mainProtein);
  });

  it("지금 남은 끼니 칸을 다시 고르면 바뀌지 않는다 (unchanged)", async () => {
    await place({ date: THU, slot: "dinner" });
    const before = await plan();
    expect(await place({ date: THU, slot: "dinner" })).toMatchObject({
      ok: true,
      unchanged: true,
      refills: [],
    });
    expect(await plan()).toEqual(before);
  });
});

describe("B3-26 7번: 남은 끼니 칸을 교체·외식·스킵하면 보통 칸이 되고 처음 끼니는 다시 남은 끼니 있음", () => {
  it.each(["swap", "eat_out", "skip"] as const)("%s", async (how) => {
    await place({ date: THU, slot: "dinner" });
    const target = { date: THU, slot: "dinner" } as const;
    if (how === "swap") {
      const meal = await mealView(target);
      if (meal.kind !== "recipe") throw new Error("레시피 칸");
      const candidate = meal.swapCandidates[0];
      if (candidate === undefined) throw new Error("후보가 없다");
      const swapped = await saveMealSwap(
        TEST_OWNER,
        { ...target, recipeId: candidate.recipe.id },
        test.db,
        at,
      );
      expect(swapped).toMatchObject({ ok: true });
      expect(swapped).not.toHaveProperty("leftoverRefill");
    } else {
      expect(
        await saveMealOut(TEST_OWNER, { ...target, kind: how }, test.db, at),
      ).toEqual({ ok: true });
    }
    expect(await cell(target)).not.toHaveProperty("leftoverOf");
    expect(await mealView(FIRST)).toMatchObject({
      leftover: { role: "first", at: null },
    });
  });
});

describe("B3-26 8번: 처음 끼니가 바뀌면 남은 끼니도 사라진다", () => {
  it.each(["swap", "eat_out", "skip"] as const)(
    "%s: 남은 끼니 칸은 규칙을 지키는 메뉴로 채워진다",
    async (how) => {
      await place({ date: THU, slot: "dinner" });
      const stewId = await recipeIdOf(STEW);
      let result: { ok: boolean; leftoverRefill?: unknown };
      if (how === "swap") {
        const meal = await mealView(FIRST);
        if (meal.kind !== "recipe") throw new Error("레시피 칸");
        const candidate = meal.swapCandidates[0];
        if (candidate === undefined) throw new Error("후보가 없다");
        result = await saveMealSwap(
          TEST_OWNER,
          { ...FIRST, recipeId: candidate.recipe.id },
          test.db,
          at,
        );
      } else {
        result = await saveMealOut(
          TEST_OWNER,
          { ...FIRST, kind: how },
          test.db,
          at,
        );
      }
      expect(result).toMatchObject({
        ok: true,
        leftoverRefill: {
          date: THU,
          slot: "dinner",
          recipe: { id: expect.any(Number) },
        },
      });
      const thursday = await cell({ date: THU, slot: "dinner" });
      expect(thursday.recipeId).not.toBe(stewId);
      expect(thursday).not.toHaveProperty("leftoverOf");
    },
  );

  it("그 주를 새로 짜면 남은 끼니 칸이 남지 않는다", async () => {
    await place({ date: THU, slot: "dinner" });
    expect(
      await regenerateWeekPlan(TEST_OWNER, WEEK, test.db, { ...at, seed: 3 }),
    ).toMatchObject({ ok: true });
    expect(
      (await plan()).items.filter(
        (item) => item.kind === "recipe" && item.leftoverOf,
      ),
    ).toEqual([]);
  });
});

describe("B3-26 9번: 고른 칸이 다른 두 끼 레시피의 처음 끼니", () => {
  it("그 칸이 남은 끼니 칸이 되고, 그 레시피(연어 구이)의 남은 끼니 칸은 다시 채워진다", async () => {
    await makeTwoMeals("연어 구이 + 밥");
    const salmon: MealRef = { date: WED, slot: "dinner" };
    expect(await place({ date: SUN, slot: "dinner" }, salmon)).toMatchObject({
      ok: true,
    });
    const result = await place(salmon);
    expect(result).toMatchObject({
      ok: true,
      warnings: ["same_day", "replaces_two_meal"],
      refills: [{ date: SUN, slot: "dinner" }],
    });
    expect(await cell(salmon)).toMatchObject({
      recipeId: await recipeIdOf(STEW),
      leftoverOf: FIRST,
    });
    expect(await cell({ date: SUN, slot: "dinner" })).not.toHaveProperty(
      "leftoverOf",
    );
  });
});

describe("B3-26 11·12번: 평가와 숨기기", () => {
  it("11번: 오늘 이전의 남은 끼니 칸도 레시피 칸처럼 평가할 수 있다", async () => {
    await place({ date: THU, slot: "dinner" });
    expect(
      await saveMealRating(
        TEST_OWNER,
        { date: THU, slot: "dinner", rating: "again" },
        test.db,
        { today: FRI },
      ),
    ).toMatchObject({ ok: true });
  });

  it("12번: 처음 끼니의 레시피를 숨겨도 처음 끼니와 남은 끼니 칸은 그대로다", async () => {
    await place({ date: THU, slot: "dinner" });
    const before = await plan();
    expect(
      await setRecipeHidden(
        TEST_OWNER,
        { recipeId: await recipeIdOf(STEW), hidden: true },
        test.db,
      ),
    ).toMatchObject({ ok: true });
    expect(await plan()).toEqual(before);
    expect(await mealView({ date: THU, slot: "dinner" })).toMatchObject({
      leftover: { role: "leftover", of: FIRST },
    });
  });
});

describe("B3-25 5번: 두 끼 표시를 끄면 남은 끼니 칸은 보통 칸이 된다", () => {
  it("남은 끼니 칸 수가 레시피 한 개 읽기에 오고, 끄면 그 칸의 재료가 장보기에 더해진다", async () => {
    await confirmWeekPlan(TEST_OWNER, WEEK, test.db, at);
    await place({ date: THU, slot: "dinner" });
    const stewId = await recipeIdOf(STEW);
    const edit = await getRecipeEditView(TEST_OWNER, stewId, test.db);
    if (edit === null) throw new Error("레시피가 없다");
    expect(edit.recipe.leftoverCellCount).toBe(1);
    const before = await shoppingAmounts();
    expect(
      await updateRecipe(
        TEST_OWNER,
        {
          recipeId: stewId,
          twoMeals: false,
          name: edit.recipe.name,
          mainProtein: edit.recipe.mainProtein,
          kcal: 650,
          proteinG: 50,
          ingredients: edit.recipe.lines.map((line) => ({
            kind: "existing" as const,
            ingredientId: line.ingredientId,
            amount: line.amount,
          })),
        },
        test.db,
      ),
    ).toMatchObject({ ok: true });
    expect(await cell({ date: THU, slot: "dinner" })).not.toHaveProperty(
      "leftoverOf",
    );
    const after = await shoppingAmounts();
    // 두부 김치찌개의 두부 1모가 목요일 저녁 몫으로 더해진다
    expect((after.get("두부") ?? 0) - (before.get("두부") ?? 0)).toBe(1);
    expect(
      (await getRecipeEditView(TEST_OWNER, stewId, test.db))?.recipe
        .leftoverCellCount,
    ).toBe(0);
  });
});

describe("B3-26 13번: 다른 사용자", () => {
  it("Y의 세션으로 같은 칸을 부르면 Y의 식단(없음)이고 X의 식단은 그대로다", async () => {
    const before = await plan();
    expect(
      await placeLeftover(
        Y,
        { ...FIRST, targetDate: THU, targetSlot: "dinner" },
        test.db,
        at,
      ),
    ).toEqual({ ok: false, reason: "no_plan" });
    expect(await getLeftoverTargets(Y, FIRST, test.db, at)).toEqual({
      ok: false,
      reason: "no_plan",
    });
    expect(await plan()).toEqual(before);
  });
});
