import { describe, expect, it } from "vitest";
import { generateWeekPlan } from "./generate-week-plan.ts";
import {
  DEFAULT_INPUT,
  generateRepeatedly,
  NO_BOUNDARY,
} from "./testing/generation-fixtures.ts";
import {
  dayOf,
  findRepeatedMenus,
  findSameProteinDays,
  menuNamesOf,
  readWeek,
} from "./testing/read-week.ts";
import { keepOnly, SEED_POOL } from "./testing/seed-pool.ts";

// B-07 규칙 2·3: 이틀 연속 금지, 같은 날 주 단백질 겹침 금지.

const weeks = generateRepeatedly().map(({ plan }) => readWeek(plan, SEED_POOL));

describe("B-07 1번 [규칙 2]: 같은 끼니에 이틀 연속 같은 레시피가 없다", () => {
  it("생성 반복 검사: 어떤 날 d와 d+1에도 점심끼리, 저녁끼리 같은 레시피가 없다", () => {
    for (const week of weeks) {
      for (let day = 0; day + 1 < week.length; day++) {
        for (const slot of ["lunch", "dinner"] as const) {
          const today = week[day][slot].recipe;
          const tomorrow = week[day + 1][slot].recipe;
          if (today === null || tomorrow === null) continue;
          expect(tomorrow.id, `${week[day].weekday} ${slot}`).not.toBe(
            today.id,
          );
        }
      }
    }
  });
});

describe("B-07 2번 [규칙 2]: 메뉴 이름 기준, 점심·저녁은 끼니를 가리지 않는다 (Q1)", () => {
  it("생성 반복 검사: 전날 점심·저녁에 나온 메뉴 이름은 다음 날 점심·저녁 어디에도 없다", () => {
    for (const week of weeks) {
      expect(findRepeatedMenus(week)).toEqual([]);
    }
  });

  it('점심과 저녁에 같은 이름만 있는 풀에서는 한 주를 만들 수 없다 (월 저녁 "돼지 목살 구이 + 밥"이면 화 점심에도 못 쓴다)', () => {
    // 점심 2개, 저녁 2개가 모두 "돼지 목살 구이 + 밥"과 "소고기 등심 + 밥"이다.
    // 끼니별로만 검사한다면 번갈아 놓아 한 주를 만들 수 있지만, 이름 기준이라 둘째 날에 쓸 메뉴가 없다.
    const names = ["돼지 목살 구이 + 밥", "소고기 등심 + 밥"];
    const pool = keepOnly(
      keepOnly(SEED_POOL, "lunch", ...names),
      "dinner",
      ...names,
    );

    expect(
      generateWeekPlan({ ...DEFAULT_INPUT, recipes: pool, seed: 1 }),
    ).toEqual({
      ok: false,
      reason: "not_enough_recipes",
    });
  });
});

describe("B-07 3번 [규칙 2]: 지난 주 일요일과도 검사한다 (Q1)", () => {
  const boundary = {
    ...NO_BOUNDARY,
    previousSundayMenuNames: ["돼지 목살 구이 + 밥"],
  };

  it('생성 반복 검사: 지난 주 일요일 저녁이 "돼지 목살 구이 + 밥"이면 월요일 점심·저녁에 그 메뉴가 없다', () => {
    for (const { plan } of generateRepeatedly({ boundary })) {
      const monday = dayOf(readWeek(plan, SEED_POOL), "mon");
      expect(menuNamesOf(monday)).not.toContain("돼지 목살 구이 + 밥");
    }
  });

  it("지난 주 식단이 없으면 이 검사 없이 오류 없이 생성되고, 월요일에 그 메뉴가 나오는 식단도 있다", () => {
    const withPorkOnMonday = weeks.filter((week) =>
      menuNamesOf(dayOf(week, "mon")).includes("돼지 목살 구이 + 밥"),
    );
    expect(weeks).toHaveLength(100);
    expect(withPorkOnMonday.length).toBeGreaterThan(0);
  });
});

describe("B-07 4번 [규칙 2]: 간식은 규칙 2의 대상이 아니다 (Q1)", () => {
  it("생성 반복 검사: 이틀 연속 같은 간식이 나오는 식단이 있고, 그래도 생성된다", () => {
    const withRepeatedSnack = weeks.filter((week) =>
      week.some(
        (day, index) =>
          index > 0 &&
          day.snack.recipe !== null &&
          day.snack.recipe.id === week[index - 1].snack.recipe?.id,
      ),
    );
    expect(withRepeatedSnack.length).toBeGreaterThan(0);
  });

  it("활성 간식이 1개뿐이어도 생성된다 (7일 모두 같은 간식)", () => {
    const pool = keepOnly(SEED_POOL, "snack", "셰이크 2스쿱 + 바나나");

    for (const { plan } of generateRepeatedly({ recipes: pool })) {
      const snacks = readWeek(plan, pool).map((day) => day.snack.recipe?.name);
      expect(new Set(snacks)).toEqual(new Set(["셰이크 2스쿱 + 바나나"]));
    }
  });
});

describe("B-07 5번 [규칙 3]: 같은 날 점심과 저녁의 주 단백질이 겹치지 않는다", () => {
  it("생성 반복 검사: 어떤 날에도 점심과 저녁의 주 단백질이 같지 않다", () => {
    for (const week of weeks) {
      expect(findSameProteinDays(week)).toEqual([]);
    }
  });

  it('생성 반복 검사: 점심이 "제육볶음 + 밥"(돼지)인 날 저녁은 "돼지 목살 구이 + 밥"이 아니다', () => {
    const porkLunchDays = weeks
      .flat()
      .filter((day) => day.lunch.recipe?.name === "제육볶음 + 밥");

    expect(porkLunchDays.length).toBeGreaterThan(0);
    for (const day of porkLunchDays) {
      expect(day.dinner.recipe?.name).not.toBe("돼지 목살 구이 + 밥");
    }
  });
});

