import { describe, expect, it } from "vitest";
import { MAIN_PROTEINS } from "./recipe.ts";
import { generateRepeatedly } from "./testing/generation-fixtures.ts";
import { countWeekProteins, readWeek } from "./testing/read-week.ts";
import { deactivate, SEED_POOL } from "./testing/seed-pool.ts";

// B-09 규칙 4: 한 주 단백질 종류 고르게 (Q3: 분류별 4회 이하, 풀에 있는 분류는 1회 이상).

const counts = generateRepeatedly().map(({ plan }) =>
  countWeekProteins(readWeek(plan, SEED_POOL)),
);

describe("B-09 1번 [규칙 4]: 분류별 4회 이하", () => {
  it("생성 반복 검사: 한 주 점심·저녁 13칸에서 소·돼지·닭·해산물·두부 각각 4회 이하다", () => {
    for (const count of counts) {
      const total = MAIN_PROTEINS.reduce(
        (sum, protein) => sum + count[protein],
        0,
      );
      expect(total).toBe(13);
      for (const protein of MAIN_PROTEINS) {
        expect(count[protein], protein).toBeLessThanOrEqual(4);
      }
    }
  });
});

describe("B-09 2번 [규칙 4]: 풀에 있는 분류는 1회 이상", () => {
  it("생성 반복 검사: 5개 분류가 모두 매주 1회 이상 나온다 (닭과 두부도)", () => {
    for (const count of counts) {
      for (const protein of MAIN_PROTEINS) {
        expect(count[protein], protein).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('생성 반복 검사: 닭은 "닭가슴살 스테이크 + 밥", 두부는 "두부 김치찌개 + 밥"이 매주 들어 있다', () => {
    for (const { plan } of generateRepeatedly()) {
      const names = readWeek(plan, SEED_POOL).flatMap((day) => [
        day.lunch.recipe?.name,
        day.dinner.recipe?.name,
      ]);
      expect(names).toContain("닭가슴살 스테이크 + 밥");
      expect(names).toContain("두부 김치찌개 + 밥");
    }
  });
});

describe("B-09 3번: 풀에 없는 분류에는 1회 이상 조건을 적용하지 않는다", () => {
  it('생성 반복 검사: "닭가슴살 스테이크 + 밥"을 비활성으로 두면 오류 없이 생성되고 닭은 0회다', () => {
    const pool = deactivate(SEED_POOL, "닭가슴살 스테이크 + 밥");

    for (const { plan } of generateRepeatedly({ recipes: pool })) {
      const count = countWeekProteins(readWeek(plan, pool));
      expect(count.chicken).toBe(0);
      // 남은 네 분류에는 1번과 2번 조건이 그대로 적용된다.
      for (const protein of ["beef", "pork", "seafood", "tofu"] as const) {
        expect(count[protein], protein).toBeGreaterThanOrEqual(1);
        expect(count[protein], protein).toBeLessThanOrEqual(4);
      }
    }
  });
});

describe("B-09 4번: 외식으로 칸이 줄어도 규칙 4를 지킨다", () => {
  it("생성 반복 검사: 수요일 점심·저녁을 외식으로 고정하면 남은 11칸에서도 분류별 4회 이하, 1회 이상이다", () => {
    const weeks = generateRepeatedly({
      fixedMeals: [
        { date: "2026-12-02", slot: "lunch", kind: "eat_out" },
        { date: "2026-12-02", slot: "dinner", kind: "eat_out" },
      ],
    });

    for (const { plan } of weeks) {
      const count = countWeekProteins(readWeek(plan, SEED_POOL));
      const total = MAIN_PROTEINS.reduce(
        (sum, protein) => sum + count[protein],
        0,
      );
      expect(total).toBe(11);
      for (const protein of MAIN_PROTEINS) {
        expect(count[protein], protein).toBeGreaterThanOrEqual(1);
        expect(count[protein], protein).toBeLessThanOrEqual(4);
      }
    }
  });
});
