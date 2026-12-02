import { and, inArray, ne } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { recipes, weeklyPlans } from "../db/schema.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { TEST_OWNER } from "../db/testing/test-owner.ts";
import { generateWeekPlan } from "../domain/generate-week-plan.ts";
import type { Weekday } from "../domain/settings.ts";
import { getSettings, saveSettings } from "./settings.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";
import { cellsOf, menuOf } from "./testing/week-cells.ts";
import {
  confirmWeekPlan,
  getWeekPlanView,
  regenerateWeekPlan,
} from "./week-plan.ts";
import { loadRecipePool, loadWeekBoundary } from "./week-store.ts";

// B-13 주간 식단 저장·불러오기·확정. 메모리 DB(PGlite)에 마이그레이션과 시드를 적용한 뒤 검사한다.
// 날짜와 기대값은 docs/tickets.md B-13에서 옮겨 적었다. 오늘은 2026-12-02(수)로 둔다.

const TODAY = "2026-12-02";
const LAST_WEEK = "2026-11-23";
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";
const at = { today: TODAY };

const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";
const BANANA_1 = "셰이크 1스쿱 + 바나나";

/** 규칙을 지키는 한 주. 월~토는 기준 충족, 일요일은 치팅이 있어 판정 제외다. */
const DAYS: Record<Weekday, DaySpec> = {
  mon: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
  tue: ["소고기 안심 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
  wed: ["오징어볶음 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["두부 김치찌개 + 밥", APPLE_2, "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", BANANA_1, "닭가슴살 스테이크 + 밥"],
};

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

async function view(weekStart: string, today = TODAY) {
  return getWeekPlanView(TEST_OWNER, weekStart, test.db, { today });
}

describe("B-13 1번: 생성 결과를 저장하고 다시 불러온다", () => {
  it("2026-11-30 주를 새로 짜서 저장한 뒤 불러오면 21칸이 저장 전의 생성 결과와 같고 status는 draft다", async () => {
    const expected = generateWeekPlan({
      weekStart: THIS_WEEK,
      recipes: await loadRecipePool(test.db, TEST_OWNER),
      settings: await getSettings(TEST_OWNER, test.db),
      fixedMeals: [],
      boundary: { previousSundayMenuNames: [], nextMondayMenuNames: [] },
      seed: 42,
    });
    if (!expected.ok) throw new Error("생성돼야 한다");

    const result = await regenerateWeekPlan(TEST_OWNER, THIS_WEEK, test.db, {
      ...at,
      seed: 42,
    });
    expect(result.ok).toBe(true);

    const loaded = await view(THIS_WEEK);
    expect(cellsOf(loaded)).toHaveLength(21);
    expect(cellsOf(loaded)).toEqual(expected.plan.items);
    expect(loaded.plan?.status).toBe("draft");
  });

  it("불러온 식단은 월~일 7일이고 하루는 점심, 간식, 저녁 순서다", async () => {
    await regenerateWeekPlan(TEST_OWNER, THIS_WEEK, test.db, {
      ...at,
      seed: 1,
    });
    const loaded = await view(THIS_WEEK);

    expect(loaded.plan?.days.map((day) => day.weekday)).toEqual([
      "mon",
      "tue",
      "wed",
      "thu",
      "fri",
      "sat",
      "sun",
    ]);
    expect(loaded.plan?.days[0].date).toBe("2026-11-30");
    expect(loaded.plan?.days[6].date).toBe("2026-12-06");
    for (const day of loaded.plan?.days ?? []) {
      expect(day.meals.map((meal) => meal.slot)).toEqual([
        "lunch",
        "snack",
        "dinner",
      ]);
    }
  });

  it("하루 합계와 판정이 함께 온다: 월요일 1,715 kcal / 150 g 기준 충족, 일요일은 판정 제외", async () => {
    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: DAYS });
    const loaded = await view(THIS_WEEK);

    expect(loaded.plan?.days[0].verdict).toEqual({
      kcal: 1715,
      proteinG: 150,
      status: "met",
      reasons: [],
    });
    expect(loaded.plan?.days[6].verdict.status).toBe("excluded");
  });
});

