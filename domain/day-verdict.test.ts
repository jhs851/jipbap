import { describe, expect, it } from "vitest";
import {
  distanceFromStandard,
  findNutritionGaps,
  type JudgedMeal,
  judgeDay,
} from "./day-verdict.ts";
import { seedRecipe } from "./testing/seed-pool.ts";

// B-08 하루 판정 (1~4번, 8번). 기준 숫자는 인수 조건에 적힌 값이다.

const STANDARD = { dailyKcal: 1800, dailyProteinG: 165 };

function meal(slot: "lunch" | "dinner" | "snack", name: string): JudgedMeal {
  const recipe = seedRecipe(slot, name);
  return {
    kind: "recipe",
    recipe: { kcal: recipe.kcal, proteinG: recipe.proteinG },
  };
}

describe("B-08 1번: 기준 1,800 / 165의 경계", () => {
  it('1,620 kcal · 148.5 g은 "기준 충족"이다 (하한 경계 포함)', () => {
    expect(
      findNutritionGaps({ kcal: 1620, proteinG: 148.5 }, STANDARD),
    ).toEqual([]);
  });

  it('1,980 kcal · 200 g은 "기준 충족"이다 (상한 경계 포함, 단백질 상한 없음 S2)', () => {
    expect(findNutritionGaps({ kcal: 1980, proteinG: 200 }, STANDARD)).toEqual(
      [],
    );
    expect(findNutritionGaps({ kcal: 1800, proteinG: 1000 }, STANDARD)).toEqual(
      [],
    );
  });

  it('1,619 kcal는 "칼로리 부족"이다', () => {
    expect(findNutritionGaps({ kcal: 1619, proteinG: 165 }, STANDARD)).toEqual([
      "kcal_low",
    ]);
  });

  it('1,981 kcal는 "칼로리 초과"다', () => {
    expect(findNutritionGaps({ kcal: 1981, proteinG: 165 }, STANDARD)).toEqual([
      "kcal_high",
    ]);
  });

  it('148.4 g은 "단백질 부족"이다', () => {
    expect(
      findNutritionGaps({ kcal: 1800, proteinG: 148.4 }, STANDARD),
    ).toEqual(["protein_low"]);
  });

  it("칼로리와 단백질이 둘 다 벗어나면 두 사유가 모두 나온다", () => {
    expect(
      findNutritionGaps({ kcal: 1619, proteinG: 148.4 }, STANDARD),
    ).toEqual(["kcal_low", "protein_low"]);
    expect(findNutritionGaps({ kcal: 1981, proteinG: 100 }, STANDARD)).toEqual([
      "kcal_high",
      "protein_low",
    ]);
  });
});

describe("B-08 2번: 기준을 2,000 / 180으로 바꾸면 범위가 따라 바뀐다", () => {
  const changed = { dailyKcal: 2000, dailyProteinG: 180 };

  it('칼로리 1,800~2,200, 단백질 162 g 이상이 "기준 충족"이다', () => {
    expect(findNutritionGaps({ kcal: 1800, proteinG: 162 }, changed)).toEqual(
      [],
    );
    expect(findNutritionGaps({ kcal: 2200, proteinG: 162 }, changed)).toEqual(
      [],
    );
  });

  it("그 바로 바깥은 벗어난다", () => {
    expect(findNutritionGaps({ kcal: 1799, proteinG: 162 }, changed)).toEqual([
      "kcal_low",
    ]);
    expect(findNutritionGaps({ kcal: 2201, proteinG: 162 }, changed)).toEqual([
      "kcal_high",
    ]);
    expect(findNutritionGaps({ kcal: 2000, proteinG: 161 }, changed)).toEqual([
      "protein_low",
    ]);
  });

  it("기본 기준에서 충족이던 1,620 kcal · 150 g이 바뀐 기준에서는 둘 다 부족이다", () => {
    expect(findNutritionGaps({ kcal: 1620, proteinG: 150 }, STANDARD)).toEqual(
      [],
    );
    expect(findNutritionGaps({ kcal: 1620, proteinG: 150 }, changed)).toEqual([
      "kcal_low",
      "protein_low",
    ]);
  });
});

