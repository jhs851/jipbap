import { describe, expect, it } from "vitest";
import { menuWeightsOf } from "./meal-rating.ts";
import { countBalanceViolations } from "./protein-balance.ts";
import { LIGHT_DINNER_NAMES, MAIN_PROTEINS, servesSlot } from "./recipe.ts";
import { generateRepeatedly as generateRepeatedlyFrom } from "./testing/generation-fixtures.ts";
import {
  countRepeatExcess,
  countWeekMenus,
  countWeekProteins,
  dayOf,
  findRepeatedMenus,
  findSameProteinDays,
  findWrongSlotMeals,
  readWeek,
} from "./testing/read-week.ts";
import { LEGACY_SEED_POOL as SEED_POOL } from "./testing/seed-pool.ts";

// 이 파일의 숫자(나온 횟수)는 끼니를 옮기기 전(v3 C-3 전) 시드 풀로 잰 값이다. 평가 반영은 풀 모양과 상관없는 규칙이라
// 옛 풀로 그대로 지킨다. 옮긴 풀의 생성 검사는 generate-week-plan.b3-24.test.ts.
const generateRepeatedly = (
  overrides: Parameters<typeof generateRepeatedlyFrom>[0] = {},
) => generateRepeatedlyFrom({ recipes: SEED_POOL, ...overrides });

// B2-14 A3 평가를 생성에 반영 (v2 Q12: 빈도만 바꾼다, Q53: 우선순위 맨 끝).
// 생성 반복 검사(난수 시드 1~100)를 평가 전과 후에 같은 입력으로 돌려 비교한다.
// B3-82 (decisions 462·464행): 우선순위가 10 > 9 > 5 > 4 > 6 > 평가로 바뀌었고, "별로"가 "또 먹을래"보다 많은 메뉴는
// 규칙 10(1번 이상 넣기)의 대상에서 빠진다. 옛 풀에서는 메뉴 12개가 13칸에 모두 1번씩 들어가 대부분 100번(매주 1번)이고,
// 남는 1칸에 무엇이 두 번 들어가는지만 평가가 바꿀 수 있다. 해산물은 이미 5회라 해산물 메뉴는 두 번째로 들어가지 않는다(규칙 4).
// 그래서 예로 쓰는 메뉴를 연어 구이·대구 구이에서 소고기 등심·돼지 목살 구이(점심·저녁에 모두 있는 이름)로 바꿨다.

const SIRLOIN = "소고기 등심 + 밥";
const PORK_NECK = "돼지 목살 구이 + 밥";
// 평가 전·후의 나온 횟수 (100개 식단의 점심·저녁 합. 2026-12-13 B3-82 생성으로 이 테스트가 잰 값)
const BEFORE_SIRLOIN = 141;
const AFTER_SIRLOIN = 83;
const BEFORE_PORK_NECK = 140;
const AFTER_PORK_NECK = 171;

const BEFORE = generateRepeatedly();
const SIRLOIN_MEH_2 = generateRepeatedly({
  menuRatings: [{ name: SIRLOIN, again: 0, meh: 2 }],
});
const PORK_NECK_AGAIN_2 = generateRepeatedly({
  menuRatings: [{ name: PORK_NECK, again: 2, meh: 0 }],
});

function weeksOf(generated: typeof BEFORE) {
  return generated.map((result) => readWeek(result.plan, SEED_POOL));
}

/** 100개 식단에서 그 메뉴가 점심·저녁에 나온 횟수의 합. */
function appearances(generated: typeof BEFORE, name: string): number {
  return weeksOf(generated).reduce(
    (sum, week) => sum + (countWeekMenus(week).get(name) ?? 0),
    0,
  );
}

/** 규칙 5·4·6·9를 지킨 개수 (100개 식단 전체). */
function softRulePasses(generated: typeof BEFORE) {
  const weeks = weeksOf(generated);
  return {
    rule5MetDays: generated.reduce(
      (sum, result) =>
        sum + result.days.filter((day) => day.verdict.status === "met").length,
      0,
    ),
    rule4BalancedWeeks: weeks.filter(
      (week) =>
        countBalanceViolations(
          MAIN_PROTEINS.map((protein) => countWeekProteins(week)[protein]),
        ) === 0,
    ).length,
    rule6LightSundays: weeks.filter((week) => {
      const dinner = dayOf(week, "sun").dinner.recipe;
      return dinner === null || LIGHT_DINNER_NAMES.includes(dinner.name);
    }).length,
    rule9Weeks: weeks.filter((week) => countRepeatExcess(week) === 0).length,
  };
}

