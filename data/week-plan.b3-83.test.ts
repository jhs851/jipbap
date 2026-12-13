import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { planItems, rememberedMeals, weeklyPlans } from "../db/schema.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import {
  copyRecipesToUser,
  insertApprovedUser,
  TEST_OWNER,
} from "../db/testing/test-owner.ts";
import type { UserId } from "../domain/account.ts";
import type { Weekday } from "../domain/settings.ts";
import { runAssistantAction } from "./assistant/actions.ts";
import { rememberMealOut } from "./remembered-meals.ts";
import { createSundayDraft } from "./sunday-draft.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";
import { menuOf } from "./testing/week-cells.ts";
import { getWeekPlanView, regenerateWeekPlan } from "./week-plan.ts";
import { loadRecentMenuCounts } from "./week-store.ts";

// B3-83 고르게 쓰기(규칙 10)의 입력과 적용 자리. 최근 사용 횟수는 만들 주 바로 앞 4주의 점심·저녁 레시피 칸을 메뉴 이름으로 센다 (★27).
// 적용하는 길: 일요일 초안, 식단 없는 주를 처음 짜기, 새로 짜기, 대화 새로 짜기, 대화 예외 뒤 나머지 새로 짜기.

const SUNDAY = "2026-12-06";
const NEXT_WEEK = "2026-12-07";
const SNACK = "셰이크 2스쿱 + 바나나";
const MOST_USED = "연어 구이 + 밥";
const SECOND_MOST = "두부 김치찌개 + 밥";
const Y = "recent-y" as UserId;

/** 시드 풀의 점심·저녁 메뉴 이름 12개. */
const SEED_MAIN_NAMES = [
  "소고기 등심 + 밥",
  "소고기 안심 + 밥",
  "제육볶음 + 밥",
  "오징어볶음 + 밥",
  "차돌박이 숙주볶음 + 밥",
  "두부 김치찌개 + 밥",
  "돼지 목살 구이 + 밥",
  "새우 볶음 + 밥",
  "연어 구이 + 밥",
  "새우 + 두부 + 밥",
  "대구 구이 + 밥",
  "닭가슴살 스테이크 + 밥",
];