describe("B-13 3번: 초안이 있는 주를 새로 짜면 새 결과로 바뀐다", () => {
  it("그 주 식단은 하나뿐이고 메뉴가 새 결과로 바뀐다", async () => {
    await regenerateWeekPlan(TEST_OWNER, THIS_WEEK, test.db, {
      ...at,
      seed: 1,
    });
    const before = cellsOf(await view(THIS_WEEK));

    const result = await regenerateWeekPlan(TEST_OWNER, THIS_WEEK, test.db, {
      ...at,
      seed: 2,
    });
    expect(result.ok).toBe(true);

    const after = await view(THIS_WEEK);
    expect(cellsOf(after)).toHaveLength(21);
    expect(cellsOf(after)).not.toEqual(before);
    expect(after.plan?.status).toBe("draft");
    expect(await test.db.select().from(weeklyPlans)).toHaveLength(1);
  });

  it("기존 초안의 외식·스킵 칸은 새 결과에서도 외식·스킵으로 남는다 (Q8)", async () => {
    await insertWeekPlan(test.db, {
      weekStart: THIS_WEEK,
      days: {
        ...DAYS,
        wed: ["오징어볶음 + 밥", BANANA_2, "eat_out"],
        fri: ["skip", APPLE_2, "소고기 등심 + 밥"],
      },
    });

    for (const seed of [1, 2, 3, 4, 5]) {
      const result = await regenerateWeekPlan(TEST_OWNER, THIS_WEEK, test.db, {
        ...at,
        seed,
      });
      expect(result.ok).toBe(true);
      const menu = menuOf(await view(THIS_WEEK));
      expect(menu["2026-12-02 dinner"]).toBe("eat_out");
      expect(menu["2026-12-04 lunch"]).toBe("skip");
      expect(menu["2026-12-06 lunch"]).toBe("cheat");
      const others = Object.values(menu).filter(
        (name) => name === "eat_out" || name === "skip",
      );
      expect(others).toHaveLength(2);
    }
  });
});

describe("B-13 4번: 확정", () => {
  it("초안을 확정하면 status가 confirmed가 되고 칸은 그대로다", async () => {
    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: DAYS });
    const before = cellsOf(await view(THIS_WEEK));

    expect(await confirmWeekPlan(TEST_OWNER, THIS_WEEK, test.db, at)).toEqual({
      ok: true,
    });

    const after = await view(THIS_WEEK);
    expect(after.plan?.status).toBe("confirmed");
    expect(cellsOf(after)).toEqual(before);
  });

  it("이미 확정된 주를 다시 확정해도 성공이고 그대로다", async () => {
    await insertWeekPlan(test.db, {
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    expect(await confirmWeekPlan(TEST_OWNER, THIS_WEEK, test.db, at)).toEqual({
      ok: true,
    });
    expect((await view(THIS_WEEK)).plan?.status).toBe("confirmed");
  });

  it("식단이 없는 주는 확정할 수 없다", async () => {
    expect(await confirmWeekPlan(TEST_OWNER, THIS_WEEK, test.db, at)).toEqual({
      ok: false,
      reason: "no_plan",
    });
  });
});

