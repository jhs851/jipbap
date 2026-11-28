import { describe, expect, it } from "vitest";
import { findClosestSnacks } from "./day-options.ts";
import { findNutritionGaps } from "./day-verdict.ts";
import { generateWeekPlan } from "./generate-week-plan.ts";
import type { PoolRecipe } from "./recipe.ts";
import {
  DEFAULT_INPUT,
  DEFAULT_SETTINGS,
  expectGenerated,
  generateRepeatedly,
} from "./testing/generation-fixtures.ts";
import { type ReadDay, readWeek } from "./testing/read-week.ts";
import { SEED_POOL, seedRecipe } from "./testing/seed-pool.ts";

// B-08 규칙 5: 하루 합계와 간식 조정 (5~7번, 8번의 생성 쪽). 하루 판정 함수(1~4번)는 day-verdict.test.ts에 있다.

const results = generateRepeatedly();
const weeks = results.map(({ plan }) => readWeek(plan, SEED_POOL));

function isJudged(day: ReadDay): boolean {
  return (
    day.lunch.kind === "recipe" &&
    day.snack.kind === "recipe" &&
    day.dinner.kind === "recipe"
  );
}

function totalsOf(day: ReadDay) {
  const recipes = [
    day.lunch.recipe,
    day.snack.recipe,
    day.dinner.recipe,
  ].filter((recipe) => recipe !== null);
  return {
    kcal: recipes.reduce((sum, recipe) => sum + recipe.kcal, 0),
    proteinG: recipes.reduce((sum, recipe) => sum + recipe.proteinG, 0),
  };
}

describe("B-08 5번 [규칙 5]: 판정 대상 날은 모두 기준 충족이다", () => {
  it('생성 반복 검사: 시드 풀·기본 설정이면 월~토 600일이 모두 "기준 충족"이다', () => {
    const judgedDays = weeks.flat().filter(isJudged);
    expect(judgedDays).toHaveLength(600);

    for (const day of judgedDays) {
      // 생성 결과의 판정을 믿지 않고 합계를 다시 더해 범위를 직접 본다 (기본 1,620~1,980 kcal, 148.5 g 이상).
      const totals = totalsOf(day);
      expect(totals.kcal, day.date).toBeGreaterThanOrEqual(1620);
      expect(totals.kcal, day.date).toBeLessThanOrEqual(1980);
      expect(totals.proteinG, day.date).toBeGreaterThanOrEqual(148.5);
    }
  });

  it("생성 반복 검사: 결과의 하루 판정도 월~토는 met, 치팅이 있는 일요일은 excluded이고 missedDays는 비어 있다", () => {
    for (const result of results) {
      expect(result.days.map((day) => day.date)).toEqual(
        readWeek(result.plan, SEED_POOL).map((day) => day.date),
      );
      expect(result.days.map((day) => day.verdict.status)).toEqual([
        "met",
        "met",
        "met",
        "met",
        "met",
        "met",
        "excluded",
      ]);
      expect(result.missedDays).toEqual([]);
    }
  });

  it("생성 반복 검사: 결과의 하루 합계는 그 날 레시피의 합과 같다", () => {
    results.forEach((result, index) => {
      weeks[index].forEach((day, dayIndex) => {
        const verdict = result.days[dayIndex].verdict;
        expect({ kcal: verdict.kcal, proteinG: verdict.proteinG }).toEqual(
          totalsOf(day),
        );
      });
    });
  });
});