/** 점심은 가장 많이 쓴 메뉴, 저녁은 그다음 메뉴만 나오는 지난 주 (규칙 검사 없이 넣는다). */
const HEAVY_WEEK: Record<Weekday, DaySpec> = {
  mon: [MOST_USED, SNACK, SECOND_MOST],
  tue: [MOST_USED, SNACK, SECOND_MOST],
  wed: [MOST_USED, SNACK, SECOND_MOST],
  thu: [MOST_USED, SNACK, SECOND_MOST],
  fri: [MOST_USED, SNACK, SECOND_MOST],
  sat: [MOST_USED, SNACK, "eat_out"],
  sun: ["cheat", SNACK, "skip"],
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

/** 다음 주 앞 4주 가운데 두 주에 HEAVY_WEEK를 넣는다 (확정 하나, 초안 하나). */
async function insertHistory() {
  await insertWeekPlan(test.db, {
    weekStart: "2026-11-30",
    status: "confirmed",
    days: HEAVY_WEEK,
    userId: TEST_OWNER,
  });
  await insertWeekPlan(test.db, {
    weekStart: "2026-11-16",
    days: HEAVY_WEEK,
    userId: TEST_OWNER,
  });
}

/** 다음 주 세 칸(수 저녁, 금 점심, 토 저녁)을 외식으로 기억한다. 레시피 칸은 13칸에서 10칸이 된다. */
async function rememberThreeOut() {
  for (const meal of [
    { date: "2026-12-09", slot: "dinner" },
    { date: "2026-12-11", slot: "lunch" },
    { date: "2026-12-12", slot: "dinner" },
  ]) {
    expect(
      await rememberMealOut(
        TEST_OWNER,
        { ...meal, kind: "eat_out" },
        test.db,
        { today: SUNDAY },
      ),
    ).toEqual({ ok: true });
  }
}

async function nextWeekMenuNames(weekStart = NEXT_WEEK, from = weekStart) {
  const menu = menuOf(
    await getWeekPlanView(TEST_OWNER, weekStart, test.db, { today: SUNDAY }),
  );
  return Object.entries(menu)
    .filter(
      ([cell, value]) =>
        cell.slice(0, 10) >= from &&
        !cell.endsWith("snack") &&
        !["cheat", "eat_out", "skip"].includes(value),
    )
    .map(([, value]) => value);
}

function byName(counts: readonly { name: string; count: number }[]) {
  return [...counts].sort((a, b) => (a.name < b.name ? -1 : 1));
}

/** 칸 10개에 대상 12개: 최근 4주에 가장 많이 나온 두 메뉴가 빠지고 나머지 10개가 한 번씩 나온다. */
function expectMostUsedLeftOut(names: readonly string[]) {
  expect(names).toHaveLength(10);
  expect(new Set(names).size).toBe(10);
  expect(names).not.toContain(MOST_USED);
  expect(names).not.toContain(SECOND_MOST);
}

describe("B3-83 1번: 최근 사용 횟수 (loadRecentMenuCounts)", () => {
  it("만들 주 바로 앞 4주의 점심·저녁 레시피 칸을 메뉴 이름으로 센다. 간식·치팅·외식·스킵, 5주 전, 그 주 자신은 세지 않는다", async () => {
    await insertHistory();
    // 5주 전과 만들 주 자신: 세지 않는다
    await insertWeekPlan(test.db, {
      weekStart: "2026-11-02",
      days: HEAVY_WEEK,
      userId: TEST_OWNER,
    });
    await insertWeekPlan(test.db, {
      weekStart: NEXT_WEEK,
      days: HEAVY_WEEK,
      userId: TEST_OWNER,
    });
    const counts = await test.db.transaction((tx) =>
      loadRecentMenuCounts(tx, TEST_OWNER, NEXT_WEEK),
    );
    // HEAVY_WEEK 한 주 = 점심 6칸(MOST_USED) + 저녁 5칸(SECOND_MOST). 두 주라 두 배
    expect(byName(counts)).toEqual(
      byName([
        { name: SECOND_MOST, count: 10 },
        { name: MOST_USED, count: 12 },
      ]),
    );
  });

  it("식단이 없으면 빈 목록이다 (모두 0번)", async () => {
    expect(
      await test.db.transaction((tx) =>
        loadRecentMenuCounts(tx, TEST_OWNER, NEXT_WEEK),
      ),
    ).toEqual([]);
  });

  it("남은 끼니 칸(B3-26)도 먹은 끼니라 센다", async () => {
    await insertWeekPlan(test.db, {
      weekStart: "2026-11-30",
      days: HEAVY_WEEK,
      userId: TEST_OWNER,
    });
    // 화요일 점심을 월요일 점심의 남은 끼니로 표시한다 (같은 레시피)
    const [tuesday] = await test.db
      .update(planItems)
      .set({ leftoverOfDate: "2026-11-30", leftoverOfSlot: "lunch" })
      .where(
        and(eq(planItems.date, "2026-12-01"), eq(planItems.slot, "lunch")),
      )
      .returning({ id: planItems.id });
    expect(tuesday).toBeDefined();
    const counts = await test.db.transaction((tx) =>
      loadRecentMenuCounts(tx, TEST_OWNER, NEXT_WEEK),
    );
    expect(counts.find((menu) => menu.name === MOST_USED)?.count).toBe(6);
  });

  it("다른 계정의 식단은 세지 않는다 (섞임)", async () => {
    await insertApprovedUser(test.db, Y);
    await copyRecipesToUser(test.db, TEST_OWNER, Y, "");
    await insertWeekPlan(test.db, {
      weekStart: "2026-11-30",
      days: HEAVY_WEEK,
      userId: Y,
    });
    await insertWeekPlan(test.db, {
      weekStart: "2026-11-23",
      days: {
        ...HEAVY_WEEK,
        mon: ["제육볶음 + 밥", SNACK, "오징어볶음 + 밥"],
      },
      userId: TEST_OWNER,
    });
    const mine = await test.db.transaction((tx) =>
      loadRecentMenuCounts(tx, TEST_OWNER, NEXT_WEEK),
    );
    expect(mine.find((menu) => menu.name === MOST_USED)?.count).toBe(5);
    expect(mine.find((menu) => menu.name === "제육볶음 + 밥")?.count).toBe(1);
    const theirs = await test.db.transaction((tx) =>
      loadRecentMenuCounts(tx, Y, NEXT_WEEK),
    );
    expect(byName(theirs)).toEqual(
      byName([
        { name: SECOND_MOST, count: 5 },
        { name: MOST_USED, count: 6 },
      ]),
    );
    await test.db.delete(weeklyPlans);
  });
});

describe("B3-83 2번: 생성을 부르는 모든 길이 새 규칙과 최근 횟수로 만든다 (시드 1~5)", () => {
  it("식단 없는 주를 처음 짜기 (regenerateWeekPlan, 저장된 식단 없음)", async () => {
    for (let seed = 1; seed <= 5; seed += 1) {
      await test.db.delete(weeklyPlans);
      await insertHistory();
      await rememberThreeOut();
      expect(
        await regenerateWeekPlan(TEST_OWNER, NEXT_WEEK, test.db, {
          today: SUNDAY,
          seed,
        }),
      ).toMatchObject({ ok: true });
      expectMostUsedLeftOut(await nextWeekMenuNames());
    }
  });

  it("새로 짜기 (초안이 있는 주, 외식 칸은 남는다)", async () => {
    await insertHistory();
    await rememberThreeOut();
    await regenerateWeekPlan(TEST_OWNER, NEXT_WEEK, test.db, {
      today: SUNDAY,
      seed: 99,
    });
    for (let seed = 1; seed <= 5; seed += 1) {
      expect(
        await regenerateWeekPlan(TEST_OWNER, NEXT_WEEK, test.db, {
          today: SUNDAY,
          seed,
        }),
      ).toMatchObject({ ok: true });
      expectMostUsedLeftOut(await nextWeekMenuNames());
    }
  });

  it("일요일 초안 예약 작업 (createSundayDraft)", async () => {
    for (let seed = 1; seed <= 5; seed += 1) {
      await test.db.delete(weeklyPlans);
      await insertHistory();
      await rememberThreeOut();
      expect(
        await createSundayDraft(TEST_OWNER, {}, test.db, {
          today: SUNDAY,
          seed,
        }),
      ).toMatchObject({ ok: true, created: true });
      expectMostUsedLeftOut(await nextWeekMenuNames());
    }
  });

  it("대화 새로 짜기 (regenerate_week 할 일)", async () => {
    await insertHistory();
    await rememberThreeOut();
    await regenerateWeekPlan(TEST_OWNER, NEXT_WEEK, test.db, {
      today: SUNDAY,
      seed: 99,
    });
    for (let seed = 1; seed <= 5; seed += 1) {
      const outcome = await test.db.transaction((tx) =>
        runAssistantAction(
          tx,
          {
            type: "regenerate_week",
            weekStart: NEXT_WEEK,
            seed,
            keepPastDays: false,
          },
          { userId: TEST_OWNER, today: SUNDAY, mode: "apply" },
        ),
      );
      expect(outcome).toMatchObject({ ok: true });
      expectMostUsedLeftOut(await nextWeekMenuNames());
    }
  });

  it("대화 예외 뒤 나머지 새로 짜기 (keepPastDays): 그대로 둔 날의 메뉴도 나온 것으로 센다 (★32)", async () => {
    const wednesday = "2026-12-09";
    const keptNames = [
      "소고기 안심 + 밥",
      "제육볶음 + 밥",
      "오징어볶음 + 밥",
      "새우 볶음 + 밥",
    ];
    for (let seed = 1; seed <= 5; seed += 1) {
      await test.db.delete(weeklyPlans);
      await insertHistory();
      // 월·화는 그대로 둘 날. 수~일 레시피 칸 9칸 가운데 3칸이 외식이라 6칸, 남은 대상은 12 - 4 = 8개
      await insertWeekPlan(test.db, {
        weekStart: NEXT_WEEK,
        userId: TEST_OWNER,
        days: {
          mon: [keptNames[0], SNACK, keptNames[1]],
          tue: [keptNames[2], SNACK, keptNames[3]],
          wed: ["대구 구이 + 밥", SNACK, "eat_out"],
          thu: ["eat_out", SNACK, "닭가슴살 스테이크 + 밥"],
          fri: ["eat_out", SNACK, "대구 구이 + 밥"],
          sat: ["닭가슴살 스테이크 + 밥", SNACK, "소고기 등심 + 밥"],
          sun: ["cheat", SNACK, "차돌박이 숙주볶음 + 밥"],
        },
      });
      expect(
        await regenerateWeekPlan(
          TEST_OWNER,
          NEXT_WEEK,
          test.db,
          { today: wednesday, seed },
          { keepPastDays: true },
        ),
      ).toMatchObject({ ok: true });
      const fresh = await nextWeekMenuNames(NEXT_WEEK, wednesday);
      expect(fresh).toHaveLength(6);
      expect(new Set(fresh).size).toBe(6);
      for (const name of [...keptNames, MOST_USED, SECOND_MOST]) {
        expect(fresh, name).not.toContain(name);
      }
      expect(fresh.every((name) => SEED_MAIN_NAMES.includes(name))).toBe(true);
    }
  });
});