describe("B-13 5번: 확정된 식단은 새로 짤 수 없다 (Q6)", () => {
  it("거절되고 식단은 바뀌지 않는다", async () => {
    await insertWeekPlan(test.db, {
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const before = await view(THIS_WEEK);

    const result = await regenerateWeekPlan(TEST_OWNER, THIS_WEEK, test.db, {
      ...at,
      seed: 7,
    });

    expect(result).toEqual({ ok: false, reason: "confirmed_week" });
    expect(await view(THIS_WEEK)).toEqual(before);
  });
});

describe("B-13 6번: 앞 주 일요일과 뒤 주 월요일의 저장된 칸을 규칙 2 검사에 넘긴다 (N3)", () => {
  beforeEach(async () => {
    await insertWeekPlan(test.db, {
      weekStart: LAST_WEEK,
      days: { ...DAYS, sun: ["cheat", BANANA_1, "돼지 목살 구이 + 밥"] },
    });
    await insertWeekPlan(test.db, {
      weekStart: NEXT_WEEK,
      status: "confirmed",
      days: { ...DAYS, mon: ["소고기 등심 + 밥", BANANA_2, "연어 구이 + 밥"] },
    });
  });

  it("경계의 점심·저녁 메뉴 이름을 읽는다. 간식과 치팅은 들어 있지 않다", async () => {
    expect(await loadWeekBoundary(test.db, TEST_OWNER, THIS_WEEK)).toEqual({
      previousSundayMenuNames: ["돼지 목살 구이 + 밥"],
      nextMondayMenuNames: ["소고기 등심 + 밥", "연어 구이 + 밥"],
    });
  });

  it("앞뒤 주의 식단이 없으면 빈 배열이다", async () => {
    expect(await loadWeekBoundary(test.db, TEST_OWNER, "2027-01-04")).toEqual({
      previousSundayMenuNames: [],
      nextMondayMenuNames: [],
    });
  });

  it("그 사이 주를 난수 시드 1~30으로 새로 짜면 월요일에 앞 주 일요일의 메뉴가, 일요일에 뒤 주 월요일의 메뉴가 없다", async () => {
    let sawDifferentPlans = false;
    let first: unknown = null;
    for (let seed = 1; seed <= 30; seed++) {
      const result = await regenerateWeekPlan(TEST_OWNER, THIS_WEEK, test.db, {
        ...at,
        seed,
      });
      expect(result.ok).toBe(true);
      const menu = menuOf(await view(THIS_WEEK));
      for (const slot of ["lunch", "dinner"]) {
        expect(menu[`2026-11-30 ${slot}`]).not.toBe("돼지 목살 구이 + 밥");
        expect(menu[`2026-12-06 ${slot}`]).not.toBe("소고기 등심 + 밥");
        expect(menu[`2026-12-06 ${slot}`]).not.toBe("연어 구이 + 밥");
      }
      first ??= menu;
      if (JSON.stringify(first) !== JSON.stringify(menu)) {
        sawDifferentPlans = true;
      }
    }
    expect(sawDifferentPlans).toBe(true);
  });
});

describe("B-13 7번: 주마다 따로 저장되고 따로 불러온다 (Q7)", () => {
  it("세 주를 각각 불러오면 각 주의 21칸이 오고, 한 주를 바꿔도 다른 두 주는 바뀌지 않는다", async () => {
    await insertWeekPlan(test.db, { weekStart: LAST_WEEK, days: DAYS });
    await regenerateWeekPlan(TEST_OWNER, THIS_WEEK, test.db, {
      ...at,
      seed: 3,
    });
    await regenerateWeekPlan(TEST_OWNER, NEXT_WEEK, test.db, {
      ...at,
      seed: 4,
    });

    const before = {
      last: await view(LAST_WEEK),
      current: await view(THIS_WEEK),
      next: await view(NEXT_WEEK),
    };
    for (const [weekStart, loaded] of [
      [LAST_WEEK, before.last],
      [THIS_WEEK, before.current],
      [NEXT_WEEK, before.next],
    ] as const) {
      const cells = cellsOf(loaded);
      expect(cells).toHaveLength(21);
      expect(cells[0].date).toBe(weekStart);
      expect(loaded.weekStart).toBe(weekStart);
    }

    await regenerateWeekPlan(TEST_OWNER, THIS_WEEK, test.db, {
      ...at,
      seed: 99,
    });

    expect(cellsOf(await view(THIS_WEEK))).not.toEqual(cellsOf(before.current));
    expect(cellsOf(await view(LAST_WEEK))).toEqual(cellsOf(before.last));
    expect(cellsOf(await view(NEXT_WEEK))).toEqual(cellsOf(before.next));
  });
});

describe("B-13 8번: 저장된 적 없는 주는 오류가 아니라 식단 없음이다 (Q7)", () => {
  it("과거 2026-09-21 주와 미래 2027-01-04 주를 불러오면 plan이 null이다", async () => {
    for (const weekStart of ["2026-09-21", "2027-01-04"]) {
      const loaded = await view(weekStart);
      expect(loaded.plan).toBeNull();
      expect(loaded.weekStart).toBe(weekStart);
    }
  });

  it("월요일이 아닌 날짜를 넘기면 넘긴 쪽의 실수라 오류다", async () => {
    await expect(view("2026-12-02")).rejects.toThrow();
    await expect(view("abc")).rejects.toThrow();
  });
});

describe("B-13 9번: 과거 주에는 저장도 확정도 할 수 없다 (N1)", () => {
  it("오늘이 2026-12-02일 때 2026-11-23 주를 새로 짜려 하면 거절되고 이유가 온다. 식단은 생기지 않는다", async () => {
    const result = await regenerateWeekPlan(TEST_OWNER, LAST_WEEK, test.db, {
      ...at,
      seed: 1,
    });
    expect(result).toEqual({ ok: false, reason: "past_week" });
    expect((await view(LAST_WEEK)).plan).toBeNull();
  });

  it("과거 주의 초안을 새로 짜거나 확정하려 하면 거절되고 그대로다", async () => {
    await insertWeekPlan(test.db, { weekStart: LAST_WEEK, days: DAYS });
    const before = await view(LAST_WEEK);

    expect(
      await regenerateWeekPlan(TEST_OWNER, LAST_WEEK, test.db, {
        ...at,
        seed: 1,
      }),
    ).toEqual({ ok: false, reason: "past_week" });
    expect(await confirmWeekPlan(TEST_OWNER, LAST_WEEK, test.db, at)).toEqual({
      ok: false,
      reason: "past_week",
    });
    expect(await view(LAST_WEEK)).toEqual(before);
    expect(before.plan?.status).toBe("draft");
  });

  it("일요일(2026-12-06)에는 그 주가 아직 이번 주라 저장되고, 다음 날(2026-12-07)에는 과거 주라 거절된다", async () => {
    expect(
      (
        await regenerateWeekPlan(TEST_OWNER, THIS_WEEK, test.db, {
          today: "2026-12-06",
        })
      ).ok,
    ).toBe(true);
    expect(
      await regenerateWeekPlan(TEST_OWNER, THIS_WEEK, test.db, {
        today: "2026-12-07",
      }),
    ).toEqual({ ok: false, reason: "past_week" });
  });
});

describe("B-13 10번: 이번 주와 미래 주에는 저장된다 (N3)", () => {
  it("오늘이 2026-12-02일 때 2026-11-30, 2026-12-07, 2027-01-04 주를 새로 짜면 저장된다", async () => {
    for (const weekStart of [THIS_WEEK, NEXT_WEEK, "2027-01-04"]) {
      const result = await regenerateWeekPlan(
        TEST_OWNER,
        weekStart,
        test.db,
        at,
      );
      expect(result.ok, weekStart).toBe(true);
      expect(cellsOf(await view(weekStart))).toHaveLength(21);
    }
  });

  it("난수 시드를 넘기지 않으면 매번 새로 뽑는다 (여러 번 짜면 다른 식단이 나온다)", async () => {
    const menus = new Set<string>();
    for (let count = 0; count < 5; count++) {
      await regenerateWeekPlan(TEST_OWNER, THIS_WEEK, test.db, at);
      menus.add(JSON.stringify(menuOf(await view(THIS_WEEK))));
    }
    expect(menus.size).toBeGreaterThan(1);
  });

  it("주의 값이 월요일 날짜가 아니면 거절한다 (서버 액션은 누구나 부를 수 있다)", async () => {
    for (const weekStart of [
      "2026-12-02",
      "abc",
      "",
      null,
      undefined,
      20261130,
    ]) {
      expect(
        await regenerateWeekPlan(TEST_OWNER, weekStart, test.db, at),
      ).toEqual({
        ok: false,
        reason: "invalid_input",
      });
      expect(await confirmWeekPlan(TEST_OWNER, weekStart, test.db, at)).toEqual(
        {
          ok: false,
          reason: "invalid_input",
        },
      );
    }
    expect(await test.db.select().from(weeklyPlans)).toHaveLength(0);
  });
});

describe("B-13 11번: 지금 설정의 기준값이 함께 온다", () => {
  it("기본 설정이면 1,800과 165이고, 2,000으로 바꾼 뒤 다시 불러오면 2,000이다", async () => {
    expect((await view(THIS_WEEK)).standard).toEqual({
      dailyKcal: 1800,
      dailyProteinG: 165,
    });

    await saveSettings(
      TEST_OWNER,
      {
        dailyKcal: 2000,
        dailyProteinG: 165,
        cheatWeekday: "sun",
        cheatSlot: "lunch",
      },
      test.db,
    );

    expect((await view(THIS_WEEK)).standard).toEqual({
      dailyKcal: 2000,
      dailyProteinG: 165,
    });
  });

  it("상태 표시는 지금 기준으로 다시 판정된다 (Q11): 2,000 kcal로 바꾸면 1,715 kcal인 월요일이 칼로리 부족이다", async () => {
    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: DAYS });
    await saveSettings(
      TEST_OWNER,
      {
        dailyKcal: 2000,
        dailyProteinG: 165,
        cheatWeekday: "sun",
        cheatSlot: "lunch",
      },
      test.db,
    );
    expect((await view(THIS_WEEK)).plan?.days[0].verdict).toMatchObject({
      status: "missed",
      reasons: ["kcal_low"],
    });
  });
});