describe('B2-14 1번 (Q12): "소고기 등심 + 밥"에 "별로" 2번', () => {
  it("100개 식단에서 소고기 등심이 나온 횟수가 평가 전보다 적다 (평가 전 141번 → 평가 후 83번)", () => {
    expect(appearances(BEFORE, SIRLOIN)).toBe(BEFORE_SIRLOIN);
    expect(appearances(SIRLOIN_MEH_2, SIRLOIN)).toBe(AFTER_SIRLOIN);
    expect(AFTER_SIRLOIN).toBeLessThan(BEFORE_SIRLOIN);
  });
});

describe('B2-14 2번 (Q12): "돼지 목살 구이 + 밥"에 "또 먹을래" 2번', () => {
  it("100개 식단에서 돼지 목살 구이가 나온 횟수가 평가 전보다 많다 (평가 전 140번 → 평가 후 171번)", () => {
    expect(appearances(BEFORE, PORK_NECK)).toBe(BEFORE_PORK_NECK);
    expect(appearances(PORK_NECK_AGAIN_2, PORK_NECK)).toBe(AFTER_PORK_NECK);
    expect(AFTER_PORK_NECK).toBeGreaterThan(BEFORE_PORK_NECK);
  });
});

describe("B2-14 3번: 평가가 있어도 규칙은 그대로 지킨다", () => {
  it.each([
    ["소고기 등심 별로 2번", SIRLOIN_MEH_2],
    ["돼지 목살 또 먹을래 2번", PORK_NECK_AGAIN_2],
  ])(
    "%s: 규칙 1·2·3·7과 치팅 고정을 100개 모두 지킨다",
    (_label, generated) => {
      for (const week of weeksOf(generated)) {
        expect(findWrongSlotMeals(week)).toEqual([]);
        expect(findRepeatedMenus(week)).toEqual([]);
        expect(findSameProteinDays(week)).toEqual([]);
        expect(dayOf(week, "sun").lunch.kind).toBe("cheat");
      }
    },
  );

  it.each([
    ["소고기 등심 별로 2번", SIRLOIN_MEH_2],
    ["돼지 목살 또 먹을래 2번", PORK_NECK_AGAIN_2],
  ])(
    "%s: 규칙 5·4·6·9의 통과 개수가 평가 전보다 줄지 않는다 (Q53: 평가는 맨 끝)",
    (_label, generated) => {
      const before = softRulePasses(BEFORE);
      const after = softRulePasses(generated);

      expect(after.rule5MetDays).toBeGreaterThanOrEqual(before.rule5MetDays);
      expect(after.rule4BalancedWeeks).toBeGreaterThanOrEqual(
        before.rule4BalancedWeeks,
      );
      expect(after.rule6LightSundays).toBeGreaterThanOrEqual(
        before.rule6LightSundays,
      );
      expect(after.rule9Weeks).toBeGreaterThanOrEqual(before.rule9Weeks);
    },
  );
});

describe("평가가 없으면 평가 전과 같다", () => {
  it("빈 평가 이력이면 같은 시드의 식단이 그대로다", () => {
    const empty = generateRepeatedly({ menuRatings: [] });

    expect(empty.map((result) => result.plan)).toEqual(
      BEFORE.map((result) => result.plan),
    );
  });

  it("별로와 또 먹을래가 같은 수면(차이 0) 무게가 없어 평가 전과 같다", () => {
    const even = generateRepeatedly({
      menuRatings: [{ name: SIRLOIN, again: 1, meh: 1 }],
    });

    expect(even.map((result) => result.plan)).toEqual(
      BEFORE.map((result) => result.plan),
    );
  });
});

describe("B2-14 4번 (Q12): 별로가 많아도 빼지 않는다", () => {
  it('"별로" 10번인 메뉴도 100개 식단에 나온다 (무게가 0이 되지 않는다)', () => {
    const generated = generateRepeatedly({
      menuRatings: [{ name: SIRLOIN, again: 0, meh: 10 }],
    });

    expect(appearances(generated, SIRLOIN)).toBeGreaterThan(0);
  });
});

