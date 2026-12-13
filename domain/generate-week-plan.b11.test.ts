import { describe, expect, it } from "vitest";
import { weekDates } from "./date.ts";
import { generateWeekPlan } from "./generate-week-plan.ts";
import { DAY_SLOTS, type FixedMeal } from "./plan.ts";
import { MAIN_PROTEINS } from "./recipe.ts";
import {
  DEFAULT_INPUT,
  expectGenerated,
  generateRepeatedly,
  WEEK_START,
} from "./testing/generation-fixtures.ts";
import {
  countWeekProteins,
  dayOf,
  findRepeatedMenus,
  findSameProteinDays,
  findWrongSlotMeals,
  readWeek,
} from "./testing/read-week.ts";
import { deactivate, SEED_POOL } from "./testing/seed-pool.ts";

// B-11 규칙 7: 외식/스킵 고정 끼니. 5번(표시해도 다른 칸은 그대로)은 domain/mark-meal-out.test.ts에 있다.

const LIGHT_DINNERS = ["닭가슴살 스테이크 + 밥", "대구 구이 + 밥"];

// 수요일 저녁 외식, 금요일 점심 스킵.
const fixedMeals: FixedMeal[] = [
  { date: "2026-12-02", slot: "dinner", kind: "eat_out" },
  { date: "2026-12-04", slot: "lunch", kind: "skip" },
];
const results = generateRepeatedly({ fixedMeals });

describe("B-11 1번 [규칙 7]: 외식/스킵 칸은 비워 둔다", () => {
  it("생성 반복 검사: 수요일 저녁은 eat_out, 금요일 점심은 skip이고 레시피가 없다", () => {
    for (const { plan } of results) {
      const week = readWeek(plan, SEED_POOL);
      expect(dayOf(week, "wed").dinner).toEqual({
        kind: "eat_out",
        recipe: null,
      });
      expect(dayOf(week, "fri").lunch).toEqual({ kind: "skip", recipe: null });
      expect(plan.items).toContainEqual({
        date: "2026-12-02",
        slot: "dinner",
        kind: "eat_out",
        recipeId: null,
      });
      expect(plan.items).toContainEqual({
        date: "2026-12-04",
        slot: "lunch",
        kind: "skip",
        recipeId: null,
      });
    }
  });
});

describe("B-11 2번: 나머지 칸은 B-06~B-10의 규칙을 지킨다", () => {
  it("생성 반복 검사: 두 칸과 치팅을 뺀 18칸은 레시피로 채워진다", () => {
    for (const { plan } of results) {
      expect(plan.items.filter((item) => item.kind === "recipe")).toHaveLength(
        18,
      );
      expect(plan.items.filter((item) => item.kind === "cheat")).toHaveLength(
        1,
      );
    }
  });

  it("생성 반복 검사: 규칙 1·2·3과 치팅 고정", () => {
    for (const { plan } of results) {
      const week = readWeek(plan, SEED_POOL);
      expect(findWrongSlotMeals(week)).toEqual([]);
      expect(findRepeatedMenus(week)).toEqual([]);
      expect(findSameProteinDays(week)).toEqual([]);
      expect(dayOf(week, "sun").lunch).toEqual({ kind: "cheat", recipe: null });
    }
  });

  it("생성 반복 검사: 규칙 5. 수·금·일은 판정 제외이고 나머지 4일은 기준 충족이다", () => {
    for (const result of results) {
      expect(result.days.map((day) => day.verdict.status)).toEqual([
        "met",
        "met",
        "excluded",
        "met",
        "excluded",
        "met",
        "excluded",
      ]);
      expect(result.missedDays).toEqual([]);
    }
  });

  it("생성 반복 검사: 규칙 4. 남은 점심·저녁 11칸에서 분류별 4회 이하, 1회 이상이다", () => {
    for (const { plan } of results) {
      const count = countWeekProteins(readWeek(plan, SEED_POOL));
      expect(
        MAIN_PROTEINS.reduce((sum, protein) => sum + count[protein], 0),
      ).toBe(11);
      for (const protein of MAIN_PROTEINS) {
        expect(count[protein], protein).toBeGreaterThanOrEqual(1);
        expect(count[protein], protein).toBeLessThanOrEqual(4);
      }
    }
  });

  it("생성 반복 검사: 규칙 6. 일요일 저녁은 가벼운 메뉴다", () => {
    for (const { plan } of results) {
      const sunday = dayOf(readWeek(plan, SEED_POOL), "sun");
      expect(LIGHT_DINNERS).toContain(sunday.dinner.recipe?.name);
    }
  });

  it("생성 반복 검사: 외식 칸 양옆의 날끼리는 규칙 2를 검사하지 않는다 (화요일 저녁과 목요일 저녁이 같아도 된다)", () => {
    // B3-82: 규칙 10·9가 규칙 5보다 앞서, 시드 풀(메뉴 12개, 레시피 칸 11개)에서는 같은 메뉴가 두 번 나오지 않는다.
    // 반복이 꼭 생기도록 메뉴를 5개만 남긴 풀(칸 11개 > 5개 × 2번)로 같은 고정 끼니를 넣어 본다.
    const pool = deactivate(
      SEED_POOL,
      "오징어볶음 + 밥",
      "새우 볶음 + 밥",
      "연어 구이 + 밥",
      "새우 + 두부 + 밥",
      "소고기 등심 + 밥",
      "차돌박이 숙주볶음 + 밥",
      "돼지 목살 구이 + 밥",
    );
    const sameAround = generateRepeatedly({ recipes: pool, fixedMeals }).filter(
      ({ plan }) => {
        const week = readWeek(plan, pool);
        expect(findRepeatedMenus(week)).toEqual([]);
        return (
          dayOf(week, "tue").dinner.recipe?.id ===
          dayOf(week, "thu").dinner.recipe?.id
        );
      },
    );
    expect(sameAround.length).toBeGreaterThan(0);
  });
});