describe("B-13 12번: 과거 주 / 이번 주 / 미래 주가 함께 온다", () => {
  it("오늘이 2026-12-02일 때 세 주가 각각 past, current, future다. 식단이 없는 주도 같다", async () => {
    const expected = [
      [LAST_WEEK, "past", -1],
      [THIS_WEEK, "current", 0],
      [NEXT_WEEK, "future", 1],
    ] as const;

    for (const [weekStart, period, offset] of expected) {
      const loaded = await view(weekStart);
      expect(loaded.plan).toBeNull();
      expect(loaded).toMatchObject({
        period,
        weeksFromToday: offset,
        today: TODAY,
      });
    }

    for (const [weekStart] of expected) {
      await insertWeekPlan(test.db, { weekStart, days: DAYS });
    }
    for (const [weekStart, period] of expected) {
      const loaded = await view(weekStart);
      expect(loaded.plan).not.toBeNull();
      expect(loaded.period).toBe(period);
    }
  });
});

describe("B-13 13번: 새로 짠 결과에 기준을 맞추지 못한 날의 수가 들어 있다", () => {
  it("기본 설정과 시드 풀이면 0이다", async () => {
    for (const seed of [1, 2, 3]) {
      expect(
        await regenerateWeekPlan(TEST_OWNER, THIS_WEEK, test.db, {
          ...at,
          seed,
        }),
      ).toEqual({ ok: true, missedDayCount: 0 });
    }
  });

  it("기준 단백질이 210 g이고 외식·스킵이 없는 주면 6이다 (월~토. 치팅이 있는 일요일은 판정 제외)", async () => {
    // B3-23 뒤 시드 풀의 하루 단백질은 최대 180 g(닭가슴살 스테이크 점심 + 소고기 등심 저녁 + 셰이크 2스쿱 바나나)이라
    // 210 g의 하한 189 g(90%)에 닿지 못한다. 옮기기 전 풀(최대 175 g)에서는 200 g이었다.
    await saveSettings(
      TEST_OWNER,
      {
        dailyKcal: 1800,
        dailyProteinG: 210,
        cheatWeekday: "sun",
        cheatSlot: "lunch",
      },
      test.db,
    );
    expect(
      await regenerateWeekPlan(TEST_OWNER, THIS_WEEK, test.db, {
        ...at,
        seed: 1,
      }),
    ).toEqual({ ok: true, missedDayCount: 6 });

    const statuses = (await view(THIS_WEEK)).plan?.days.map(
      (day) => day.verdict.status,
    );
    expect(statuses).toEqual([
      "missed",
      "missed",
      "missed",
      "missed",
      "missed",
      "missed",
      "excluded",
    ]);
  });
});

