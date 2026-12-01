import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { rememberedMeals } from "../db/schema.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { TEST_OWNER } from "../db/testing/test-owner.ts";
import { getRecipeListView, setRecipeActive } from "./recipes.ts";
import { getRememberedMeals, rememberMealOut } from "./remembered-meals.ts";
import { saveSettings } from "./settings.ts";
import { createSundayDraft } from "./sunday-draft.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";
import { menuOf } from "./testing/week-cells.ts";
import { getWeekPlanView, regenerateWeekPlan } from "./week-plan.ts";

// B2-32 기억해 둔 일정을 처음 만드는 식단에 반영 (v2 Q30 B). 일요일 초안(B2-15)과 손으로 새로 짜기(B2-03) 두 길을 본다.
// 기억: 2026-12-09(수) 저녁 외식, 2026-12-11(금) 점심 스킵 (B2-31 1번). 일요일은 2026-12-06이다.

const SATURDAY = "2026-12-05";
const SUNDAY = "2026-12-06";
const NEXT_WEEK = "2026-12-07";
const WED_DINNER = `2026-12-09 dinner`;
const FRI_LUNCH = `2026-12-11 lunch`;
const NO_JUDGE = {} as const;

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});

beforeEach(async () => {
  await restoreSeededState(test);
  await test.db.delete(rememberedMeals);
});

afterAll(async () => {
  await test.close();
});

async function rememberTwo(today = SUNDAY) {
  expect(
    await rememberMealOut(
      TEST_OWNER,
      { date: "2026-12-09", slot: "dinner", kind: "eat_out" },
      test.db,
      { today },
    ),
  ).toEqual({ ok: true });
  expect(
    await rememberMealOut(
      TEST_OWNER,
      { date: "2026-12-11", slot: "lunch", kind: "skip" },
      test.db,
      { today },
    ),
  ).toEqual({ ok: true });
}

async function nextWeek(today = SUNDAY) {
  return getWeekPlanView(TEST_OWNER, NEXT_WEEK, test.db, { today });
}

/** 그 주 21칸의 종류. 기억한 두 칸을 빼고는 레시피(일요일 점심은 치팅)여야 한다. */
function expectFilledExcept(
  menu: Record<string, string>,
  marked: Record<string, string>,
) {
  for (const [cell, value] of Object.entries(menu)) {
    if (cell in marked) {
      expect(value, cell).toBe(marked[cell]);
    } else if (cell === "2026-12-13 lunch") {
      expect(value, cell).toBe("cheat");
    } else {
      expect(["eat_out", "skip", "cheat"], cell).not.toContain(value);
    }
  }
}

describe("B2-32 1번: 일요일 초안이 기억을 반영한다", () => {
  it.each([1, 2, 3])(
    "시드 %i: 수요일 저녁 외식, 금요일 점심 스킵이고 나머지 칸은 규칙대로 채워지며, 그 주의 기억은 비어 있다",
    async (seed) => {
      await rememberTwo();

      const result = await createSundayDraft(TEST_OWNER, NO_JUDGE, test.db, {
        today: SUNDAY,
        seed,
      });

      expect(result).toMatchObject({
        ok: true,
        created: true,
        rememberedApplied: 2,
        rememberedUnapplied: [],
      });
      expectFilledExcept(menuOf(await nextWeek()), {
        [WED_DINNER]: "eat_out",
        [FRI_LUNCH]: "skip",
      });
      expect(await getRememberedMeals(TEST_OWNER, NEXT_WEEK, test.db)).toEqual(
        [],
      );
    },
  );
});