describe("B-11 3번: 치팅을 뺀 20칸을 모두 외식/스킵으로 입력해도 오류가 없다", () => {
  it("20칸이 비어 있고 치팅 1칸만 있는 식단이 나온다", () => {
    const everything: FixedMeal[] = weekDates(WEEK_START)
      .flatMap((date) => DAY_SLOTS.map((slot) => ({ date, slot })))
      .filter((meal) => !(meal.date === "2026-12-06" && meal.slot === "lunch"))
      .map((meal, index) => ({
        ...meal,
        kind: index % 2 === 0 ? "eat_out" : "skip",
      }));
    expect(everything).toHaveLength(20);

    const result = expectGenerated(
      generateWeekPlan({ ...DEFAULT_INPUT, fixedMeals: everything, seed: 1 }),
    );

    expect(result.plan.items).toHaveLength(21);
    expect(result.plan.items.filter((item) => item.kind === "recipe")).toEqual(
      [],
    );
    expect(result.plan.items.filter((item) => item.kind === "cheat")).toEqual([
      { date: "2026-12-06", slot: "lunch", kind: "cheat", recipeId: null },
    ]);
    expect(
      result.plan.items.filter((item) => item.kind === "eat_out"),
    ).toHaveLength(10);
    expect(
      result.plan.items.filter((item) => item.kind === "skip"),
    ).toHaveLength(10);
    expect(result.days.every((day) => day.verdict.status === "excluded")).toBe(
      true,
    );
    expect(result.missedDays).toEqual([]);
  });
});

describe("B-11 4번: 치팅 칸을 외식으로 입력해도 치팅으로 남는다", () => {
  it("일요일 점심을 외식으로 넘겨도 그 칸은 cheat다", () => {
    const result = expectGenerated(
      generateWeekPlan({
        ...DEFAULT_INPUT,
        fixedMeals: [{ date: "2026-12-06", slot: "lunch", kind: "eat_out" }],
        seed: 1,
      }),
    );

    const sunday = dayOf(readWeek(result.plan, SEED_POOL), "sun");
    expect(sunday.lunch).toEqual({ kind: "cheat", recipe: null });
    expect(result.plan.items.filter((item) => item.kind === "eat_out")).toEqual(
      [],
    );
  });
});

describe("B-11: 입력이 잘못된 경우", () => {
  it("그 주 밖의 날짜를 외식으로 넘기면 오류를 던진다 (넘긴 쪽의 실수)", () => {
    expect(() =>
      generateWeekPlan({
        ...DEFAULT_INPUT,
        fixedMeals: [{ date: "2026-12-07", slot: "lunch", kind: "eat_out" }],
        seed: 1,
      }),
    ).toThrow();
  });
});
