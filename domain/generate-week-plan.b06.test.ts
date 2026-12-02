import { describe, expect, it } from "vitest";
import { generateWeekPlan } from "./generate-week-plan.ts";
import {
  DEFAULT_INPUT,
  DEFAULT_SETTINGS,
  expectGenerated,
  generateRepeatedly,
  SEEDS,
} from "./testing/generation-fixtures.ts";
import { dayOf, findWrongSlotMeals, readWeek } from "./testing/read-week.ts";
import { deactivate, SEED_POOL } from "./testing/seed-pool.ts";

// B-06 식단 생성 함수 골격: 규칙 1, 규칙 6(치팅 고정).
// 7번(DB·네트워크 없이 돈다)은 domain/purity.test.ts, 8번(v1 docs/api.md, 지금 docs/archive/api.md)은 문서 검사였고 v1 문서를 archive로 옮기며 뺐다 (v2 회고 클린업).

describe("B-06 1번: 한 주 21칸", () => {
  it("week_start 2026-11-30으로 생성하면 2026-11-30 ~ 2026-12-06 7일 × 점심·간식·저녁 21칸이 나온다", () => {
    const { plan } = expectGenerated(
      generateWeekPlan({ ...DEFAULT_INPUT, seed: 1 }),
    );

    expect(plan.weekStart).toBe("2026-11-30");
    expect(plan.items.map((item) => `${item.date} ${item.slot}`)).toEqual(
      [
        "2026-11-30",
        "2026-12-01",
        "2026-12-02",
        "2026-12-03",
        "2026-12-04",
        "2026-12-05",
        "2026-12-06",
      ].flatMap((date) => [`${date} lunch`, `${date} snack`, `${date} dinner`]),
    );
  });

  it("레시피 칸에는 recipeId가 있고, 그렇지 않은 칸은 null이다", () => {
    for (const { plan } of generateRepeatedly()) {
      for (const item of plan.items) {
        if (item.kind === "recipe")
          expect(item.recipeId).toEqual(expect.any(Number));
        else expect(item.recipeId).toBeNull();
      }
    }
  });

  it("week_start가 월요일이 아니면 오류를 던진다 (넘긴 쪽의 실수)", () => {
    expect(() =>
      generateWeekPlan({ ...DEFAULT_INPUT, weekStart: "2026-12-01", seed: 1 }),
    ).toThrow();
  });
});

describe("B-06 2번 [규칙 1]: 끼니별 풀에서 뽑는다", () => {
  it("생성 반복 검사: 모든 점심 칸은 slot=lunch, 저녁 칸은 dinner, 간식 칸은 snack 레시피다", () => {
    for (const { plan } of generateRepeatedly()) {
      expect(findWrongSlotMeals(readWeek(plan, SEED_POOL))).toEqual([]);
    }
  });
});

describe("B-06 3번: 비활성 레시피는 뽑지 않는다", () => {
  it('생성 반복 검사: "제육볶음 + 밥"을 비활성으로 두면 100개 식단 어디에도 없다', () => {
    const pool = deactivate(SEED_POOL, "제육볶음 + 밥");
    const pork = pool.find((recipe) => recipe.name === "제육볶음 + 밥");

    for (const { plan } of generateRepeatedly({ recipes: pool })) {
      expect(plan.items.map((item) => item.recipeId)).not.toContain(pork?.id);
    }
  });

  it("비활성으로 두지 않으면 100개 가운데 제육볶음이 나오는 식단이 있다 (위 검사가 빈 검사가 아니라는 확인)", () => {
    const pork = SEED_POOL.find((recipe) => recipe.name === "제육볶음 + 밥");
    const used = generateRepeatedly().filter(({ plan }) =>
      plan.items.some((item) => item.recipeId === pork?.id),
    );
    expect(used.length).toBeGreaterThan(0);
  });
});

describe("B-06 4번 [규칙 6-치팅]: 치팅 고정", () => {
  it("생성 반복 검사: 기본 설정이면 일요일 점심은 100개 모두 kind=cheat이고 레시피가 없다", () => {
    for (const { plan } of generateRepeatedly()) {
      const sunday = dayOf(readWeek(plan, SEED_POOL), "sun");
      expect(sunday.date).toBe("2026-12-06");
      expect(sunday.lunch).toEqual({ kind: "cheat", recipe: null });
    }
  });

  it("생성 반복 검사: 치팅은 한 주에 한 칸뿐이다", () => {
    for (const { plan } of generateRepeatedly()) {
      expect(plan.items.filter((item) => item.kind === "cheat")).toHaveLength(
        1,
      );
    }
  });
});

describe("B-06 5번: 치팅 요일·끼니를 설정에서 바꾼다", () => {
  it("치팅 = 토요일 저녁이면 토요일 저녁이 cheat이고 일요일 점심은 lunch 풀의 레시피다", () => {
    const weeks = generateRepeatedly({
      settings: {
        ...DEFAULT_SETTINGS,
        cheatWeekday: "sat",
        cheatSlot: "dinner",
      },
    });

    for (const { plan } of weeks) {
      const week = readWeek(plan, SEED_POOL);
      expect(dayOf(week, "sat").dinner).toEqual({
        kind: "cheat",
        recipe: null,
      });
      expect(dayOf(week, "sun").lunch.kind).toBe("recipe");
      expect(["lunch", "lunch_dinner"]).toContain(
        dayOf(week, "sun").lunch.recipe?.meal,
      );
      expect(plan.items.filter((item) => item.kind === "cheat")).toHaveLength(
        1,
      );
    }
  });
});

describe("B-06 6번: 난수 시드", () => {
  it("같은 입력과 같은 난수 시드로 두 번 생성하면 두 결과가 같다", () => {
    for (const seed of SEEDS) {
      expect(generateWeekPlan({ ...DEFAULT_INPUT, seed })).toEqual(
        generateWeekPlan({ ...DEFAULT_INPUT, seed }),
      );
    }
  });

  it("난수 시드 1~100으로 서로 다른 식단이 2개 이상 나온다", () => {
    const distinct = new Set(
      generateRepeatedly().map(({ plan }) => JSON.stringify(plan.items)),
    );
    expect(distinct.size).toBeGreaterThanOrEqual(2);
  });

  it("입력으로 받은 풀과 설정을 바꾸지 않는다 (순수 함수)", () => {
    const before = JSON.stringify(DEFAULT_INPUT);
    generateWeekPlan({ ...DEFAULT_INPUT, seed: 3 });
    expect(JSON.stringify(DEFAULT_INPUT)).toBe(before);
  });
});