describe("B2-32 2번: 토요일에 손으로 새로 짜기로 처음 만들면", () => {
  it("1번과 같이 표시되고 기억은 비며, 이어서 일요일 예약 작업이 돌아도 그 주는 바뀌지 않는다", async () => {
    await rememberTwo(SATURDAY);

    expect(
      await regenerateWeekPlan(TEST_OWNER, NEXT_WEEK, test.db, {
        today: SATURDAY,
        seed: 4,
      }),
    ).toMatchObject({ ok: true });

    const made = await nextWeek(SATURDAY);
    expectFilledExcept(menuOf(made), {
      [WED_DINNER]: "eat_out",
      [FRI_LUNCH]: "skip",
    });
    expect(await getRememberedMeals(TEST_OWNER, NEXT_WEEK, test.db)).toEqual(
      [],
    );

    expect(
      await createSundayDraft(TEST_OWNER, NO_JUDGE, test.db, {
        today: SUNDAY,
        seed: 5,
      }),
    ).toMatchObject({ created: false, reason: "already_exists" });
    expect(await nextWeek(SATURDAY)).toEqual(made);
  });

  it("이미 있는 초안을 다시 짜면 기억이 아니라 그 초안의 외식·스킵 칸이 남는다 (Q8 그대로)", async () => {
    await rememberTwo(SATURDAY);
    await regenerateWeekPlan(TEST_OWNER, NEXT_WEEK, test.db, {
      today: SATURDAY,
      seed: 4,
    });

    await regenerateWeekPlan(TEST_OWNER, NEXT_WEEK, test.db, {
      today: SATURDAY,
      seed: 9,
    });

    expectFilledExcept(menuOf(await nextWeek(SATURDAY)), {
      [WED_DINNER]: "eat_out",
      [FRI_LUNCH]: "skip",
    });
  });
});

describe("B2-32 3번: 기억한 뒤 치팅을 그 칸으로 바꾸면", () => {
  it("수요일 저녁은 치팅이고 그 일정은 표시되지 않으며, 반영하지 못한 기억이 결과와 기억 목록(unappliedReason)에 남는다", async () => {
    await rememberTwo();
    await saveSettings(
      TEST_OWNER,
      {
        dailyKcal: 1800,
        dailyProteinG: 165,
        cheatWeekday: "wed",
        cheatSlot: "dinner",
      },
      test.db,
    );

    const result = await createSundayDraft(TEST_OWNER, NO_JUDGE, test.db, {
      today: SUNDAY,
      seed: 1,
    });

    expect(result).toMatchObject({
      ok: true,
      created: true,
      rememberedApplied: 1,
      rememberedUnapplied: [{ date: "2026-12-09", slot: "dinner" }],
    });
    const menu = menuOf(await nextWeek());
    expect(menu[WED_DINNER]).toBe("cheat");
    expect(menu[FRI_LUNCH]).toBe("skip");
    // 일요일 점심은 이제 치팅이 아니다
    expect(menu["2026-12-13 lunch"]).not.toBe("cheat");
    expect(await getRememberedMeals(TEST_OWNER, NEXT_WEEK, test.db)).toEqual([
      {
        date: "2026-12-09",
        slot: "dinner",
        kind: "eat_out",
        unappliedReason: "cheat_cell",
      },
    ]);
  });
});

describe("B2-32 4번: 예약 작업이 실패하면 기억이 남는다", () => {
  it("점심이 모자라 초안을 만들지 못하면 기억은 그대로이고, 레시피를 되살린 뒤 손으로 새로 짜면 2번처럼 반영된다", async () => {
    await rememberTwo();
    const lunches =
      (await getRecipeListView(TEST_OWNER, test.db)).groups.find(
        (group) => group.slot === "lunch",
      )?.recipes ?? [];
    for (const recipe of lunches.slice(1)) {
      await setRecipeActive(
        TEST_OWNER,
        { recipeId: recipe.id, isActive: false },
        test.db,
      );
    }

    expect(
      await createSundayDraft(TEST_OWNER, NO_JUDGE, test.db, {
        today: SUNDAY,
        seed: 1,
      }),
    ).toEqual({
      ok: false,
      weekStart: NEXT_WEEK,
      reason: "lunch_recipes_too_few",
    });
    expect(
      await getRememberedMeals(TEST_OWNER, NEXT_WEEK, test.db),
    ).toHaveLength(2);
    expect((await nextWeek()).plan).toBeNull();

    for (const recipe of lunches) {
      await setRecipeActive(
        TEST_OWNER,
        { recipeId: recipe.id, isActive: true },
        test.db,
      );
    }
    expect(
      await regenerateWeekPlan(TEST_OWNER, NEXT_WEEK, test.db, {
        today: SUNDAY,
        seed: 2,
      }),
    ).toMatchObject({ ok: true });

    expectFilledExcept(menuOf(await nextWeek()), {
      [WED_DINNER]: "eat_out",
      [FRI_LUNCH]: "skip",
    });
    expect(await getRememberedMeals(TEST_OWNER, NEXT_WEEK, test.db)).toEqual(
      [],
    );
  });

  it("손으로 새로 짜기가 거절돼도 기억은 남는다", async () => {
    await rememberTwo();
    const lunches =
      (await getRecipeListView(TEST_OWNER, test.db)).groups.find(
        (group) => group.slot === "lunch",
      )?.recipes ?? [];
    for (const recipe of lunches.slice(1)) {
      await setRecipeActive(
        TEST_OWNER,
        { recipeId: recipe.id, isActive: false },
        test.db,
      );
    }

    expect(
      await regenerateWeekPlan(TEST_OWNER, NEXT_WEEK, test.db, {
        today: SUNDAY,
        seed: 2,
      }),
    ).toEqual({ ok: false, reason: "lunch_recipes_too_few" });
    expect(
      await getRememberedMeals(TEST_OWNER, NEXT_WEEK, test.db),
    ).toHaveLength(2);
  });
});