describe("B-07 6번 [규칙 3]: 해산물은 한 분류다 (Q2)", () => {
  it('생성 반복 검사: 점심이 "오징어볶음 + 밥"인 날 저녁은 연어·새우·대구가 아니다', () => {
    const squidLunchDays = weeks
      .flat()
      .filter((day) => day.lunch.recipe?.name === "오징어볶음 + 밥");

    expect(squidLunchDays.length).toBeGreaterThan(0);
    for (const day of squidLunchDays) {
      expect([
        "연어 구이 + 밥",
        "새우 + 두부 + 밥",
        "대구 구이 + 밥",
      ]).not.toContain(day.dinner.recipe?.name);
    }
  });
});

describe("B-07 7번: 규칙 2를 지킬 수 없으면 생성하지 않는다 (Q4)", () => {
  it('점심 풀에 활성 레시피가 1개뿐이면 "점심 메뉴가 2개 이상 필요합니다"에 해당하는 오류를 돌려준다', () => {
    const pool = keepOnly(SEED_POOL, "lunch", "제육볶음 + 밥");

    expect(
      generateWeekPlan({ ...DEFAULT_INPUT, recipes: pool, seed: 1 }),
    ).toEqual({
      ok: false,
      reason: "lunch_recipes_too_few",
    });
  });

  it("저녁 풀에 활성 레시피가 1개뿐이면 저녁 쪽 오류를 돌려준다", () => {
    const pool = keepOnly(SEED_POOL, "dinner", "연어 구이 + 밥");

    expect(
      generateWeekPlan({ ...DEFAULT_INPUT, recipes: pool, seed: 1 }),
    ).toEqual({
      ok: false,
      reason: "dinner_recipes_too_few",
    });
  });

  it("점심 풀에 활성 레시피가 없어도 점심 쪽 오류다", () => {
    const pool = keepOnly(SEED_POOL, "lunch");

    expect(
      generateWeekPlan({ ...DEFAULT_INPUT, recipes: pool, seed: 1 }),
    ).toEqual({
      ok: false,
      reason: "lunch_recipes_too_few",
    });
  });

  it("활성 간식이 없으면 레시피가 모자란다는 오류를 돌려준다", () => {
    const pool = keepOnly(SEED_POOL, "snack");

    expect(
      generateWeekPlan({ ...DEFAULT_INPUT, recipes: pool, seed: 1 }),
    ).toEqual({
      ok: false,
      reason: "not_enough_recipes",
    });
  });

  it("규칙 3을 지킬 수 없는 풀(점심·저녁이 모두 돼지)도 생성하지 않는다", () => {
    const pool = keepOnly(
      keepOnly(SEED_POOL, "lunch", "제육볶음 + 밥", "돼지 목살 구이 + 밥"),
      "dinner",
      "돼지 목살 구이 + 밥",
    );
    const result = generateWeekPlan({
      ...DEFAULT_INPUT,
      recipes: pool,
      seed: 1,
    });

    expect(result.ok).toBe(false);
  });

  it("거절은 난수 시드와 상관없다", () => {
    const pool = keepOnly(SEED_POOL, "lunch", "제육볶음 + 밥");
    for (const seed of [1, 2, 3, 50, 100]) {
      expect(
        generateWeekPlan({ ...DEFAULT_INPUT, recipes: pool, seed }).ok,
      ).toBe(false);
    }
  });
});

describe("B-07 8번 [규칙 2]: 다음 주 월요일과도 검사한다 (N3)", () => {
  it('생성 반복 검사: 다음 주 월요일 점심이 "소고기 등심 + 밥"이면 일요일 저녁에 그 메뉴가 없다', () => {
    const boundary = {
      ...NO_BOUNDARY,
      nextMondayMenuNames: ["소고기 등심 + 밥"],
    };

    for (const { plan } of generateRepeatedly({ boundary })) {
      const sunday = dayOf(readWeek(plan, SEED_POOL), "sun");
      expect(sunday.dinner.recipe?.name).not.toBe("소고기 등심 + 밥");
    }
  });

  it('생성 반복 검사: 다음 주 월요일에 "닭가슴살 스테이크 + 밥"이 있으면 일요일 저녁은 100개 모두 그 메뉴가 아니다', () => {
    // 기본 입력에서는 일요일 저녁이 가벼운 저녁(닭가슴살 또는 대구)이라 등심은 원래 잘 나오지 않는다.
    // 원래 나오던 메뉴가 경계 때문에 빠지는지를 닭가슴살로 한 번 더 본다.
    const boundary = {
      ...NO_BOUNDARY,
      nextMondayMenuNames: ["닭가슴살 스테이크 + 밥"],
    };
    const chickenOnSunday = weeks.filter(
      (week) =>
        dayOf(week, "sun").dinner.recipe?.name === "닭가슴살 스테이크 + 밥",
    );
    expect(chickenOnSunday.length).toBeGreaterThan(0);

    for (const { plan } of generateRepeatedly({ boundary })) {
      const sunday = dayOf(readWeek(plan, SEED_POOL), "sun");
      expect(sunday.dinner.recipe?.name).not.toBe("닭가슴살 스테이크 + 밥");
    }
  });
});
