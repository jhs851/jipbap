import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { rememberedMeals } from "../db/schema.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { TEST_OWNER } from "../db/testing/test-owner.ts";
import type { Weekday } from "../domain/settings.ts";
import {
  forgetRememberedMeal,
  getRememberedMeals,
  rememberMealOut,
} from "./remembered-meals.ts";
import { saveSettings } from "./settings.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";
import { getWeekPlanView } from "./week-plan.ts";

// B2-31 기억해 둔 일정: 저장·읽기·지우기 (v2 Q30 B). 기억해 두기는 대화 입력의 적용(B2-21)이 부르는 data/ 함수라
// 여기서 직접 부른다. 앱용 API(읽기·지우기)는 app/api의 route 테스트가 본다.
// 오늘은 2026-12-06(일)이고 다음 주는 2026-12-07 주다 (티켓 1번).

const SUNDAY = "2026-12-06";
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";
const at = { today: SUNDAY };

const DAY: DaySpec = [
  "소고기 안심 + 밥",
  "셰이크 2스쿱 + 바나나",
  "닭가슴살 스테이크 + 밥",
];
const DAYS: Record<Weekday, DaySpec> = {
  mon: DAY,
  tue: DAY,
  wed: DAY,
  thu: DAY,
  fri: DAY,
  sat: DAY,
  sun: ["cheat", "셰이크 2스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
};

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

function remember(date: string, slot: string, kind: string, today = SUNDAY) {
  return rememberMealOut(TEST_OWNER, { date, slot, kind }, test.db, { today });
}

describe("B2-31 1번: 식단이 없는 다음 주에 기억해 둔다", () => {
  it("2026-12-09 저녁 외식, 2026-12-11 점심 스킵을 기억하면 그 주의 기억으로 날짜·끼니·외식/스킵이 오고, 그 주 식단은 여전히 없다", async () => {
    expect(await remember("2026-12-09", "dinner", "eat_out")).toEqual({
      ok: true,
    });
    expect(await remember("2026-12-11", "lunch", "skip")).toEqual({ ok: true });

    expect(await getRememberedMeals(TEST_OWNER, NEXT_WEEK, test.db)).toEqual([
      {
        date: "2026-12-09",
        slot: "dinner",
        kind: "eat_out",
        unappliedReason: null,
      },
      {
        date: "2026-12-11",
        slot: "lunch",
        kind: "skip",
        unappliedReason: null,
      },
    ]);
    expect(
      (await getWeekPlanView(TEST_OWNER, NEXT_WEEK, test.db, at)).plan,
    ).toBeNull();
  });

  it("같은 날은 점심·간식·저녁 순서로 온다 (간식도 기억할 수 있다, v1 외식·스킵과 같은 칸)", async () => {
    await remember("2026-12-09", "dinner", "skip");
    await remember("2026-12-09", "snack", "skip");
    await remember("2026-12-09", "lunch", "eat_out");

    expect(
      (await getRememberedMeals(TEST_OWNER, NEXT_WEEK, test.db)).map(
        (meal) => meal.slot,
      ),
    ).toEqual(["lunch", "snack", "dinner"]);
  });
});

describe("B2-31 2번: 같은 끼니를 다시 기억하면 바뀐다", () => {
  it("2026-12-09 저녁을 스킵으로 다시 기억하면 그 끼니는 한 줄이고 스킵이다", async () => {
    await remember("2026-12-09", "dinner", "eat_out");
    await remember("2026-12-11", "lunch", "skip");

    await remember("2026-12-09", "dinner", "skip");

    expect(await getRememberedMeals(TEST_OWNER, NEXT_WEEK, test.db)).toEqual([
      {
        date: "2026-12-09",
        slot: "dinner",
        kind: "skip",
        unappliedReason: null,
      },
      {
        date: "2026-12-11",
        slot: "lunch",
        kind: "skip",
        unappliedReason: null,
      },
    ]);
  });
});

describe("B2-31 3번: 지운다", () => {
  it("2026-12-11 점심을 지우면 2026-12-09 저녁만 남는다. 없던 끼니를 지워도 ok다", async () => {
    await remember("2026-12-09", "dinner", "eat_out");
    await remember("2026-12-11", "lunch", "skip");

    expect(
      await forgetRememberedMeal(
        TEST_OWNER,
        { date: "2026-12-11", slot: "lunch" },
        test.db,
      ),
    ).toEqual({ ok: true });
    expect(
      await forgetRememberedMeal(
        TEST_OWNER,
        { date: "2026-12-12", slot: "lunch" },
        test.db,
      ),
    ).toEqual({ ok: true });

    expect(await getRememberedMeals(TEST_OWNER, NEXT_WEEK, test.db)).toEqual([
      {
        date: "2026-12-09",
        slot: "dinner",
        kind: "eat_out",
        unappliedReason: null,
      },
    ]);
  });
});

describe("B2-31 4번: 식단이 있는 주", () => {
  it("다음 주에 이미 식단(초안)이 있으면 plan_exists다 (그때는 그 칸을 바로 외식·스킵으로 표시한다)", async () => {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });

    expect(await remember("2026-12-09", "dinner", "eat_out")).toEqual({
      ok: false,
      reason: "plan_exists",
    });
    expect(await getRememberedMeals(TEST_OWNER, NEXT_WEEK, test.db)).toEqual(
      [],
    );
  });

  it("확정된 주도 plan_exists다", async () => {
    await insertWeekPlan(test.db, {
      weekStart: NEXT_WEEK,
      status: "confirmed",
      days: DAYS,
    });

    expect(await remember("2026-12-09", "dinner", "eat_out")).toEqual({
      ok: false,
      reason: "plan_exists",
    });
  });
});