describe("B2-32 5번: 같은 일요일에 예약 작업이 두 번 돌면", () => {
  it("기억은 한 번만 반영되고 두 번째는 오류 없이 already_exists다", async () => {
    await rememberTwo();
    await createSundayDraft(TEST_OWNER, NO_JUDGE, test.db, {
      today: SUNDAY,
      seed: 1,
    });
    const first = await nextWeek();

    const second = await createSundayDraft(TEST_OWNER, NO_JUDGE, test.db, {
      today: SUNDAY,
      seed: 2,
    });

    expect(second).toEqual({
      ok: true,
      created: false,
      weekStart: NEXT_WEEK,
      reason: "already_exists",
    });
    expect(await nextWeek()).toEqual(first);
    expect(await getRememberedMeals(TEST_OWNER, NEXT_WEEK, test.db)).toEqual(
      [],
    );
  });
});

describe("기억이 없는 주", () => {
  it("기억이 없으면 반영 수 0이고 평소처럼 만든다", async () => {
    expect(
      await createSundayDraft(TEST_OWNER, NO_JUDGE, test.db, {
        today: SUNDAY,
        seed: 1,
      }),
    ).toMatchObject({
      created: true,
      rememberedApplied: 0,
      rememberedUnapplied: [],
    });
  });
});

describe("B-7 (B2-41 3번): 4주 뒤까지의 기억은 그 주를 처음 만들 때만 반영된다", () => {
  it("12-21 주의 기억은 12-07 주를 만들 때 건드리지 않고, 12-21 주를 처음 만들 때 표시되고 사라진다", async () => {
    const far = {
      date: "2026-12-23",
      slot: "dinner",
      kind: "eat_out",
    } as const;
    expect(
      await rememberMealOut(TEST_OWNER, far, test.db, { today: SUNDAY }),
    ).toEqual({
      ok: true,
    });

    expect(
      await createSundayDraft(TEST_OWNER, NO_JUDGE, test.db, {
        today: SUNDAY,
        seed: 5,
      }),
    ).toMatchObject({ created: true });
    expect(await getRememberedMeals(TEST_OWNER, "2026-12-21", test.db)).toEqual(
      [{ ...far, unappliedReason: null }],
    );

    expect(
      await regenerateWeekPlan(TEST_OWNER, "2026-12-21", test.db, {
        today: "2026-12-20",
        seed: 3,
      }),
    ).toMatchObject({ ok: true });
    const made = await getWeekPlanView(TEST_OWNER, "2026-12-21", test.db, {
      today: "2026-12-20",
    });
    expect(menuOf(made)["2026-12-23 dinner"]).toBe("eat_out");
    expect(await getRememberedMeals(TEST_OWNER, "2026-12-21", test.db)).toEqual(
      [],
    );
  });
});
