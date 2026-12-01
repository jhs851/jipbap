import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { insertWeekPlan } from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { TEST_OWNER } from "../db/testing/test-owner.ts";
import { generateWeekPlan } from "../domain/generate-week-plan.ts";
import { getMenuRatingHistory, saveMealRating } from "./meal-rating.ts";
import { getRecipeListView } from "./recipes.ts";
import { getSettings } from "./settings.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";
import { cellsOf } from "./testing/week-cells.ts";
import { getWeekPlanView, regenerateWeekPlan } from "./week-plan.ts";
import { loadRecipePool, loadWeekBoundary } from "./week-store.ts";

// B2-14: 새로 짜기(regenerateWeekPlan)가 평가 이력을 생성에 넘기는지, 그리고 "별로"가 많아도 레시피가 활성으로 남는지 본다.
// 평가가 빈도를 바꾸는 정도는 domain/generate-week-plan.b2-14.test.ts가 본다. 오늘은 2026-12-02(수)다.

const TODAY = "2026-12-02";
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";
const SALMON = "연어 구이 + 밥";
const BANANA_2 = "셰이크 2스쿱 + 바나나";
const DAY = ["소고기 안심 + 밥", BANANA_2, SALMON] as const;

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});

beforeEach(async () => {
  await restoreSeededState(test);
});

afterAll(async () => {
  await test.close();
});

/** 이번 주 월·화 저녁 연어 구이에 "별로"를 둔다. */
async function rateSalmonMehTwice() {
  await insertWeekPlan(test.db, {
    weekStart: THIS_WEEK,
    status: "confirmed",
    days: {
      mon: DAY,
      tue: ["두부 김치찌개 + 밥", BANANA_2, SALMON],
      wed: DAY,
      thu: DAY,
      fri: DAY,
      sat: DAY,
      sun: ["cheat", BANANA_2, SALMON],
    },
  });
  for (const date of ["2026-11-30", "2026-12-01"]) {
    expect(
      await saveMealRating(
        TEST_OWNER,
        { date, slot: "dinner", rating: "meh" },
        test.db,
        {
          today: TODAY,
        },
      ),
    ).toEqual({ ok: true, rating: "meh" });
  }
}

describe("B2-14: 새로 짜기는 평가 이력을 생성에 넘긴다", () => {
  it("다음 주를 새로 짠 결과가 같은 시드·같은 평가 이력을 넣은 generateWeekPlan의 결과와 같다", async () => {
    await rateSalmonMehTwice();
    const history = await getMenuRatingHistory(TEST_OWNER, test.db);
    expect(history).toEqual([{ name: SALMON, again: 0, meh: 2 }]);
    const expected = generateWeekPlan({
      weekStart: NEXT_WEEK,
      recipes: await loadRecipePool(test.db, TEST_OWNER),
      settings: await getSettings(TEST_OWNER, test.db),
      fixedMeals: [],
      boundary: await loadWeekBoundary(test.db, TEST_OWNER, NEXT_WEEK),
      seed: 7,
      menuRatings: history,
    });
    if (!expected.ok) throw new Error("생성돼야 한다");

    await regenerateWeekPlan(TEST_OWNER, NEXT_WEEK, test.db, {
      today: TODAY,
      seed: 7,
    });

    expect(
      cellsOf(
        await getWeekPlanView(TEST_OWNER, NEXT_WEEK, test.db, { today: TODAY }),
      ),
    ).toEqual(expected.plan.items);
  });
});

describe('B2-14 4번 (Q12): "별로"가 여러 번인 메뉴', () => {
  it("비활성화되지 않고 레시피 목록에 활성으로 남는다", async () => {
    await rateSalmonMehTwice();

    const dinner = (await getRecipeListView(TEST_OWNER, test.db)).groups.find(
      (group) => group.slot === "dinner",
    );

    expect(
      dinner?.recipes.find((recipe) => recipe.name === SALMON),
    ).toMatchObject({
      isActive: true,
    });
  });
});