describe("B-08 6번 [규칙 5-간식 조정]: 기준에 맞는 간식을 고른다", () => {
  const lunch = seedRecipe("lunch", "소고기 안심 + 밥");
  const dinner = seedRecipe("dinner", "돼지 목살 구이 + 밥");
  const snacks = SEED_POOL.filter((recipe) => recipe.slot === "snack");
  const total = (snack: PoolRecipe) => ({
    kcal: lunch.kcal + snack.kcal + dinner.kcal,
    proteinG: lunch.proteinG + snack.proteinG + dinner.proteinG,
  });

  it("점심 소고기 안심, 저녁 돼지 목살 구이인 날에는 셰이크 2스쿱 계열만 고를 수 있다", () => {
    const closest = findClosestSnacks(lunch, dinner, snacks, DEFAULT_SETTINGS);

    expect(closest.distance).toBe(0);
    expect(closest.snacks.map((snack) => snack.name)).toEqual([
      "셰이크 2스쿱 + 바나나",
      "셰이크 2스쿱 + 사과",
    ]);
  });

  it("2스쿱 + 바나나면 1,685 kcal / 161 g, 2스쿱 + 사과면 1,675 kcal / 161 g으로 기준 충족이다", () => {
    const banana = total(seedRecipe("snack", "셰이크 2스쿱 + 바나나"));
    const apple = total(seedRecipe("snack", "셰이크 2스쿱 + 사과"));

    expect(banana).toEqual({ kcal: 1685, proteinG: 161 });
    expect(apple).toEqual({ kcal: 1675, proteinG: 161 });
    expect(findNutritionGaps(banana, DEFAULT_SETTINGS)).toEqual([]);
    expect(findNutritionGaps(apple, DEFAULT_SETTINGS)).toEqual([]);
  });

  it("1스쿱 + 바나나면 1,565 kcal, 1스쿱 + 삶은 계란이면 1,535 kcal로 미달이다", () => {
    const banana = total(seedRecipe("snack", "셰이크 1스쿱 + 바나나"));
    const egg = total(seedRecipe("snack", "셰이크 1스쿱 + 삶은 계란"));

    expect(banana.kcal).toBe(1565);
    expect(egg.kcal).toBe(1535);
    expect(findNutritionGaps(banana, DEFAULT_SETTINGS)).toContain("kcal_low");
    expect(findNutritionGaps(egg, DEFAULT_SETTINGS)).toContain("kcal_low");
  });

  it("생성 반복 검사: 그 점심과 저녁이 만난 날의 간식은 100개 식단에서 모두 2스쿱 계열이다", () => {
    const days = weeks
      .flat()
      .filter(
        (day) =>
          day.lunch.recipe?.id === lunch.id &&
          day.dinner.recipe?.id === dinner.id,
      );

    expect(days.length).toBeGreaterThan(0);
    for (const day of days) {
      expect(["셰이크 2스쿱 + 바나나", "셰이크 2스쿱 + 사과"]).toContain(
        day.snack.recipe?.name,
      );
    }
  });

  it("1스쿱 간식으로도 기준이 맞는 날에는 1스쿱 간식도 고를 수 있다 (2스쿱만 고르는 것이 아니다)", () => {
    const closest = findClosestSnacks(
      seedRecipe("lunch", "돼지 목살 구이 + 밥"),
      seedRecipe("dinner", "소고기 등심 + 밥"),
      snacks,
      DEFAULT_SETTINGS,
    );

    expect(closest.snacks.map((snack) => snack.name)).toEqual([
      "셰이크 2스쿱 + 바나나",
      "셰이크 2스쿱 + 사과",
      "셰이크 1스쿱 + 삶은 계란",
    ]);
  });

  it("기준을 맞추는 간식이 없으면 가장 덜 벗어나는 간식을 고른다 (Q4)", () => {
    // 제육볶음(45 g) + 차돌박이 숙주볶음(48 g)은 어떤 간식으로도 단백질이 모자란다. 그중 단백질이 가장 많은 쪽이 가깝다.
    const closest = findClosestSnacks(
      seedRecipe("lunch", "제육볶음 + 밥"),
      seedRecipe("dinner", "차돌박이 숙주볶음 + 밥"),
      snacks,
      DEFAULT_SETTINGS,
    );

    expect(closest.distance).toBeGreaterThan(0);
    expect(closest.snacks.map((snack) => snack.name)).toEqual([
      "셰이크 2스쿱 + 바나나",
      "셰이크 2스쿱 + 사과",
    ]);
  });
});

describe("B-08 7번 [규칙 5]: 어떤 간식으로도 기준을 맞출 수 없는 조합은 나오지 않는다", () => {
  const pairCount = (lunchName: string, dinnerName: string) =>
    weeks
      .flat()
      .filter(isJudged)
      .filter(
        (day) =>
          day.lunch.recipe?.name === lunchName &&
          day.dinner.recipe?.name === dinnerName,
      ).length;

  it('생성 반복 검사: 판정 대상 날에 점심 "제육볶음 + 밥" + 저녁 "차돌박이 숙주볶음 + 밥"은 없다 (단백질 최대 143 g)', () => {
    expect(pairCount("제육볶음 + 밥", "차돌박이 숙주볶음 + 밥")).toBe(0);
  });

  it('생성 반복 검사: 판정 대상 날에 점심 "소고기 안심 + 밥" + 저녁 "새우 + 두부 + 밥"은 없다 (칼로리 최대 1,615 kcal)', () => {
    expect(pairCount("소고기 안심 + 밥", "새우 + 두부 + 밥")).toBe(0);
  });

  it("두 조합은 규칙 3으로는 막히지 않는다 (규칙 5가 막는다는 확인)", () => {
    expect(seedRecipe("lunch", "제육볶음 + 밥").mainProtein).not.toBe(
      seedRecipe("dinner", "차돌박이 숙주볶음 + 밥").mainProtein,
    );
    expect(seedRecipe("lunch", "소고기 안심 + 밥").mainProtein).not.toBe(
      seedRecipe("dinner", "새우 + 두부 + 밥").mainProtein,
    );
  });
});

describe("B-08 8번: 끼니별 목표 범위는 생성에 쓰이지 않는다 (S1)", () => {
  it("끼니별 범위를 벗어난 레시피만 있는 풀로도 하루 합계가 맞으면 기준 충족인 식단이 나온다", () => {
    // SPEC 2장의 끼니별 범위(점심 620~780 kcal, 간식 190~340 kcal, 저녁 625~755 kcal) 밖의 값만 썼다.
    const recipe = (
      id: number,
      slot: PoolRecipe["slot"],
      mainProtein: PoolRecipe["mainProtein"],
      kcal: number,
      proteinG: number,
    ): PoolRecipe => ({
      id,
      name: `범위 밖 ${id}`,
      slot,
      mainProtein,
      kcal,
      proteinG,
      isActive: true,
    });
    const pool = [
      recipe(1, "lunch", "beef", 1000, 90),
      recipe(2, "lunch", "pork", 990, 88),
      recipe(3, "dinner", "seafood", 600, 40),
      recipe(4, "dinner", "chicken", 610, 42),
      recipe(5, "snack", null, 100, 30),
    ];
    const result = expectGenerated(
      generateWeekPlan({ ...DEFAULT_INPUT, recipes: pool, seed: 1 }),
    );

    expect(result.missedDays).toEqual([]);
    expect(
      result.days.filter((day) => day.verdict.status === "met"),
    ).toHaveLength(6);
  });
});