describe("B2-31 5번: 기억해 둘 수 없는 끼니", () => {
  it.each([
    ["치팅 칸 (다음 주 일요일 점심)", "2026-12-13", "lunch", "cheat_cell"],
    ["지난 끼니 (어제)", "2026-12-05", "dinner", "past_meal"],
    [
      "4주 뒤의 주보다 뒤 (오늘 12-06이 든 11-30 주 + 5주 = 2027-01-04 월, B-7)",
      "2027-01-04",
      "lunch",
      "too_far_ahead",
    ],
  ])("%s → %s", async (_label, date, slot, reason) => {
    expect(await remember(date, slot, "eat_out")).toEqual({
      ok: false,
      reason,
    });
    expect(await getRememberedMeals(TEST_OWNER, NEXT_WEEK, test.db)).toEqual(
      [],
    );
  });

  it("경계: 다음 주의 마지막 날(일요일 저녁)과 오늘 저녁(이번 주에 식단이 없을 때)은 기억할 수 있다", async () => {
    expect(await remember("2026-12-13", "dinner", "skip")).toEqual({
      ok: true,
    });
    expect(await remember(SUNDAY, "dinner", "eat_out")).toEqual({ ok: true });

    expect(await getRememberedMeals(TEST_OWNER, THIS_WEEK, test.db)).toEqual([
      { date: SUNDAY, slot: "dinner", kind: "eat_out", unappliedReason: null },
    ]);
  });

  it("경계 (B-7, 4주 뒤의 주까지): 오늘이 월요일(12-07)이면 4주 뒤 주의 일요일(2027-01-10)까지 되고, 그다음 월요일(01-11)은 too_far_ahead다. 2~3주 뒤도 된다", async () => {
    const monday = "2026-12-07";

    for (const date of ["2026-12-14", "2026-12-23", "2027-01-10"]) {
      expect(await remember(date, "dinner", "skip", monday)).toEqual({
        ok: true,
      });
    }
    expect(await remember("2027-01-11", "lunch", "skip", monday)).toEqual({
      ok: false,
      reason: "too_far_ahead",
    });
    // 여러 주에 걸친 기억은 주마다 읽힌다 (GET /api/weeks/{weekStart}/remembered-meals 그대로)
    expect(await getRememberedMeals(TEST_OWNER, "2027-01-04", test.db)).toEqual(
      [
        {
          date: "2027-01-10",
          slot: "dinner",
          kind: "skip",
          unappliedReason: null,
        },
      ],
    );
  });

  it("경계 (B-7): 오늘이 일요일(12-06)이면 마지막 날은 4주 뒤 주의 일요일 2027-01-03 저녁이다", async () => {
    expect(await remember("2027-01-03", "dinner", "eat_out")).toEqual({
      ok: true,
    });
  });

  it("치팅은 설정을 따른다: 치팅을 수요일 저녁으로 바꾸면 수요일 저녁이 cheat_cell이고 일요일 점심은 기억할 수 있다", async () => {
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

    expect(await remember("2026-12-09", "dinner", "eat_out")).toEqual({
      ok: false,
      reason: "cheat_cell",
    });
    expect(await remember("2026-12-13", "lunch", "eat_out")).toEqual({
      ok: true,
    });
  });

  it.each([
    [{ date: "2026-12-09", slot: "dinner", kind: "cheat" }],
    [{ date: "2026-12-09", slot: "brunch", kind: "skip" }],
    [{ date: "abc", slot: "dinner", kind: "skip" }],
    [{ date: "2026-12-09", slot: "dinner" }],
  ])("모양이 틀린 입력 %j는 invalid_input이다", async (input) => {
    expect(await rememberMealOut(TEST_OWNER, input, test.db, at)).toEqual({
      ok: false,
      reason: "invalid_input",
    });
  });

  it("지난 날짜의 기억은 다음에 기억해 둘 때 치운다", async () => {
    await remember("2026-12-06", "dinner", "eat_out");

    await remember("2026-12-09", "dinner", "skip", "2026-12-07");

    expect(await getRememberedMeals(TEST_OWNER, THIS_WEEK, test.db)).toEqual(
      [],
    );
    expect(
      await getRememberedMeals(TEST_OWNER, NEXT_WEEK, test.db),
    ).toHaveLength(1);
  });
});