describe("B-13: 레시피가 모자라 만들 수 없으면 사유와 함께 거절되고 기존 초안은 그대로다", () => {
  it("점심 활성 레시피가 1개뿐이면 lunch_recipes_too_few다", async () => {
    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: DAYS });
    const before = await view(THIS_WEEK);
    await test.db
      .update(recipes)
      .set({ isActive: false })
      .where(
        and(
          inArray(recipes.meal, ["lunch", "lunch_dinner"]),
          ne(recipes.name, "제육볶음 + 밥"),
        ),
      );

    expect(
      await regenerateWeekPlan(TEST_OWNER, THIS_WEEK, test.db, at),
    ).toEqual({
      ok: false,
      reason: "lunch_recipes_too_few",
    });
    expect(cellsOf(await view(THIS_WEEK))).toEqual(cellsOf(before));
  });
});

describe("B-05 6번: 설정을 저장한 뒤 다시 불러온 21칸이 같다 (Q11)", () => {
  it("설정 네 항목을 모두 바꿔도 불러온 식단의 21칸과 상태가 그대로다", async () => {
    await regenerateWeekPlan(TEST_OWNER, THIS_WEEK, test.db, {
      ...at,
      seed: 5,
    });
    const before = await view(THIS_WEEK);

    const saved = await saveSettings(
      TEST_OWNER,
      {
        dailyKcal: 2000,
        dailyProteinG: 200,
        cheatWeekday: "sat",
        cheatSlot: "dinner",
      },
      test.db,
    );
    expect(saved.ok).toBe(true);

    const after = await view(THIS_WEEK);
    expect(cellsOf(after)).toEqual(cellsOf(before));
    expect(after.plan?.status).toBe(before.plan?.status);
  });
});