describe("B-08 3번: 판정 결과에 하루 합계가 함께 나온다", () => {
  it("레시피 세 끼의 칼로리와 단백질을 더한다 (소고기 안심 + 셰이크 2스쿱 + 바나나 + 돼지 목살 구이 = 1,685 kcal / 161 g)", () => {
    const verdict = judgeDay(
      [
        meal("lunch", "소고기 안심 + 밥"),
        meal("snack", "셰이크 2스쿱 + 바나나"),
        meal("dinner", "돼지 목살 구이 + 밥"),
      ],
      STANDARD,
    );

    expect(verdict).toEqual({
      status: "met",
      reasons: [],
      kcal: 1685,
      proteinG: 161,
    });
  });

  it("기준을 벗어난 날에도 합계와 사유가 함께 나온다 (셰이크 1스쿱 + 바나나면 1,565 kcal로 칼로리와 단백질이 모두 부족)", () => {
    const verdict = judgeDay(
      [
        meal("lunch", "소고기 안심 + 밥"),
        meal("snack", "셰이크 1스쿱 + 바나나"),
        meal("dinner", "돼지 목살 구이 + 밥"),
      ],
      STANDARD,
    );

    expect(verdict).toEqual({
      status: "missed",
      reasons: ["kcal_low", "protein_low"],
      kcal: 1565,
      proteinG: 136,
    });
  });

  it("외식·스킵·치팅 칸은 합계에서 0으로 센다", () => {
    const lunch = seedRecipe("lunch", "소고기 안심 + 밥");
    const snack = seedRecipe("snack", "셰이크 2스쿱 + 바나나");

    for (const kind of ["eat_out", "skip", "cheat"] as const) {
      const verdict = judgeDay(
        [
          meal("lunch", lunch.name),
          meal("snack", snack.name),
          { kind, recipe: null },
        ],
        STANDARD,
      );
      expect(verdict.kcal).toBe(lunch.kcal + snack.kcal);
      expect(verdict.proteinG).toBe(lunch.proteinG + snack.proteinG);
    }
  });
});

describe("B-08 4번: 치팅·외식·스킵이 하나라도 있는 날은 판정 제외다 (Q4)", () => {
  const lunch = meal("lunch", "소고기 등심 + 밥");
  const snack = meal("snack", "셰이크 2스쿱 + 바나나");
  const dinner = meal("dinner", "닭가슴살 스테이크 + 밥");

  it("세 끼가 모두 레시피면 판정 대상이다", () => {
    expect(judgeDay([lunch, snack, dinner], STANDARD).status).toBe("met");
  });

  it("점심, 간식, 저녁 어느 칸이든 치팅·외식·스킵이면 판정 제외이고 사유는 없다", () => {
    for (const kind of ["eat_out", "skip", "cheat"] as const) {
      const empty: JudgedMeal = { kind, recipe: null };
      for (const meals of [
        [empty, snack, dinner],
        [lunch, empty, dinner],
        [lunch, snack, empty],
      ]) {
        const verdict = judgeDay(meals, STANDARD);
        expect(verdict.status).toBe("excluded");
        expect(verdict.reasons).toEqual([]);
      }
    }
  });

  it("세 끼가 모두 비어 있으면 합계 0으로 판정 제외다", () => {
    const empty: JudgedMeal = { kind: "eat_out", recipe: null };
    expect(judgeDay([empty, empty, empty], STANDARD)).toEqual({
      status: "excluded",
      reasons: [],
      kcal: 0,
      proteinG: 0,
    });
  });
});

describe("B-08 8번: 끼니별 목표 범위는 판정에 쓰이지 않는다 (S1)", () => {
  it("끼니 하나하나가 SPEC 2장의 범위를 벗어나도 하루 합계가 맞으면 기준 충족이다", () => {
    // SPEC 2장: 점심 620~780 kcal · 45~65 g, 간식 190~340 kcal · 25~50 g, 저녁 625~755 kcal · 48~65 g.
    // 세 끼 모두 그 범위 밖이지만 합계는 1,700 kcal / 160 g이다.
    const verdict = judgeDay(
      [
        { kind: "recipe", recipe: { kcal: 1000, proteinG: 90 } },
        { kind: "recipe", recipe: { kcal: 100, proteinG: 10 } },
        { kind: "recipe", recipe: { kcal: 600, proteinG: 60 } },
      ],
      STANDARD,
    );

    expect(verdict).toEqual({
      status: "met",
      reasons: [],
      kcal: 1700,
      proteinG: 160,
    });
  });
});

describe("distanceFromStandard (가장 가까운 조합을 고르는 기준, Q4)", () => {
  it("기준 충족이면 0이고, 사유가 있으면 0보다 크다", () => {
    for (const totals of [
      { kcal: 1620, proteinG: 148.5 },
      { kcal: 1980, proteinG: 200 },
      { kcal: 1619, proteinG: 165 },
      { kcal: 1981, proteinG: 165 },
      { kcal: 1800, proteinG: 148.4 },
    ]) {
      const met = findNutritionGaps(totals, STANDARD).length === 0;
      expect(distanceFromStandard(totals, STANDARD) === 0).toBe(met);
    }
  });

  it("더 많이 벗어날수록 크다", () => {
    const near = distanceFromStandard({ kcal: 1800, proteinG: 145 }, STANDARD);
    const far = distanceFromStandard({ kcal: 1800, proteinG: 130 }, STANDARD);
    const both = distanceFromStandard({ kcal: 1500, proteinG: 130 }, STANDARD);
    expect(far).toBeGreaterThan(near);
    expect(both).toBeGreaterThan(far);
  });
});