describe("B2-14 6번 (구현 뒤 추가된 조건, 경계): 무게는 ±4 단계에서 멈춘다", () => {
  it('"별로" 10번의 무게는 상한 1/16이고 "별로" 4번과 같다. "또 먹을래" 10번은 16에서 멈춘다', () => {
    const weights = menuWeightsOf([
      { name: "별로 4번", again: 0, meh: 4 },
      { name: "별로 5번", again: 0, meh: 5 },
      { name: "별로 10번", again: 0, meh: 10 },
      { name: "또 먹을래 10번", again: 10, meh: 0 },
      { name: "또 먹을래 12번, 별로 2번", again: 12, meh: 2 },
    ]);

    expect(Object.fromEntries(weights)).toEqual({
      "별로 4번": 1 / 16,
      "별로 5번": 1 / 16,
      "별로 10번": 1 / 16,
      "또 먹을래 10번": 16,
      "또 먹을래 12번, 별로 2번": 16,
    });
  });

  it('"별로" 10번과 "별로" 4번은 같은 시드에서 식단이 똑같고(상한에서 멈춤), 그 메뉴는 100개 중 0개가 아니게 나온다 (빼지 않는다, Q12)', () => {
    const meh4 = generateRepeatedly({
      menuRatings: [{ name: SIRLOIN, again: 0, meh: 4 }],
    });
    const meh10 = generateRepeatedly({
      menuRatings: [{ name: SIRLOIN, again: 0, meh: 10 }],
    });

    expect(meh10.map((result) => result.plan)).toEqual(
      meh4.map((result) => result.plan),
    );
    expect(appearances(meh10, SIRLOIN)).toBeGreaterThan(0);
    expect(appearances(meh10, SIRLOIN)).toBeLessThan(AFTER_SIRLOIN);
  });
});

describe("B2-14 6번 뒷부분 (구현 뒤 추가된 조건, 2026-11-30 심바 결정 A): 모든 메뉴의 무게가 같으면 평가 전과 같다", () => {
  const ALL_MENUS = [
    ...new Set(
      SEED_POOL.filter((recipe) => recipe.meal !== "snack").map(
        (recipe) => recipe.name,
      ),
    ),
  ];

  it.each([
    ["또 먹을래 3번", { again: 3, meh: 0 }],
    ["또 먹을래 10번 (상한)", { again: 10, meh: 0 }],
  ])(
    "점심·저녁의 모든 메뉴가 같은 수만큼 %s이면 시드 1~100의 식단이 평가 전과 똑같다 (나오는 빈도도 같다)",
    (_label, counts) => {
      const even = generateRepeatedly({
        menuRatings: ALL_MENUS.map((name) => ({ name, ...counts })),
      });

      expect(even.map((result) => result.plan)).toEqual(
        BEFORE.map((result) => result.plan),
      );
    },
  );

  it("B3-82: 모든 메뉴가 같은 수만큼 별로면 모두 규칙 10 대상에서 빠져 평가 전과 같지 않다. 별로 2번과 별로 10번(상한)끼리는 무게가 같아 식단이 똑같다", () => {
    // Q-V3-63 A(decisions 464행): "별로"가 "또 먹을래"보다 많은 메뉴는 1번 이상 넣을 대상이 아니다.
    // 무게가 모두 같다는 점은 그대로라 평가 무게로 생기는 차이는 없다. 달라지는 것은 규칙 10 대상뿐이다.
    const meh2 = generateRepeatedly({
      menuRatings: ALL_MENUS.map((name) => ({ name, again: 0, meh: 2 })),
    });
    const meh10 = generateRepeatedly({
      menuRatings: ALL_MENUS.map((name) => ({ name, again: 0, meh: 10 })),
    });

    expect(meh10.map((result) => result.plan)).toEqual(
      meh2.map((result) => result.plan),
    );
    expect(meh2.map((result) => result.plan)).not.toEqual(
      BEFORE.map((result) => result.plan),
    );
  });

  it("점심 메뉴만 같은 수만큼 별로면 같지 않다: 점심과 저녁에 같은 이름(돼지 목살 구이 + 밥)이 있어 저녁 목살의 무게도 내려간다 (평가는 메뉴 이름으로 묶는다, B2-13 4번)", () => {
    const lunchNames = [
      ...new Set(
        SEED_POOL.filter((recipe) => servesSlot(recipe.meal, "lunch")).map(
          (recipe) => recipe.name,
        ),
      ),
    ];
    expect(
      SEED_POOL.some(
        (recipe) =>
          recipe.meal === "dinner" && lunchNames.includes(recipe.name),
      ),
    ).toBe(true);
    const lunchOnly = generateRepeatedly({
      menuRatings: lunchNames.map((name) => ({ name, again: 0, meh: 2 })),
    });

    expect(lunchOnly.map((result) => result.plan)).not.toEqual(
      BEFORE.map((result) => result.plan),
    );
  });
});
