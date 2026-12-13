import { describe, expect, it } from "vitest";
import { buildDayOptions } from "./day-options.ts";
import { findNutritionGaps } from "./day-verdict.ts";
import { judgeWeekPlan } from "./judge-week-plan.ts";
import { menuWeightsOf } from "./meal-rating.ts";
import type { FixedMeal, PlanItem, WeekPlan } from "./plan.ts";
import { countBalanceViolations } from "./protein-balance.ts";
import {
  LIGHT_DINNER_NAMES,
  MAIN_PROTEINS,
  type PoolRecipe,
  type Slot,
  servesSlot,
} from "./recipe.ts";
import { chooseRefill } from "./refill-meal.ts";
import { findSwapCandidates } from "./swap-candidates.ts";
import {
  DEFAULT_SETTINGS,
  type GeneratedWeek,
  generateRepeatedly,
  NO_BOUNDARY,
  WEEK_START,
} from "./testing/generation-fixtures.ts";
import {
  countRepeatExcess,
  countWeekProteins,
  dayOf,
  findRepeatedMenus,
  findSameProteinDays,
  findWrongSlotMeals,
  readWeek,
} from "./testing/read-week.ts";
import { LEGACY_SEED_POOL, SEED_POOL } from "./testing/seed-pool.ts";
import { layoutWeek } from "./week-layout.ts";

// B3-24 생성·교체·경고에 끼니 여러 개 반영 (v3 C-3). SEED_POOL은 옮긴 시드(점심만 3·저녁만 3·둘 다 9·간식 4),
// LEGACY_SEED_POOL은 옮기기 전 시드(SPEC 4장 그대로 점심 8·저녁 7·간식 4)다. 기준 1,800 kcal·165 g.

/**
 * 하루(점심·저녁·간식) 조합 수를 생성 코드와 따로 센다 (v3-plan 7.2 가-2, B3-22 "기준 조합 수"와 같은 정의).
 * 같은 레시피를 하루 두 끼에 놓는 짝은 처음부터 세지 않는다.
 */
function countDayCombos(pool: readonly PoolRecipe[]) {
  const active = pool.filter((recipe) => recipe.isActive);
  const lunches = active.filter((recipe) => servesSlot(recipe.meal, "lunch"));
  const dinners = active.filter((recipe) => servesSlot(recipe.meal, "dinner"));
  const snacks = active.filter((recipe) => recipe.meal === "snack");
  const counts = {
    rule3And5: 0,
    rule3: 0,
    rule3And5Pairs: 0,
    rule5: 0,
    all: 0,
  };
  for (const lunch of lunches) {
    for (const dinner of dinners) {
      if (lunch.id === dinner.id) continue;
      const rule3 = lunch.mainProtein !== dinner.mainProtein;
      let pairMeets = false;
      for (const snack of snacks) {
        const meets =
          findNutritionGaps(
            {
              kcal: lunch.kcal + dinner.kcal + snack.kcal,
              proteinG: lunch.proteinG + dinner.proteinG + snack.proteinG,
            },
            DEFAULT_SETTINGS,
          ).length === 0;
        counts.all += 1;
        if (meets) counts.rule5 += 1;
        if (rule3) {
          counts.rule3 += 1;
          if (meets) {
            counts.rule3And5 += 1;
            pairMeets = true;
          }
        }
      }
      if (pairMeets) counts.rule3And5Pairs += 1;
    }
  }
  return counts;
}

/** 생성 코드(day-options)가 보통 날(치팅·외식 없음)에 기준을 맞춘다고 보는 (점심, 저녁) 짝의 수. */
function countMetPairsByGenerator(pool: readonly PoolRecipe[]): number {
  const monday = layoutWeek(WEEK_START, DEFAULT_SETTINGS, [])[0];
  return buildDayOptions(monday, pool, DEFAULT_SETTINGS).filter(
    (option) => option.cost.missedDays === 0,
  ).length;
}

describe("B3-24 1번: 기준 조합 수 (시드 19개, 1,800 kcal, 165 g)", () => {
  it("옮긴 풀: 규칙 3과 5를 통과하는 하루 조합 141/416, 점심·저녁 짝 71, 규칙 5만 보면 177/540", () => {
    const counts = countDayCombos(SEED_POOL);
    expect(counts.rule3And5).toBe(141);
    expect(counts.rule3).toBe(416);
    expect(counts.rule3And5Pairs).toBe(71);
    expect(counts.rule5).toBe(177);
    expect(counts.all).toBe(540);
  });

  it("옮기기 전 풀: 63/168, 짝 31 (규칙 5만 보면 83/224)", () => {
    const counts = countDayCombos(LEGACY_SEED_POOL);
    expect(counts.rule3And5).toBe(63);
    expect(counts.rule3).toBe(168);
    expect(counts.rule3And5Pairs).toBe(31);
    expect(counts.rule5).toBe(83);
    expect(counts.all).toBe(224);
  });

  it("생성 코드가 기준을 맞춘다고 보는 짝의 수도 같다 (옮긴 풀 71, 옮기기 전 31)", () => {
    expect(countMetPairsByGenerator(SEED_POOL)).toBe(71);
    expect(countMetPairsByGenerator(LEGACY_SEED_POOL)).toBe(31);
  });
});

const MOVED = generateRepeatedly();
const LEGACY = generateRepeatedly({ recipes: LEGACY_SEED_POOL });

/** 외식·스킵이 있는 주 (규칙 7): 수요일 점심 외식, 금요일 저녁 스킵. */
const FIXED: readonly FixedMeal[] = [
  { date: "2026-12-02", slot: "lunch", kind: "eat_out" },
  { date: "2026-12-04", slot: "dinner", kind: "skip" },
];
const MOVED_WITH_FIXED = generateRepeatedly({ fixedMeals: FIXED });

function itemAt(plan: WeekPlan, date: string, slot: Slot): PlanItem {
  const item = plan.items.find(
    (candidate) => candidate.date === date && candidate.slot === slot,
  );
  if (item === undefined) throw new Error(`없는 칸: ${date} ${slot}`);
  return item;
}

function recipeIdAt(plan: WeekPlan, date: string, slot: Slot): number | null {
  const item = itemAt(plan, date, slot);
  return item.kind === "recipe" ? item.recipeId : null;
}

/** 점심 칸이면 저녁, 저녁 칸이면 점심. */
function otherMeal(slot: "lunch" | "dinner"): "lunch" | "dinner" {
  return slot === "lunch" ? "dinner" : "lunch";
}

const WEEK_DATES = [...new Set(MOVED[0].plan.items.map((item) => item.date))];

describe("둘 다 레시피는 같은 날 두 끼에 오지 않는다", () => {
  it("생성 반복 검사(난수 시드 1~100): 같은 날 점심과 저녁이 같은 레시피인 날이 없다", () => {
    for (const result of [...MOVED, ...MOVED_WITH_FIXED]) {
      for (const date of WEEK_DATES) {
        const lunch = recipeIdAt(result.plan, date, "lunch");
        const dinner = recipeIdAt(result.plan, date, "dinner");
        if (lunch === null || dinner === null) continue;
        expect(lunch, date).not.toBe(dinner);
      }
    }
  });

  it("교체 후보: 생성한 식단 100개의 모든 점심·저녁 칸에서, 같은 날 다른 끼니의 레시피는 후보가 아니다", () => {
    for (const { plan } of MOVED) {
      for (const date of WEEK_DATES) {
        for (const slot of ["lunch", "dinner"] as const) {
          const other = recipeIdAt(plan, date, otherMeal(slot));
          if (itemAt(plan, date, slot).kind !== "recipe" || other === null) {
            continue;
          }
          const found = findSwapCandidates({
            plan,
            target: { date, slot },
            recipes: SEED_POOL,
            standard: DEFAULT_SETTINGS,
            boundary: NO_BOUNDARY,
          });
          if (!found.ok) throw new Error("치팅 칸이 아닌데 거절됐다");
          expect(
            found.candidates.map((candidate) => candidate.recipeId),
          ).not.toContain(other);
        }
      }
    }
  });

  it("외식·스킵 해제 채우기: 그 칸을 외식으로 바꿔 다시 채워도 같은 날 다른 끼니의 레시피가 들어가지 않는다", () => {
    for (const { plan } of MOVED.slice(0, 30)) {
      for (const date of WEEK_DATES) {
        for (const slot of ["lunch", "dinner"] as const) {
          const other = recipeIdAt(plan, date, otherMeal(slot));
          if (itemAt(plan, date, slot).kind !== "recipe" || other === null) {
            continue;
          }
          const markedOut: WeekPlan = {
            ...plan,
            items: plan.items.map((item) =>
              item.date === date && item.slot === slot
                ? { date, slot, kind: "eat_out", recipeId: null }
                : item,
            ),
          };
          const refill = chooseRefill({
            plan: markedOut,
            target: { date, slot },
            recipes: SEED_POOL,
            standard: DEFAULT_SETTINGS,
            boundary: NO_BOUNDARY,
          });
          if (!refill.ok) throw new Error("치팅 칸이 아닌데 거절됐다");
          expect(refill.candidate?.recipeId).not.toBe(other);
          expect(refill.candidate).not.toBeNull();
        }
      }
    }
  });
});

describe("B3-24 3번: 옮긴 풀로도 규칙 1·2·3·7과 치팅 고정을 100개 모두 지킨다", () => {
  it("규칙 1: 점심 칸에는 점심만·둘 다, 저녁 칸에는 저녁만·둘 다, 간식 칸에는 간식", () => {
    for (const { plan } of [...MOVED, ...MOVED_WITH_FIXED]) {
      expect(findWrongSlotMeals(readWeek(plan, SEED_POOL))).toEqual([]);
    }
  });

  it("규칙 2(메뉴 이름 기준, 점심·저녁을 가리지 않음)와 규칙 3", () => {
    for (const { plan } of [...MOVED, ...MOVED_WITH_FIXED]) {
      const week = readWeek(plan, SEED_POOL);
      expect(findRepeatedMenus(week)).toEqual([]);
      expect(findSameProteinDays(week)).toEqual([]);
    }
  });

  it("규칙 7과 치팅 고정: 외식·스킵 칸은 그대로 비고, 일요일 점심은 치팅이다", () => {
    for (const { plan } of MOVED_WITH_FIXED) {
      expect(itemAt(plan, "2026-12-02", "lunch").kind).toBe("eat_out");
      expect(itemAt(plan, "2026-12-04", "dinner").kind).toBe("skip");
      expect(itemAt(plan, "2026-12-06", "lunch").kind).toBe("cheat");
    }
    for (const { plan } of MOVED) {
      expect(dayOf(readWeek(plan, SEED_POOL), "sun").lunch.kind).toBe("cheat");
    }
  });

  it("둘 다인 레시피가 실제로 점심과 저녁 양쪽에 쓰인다 (옮긴 것이 생성에 반영됐다)", () => {
    const usedAt = (name: string, slot: Slot) =>
      MOVED.some(({ plan }) =>
        readWeek(plan, SEED_POOL).some(
          (day) => day[slot].recipe?.name === name,
        ),
      );
    // 옮기기 전에는 저녁에만 있던 메뉴, 점심에만 있던 메뉴
    expect(usedAt("연어 구이 + 밥", "lunch")).toBe(true);
    expect(usedAt("제육볶음 + 밥", "dinner")).toBe(true);
  });
});

/** 규칙 4·5·6·9를 지킨 개수 (100개 식단 전체). */
function softRulePasses(
  generated: readonly GeneratedWeek[],
  pool: readonly PoolRecipe[],
) {
  const weeks = generated.map((result) => readWeek(result.plan, pool));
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
    /** 가벼운 저녁 둘이 점심 칸에 나온 횟수 (100개 식단 합). 옮긴 뒤에만 생긴다. */
    lightDinnersAtLunch: weeks.reduce(
      (sum, week) =>
        sum +
        week.filter(
          (day) =>
            day.lunch.recipe !== null &&
            LIGHT_DINNER_NAMES.includes(day.lunch.recipe.name),
        ).length,
      0,
    ),
  };
}

describe("B3-24 4번: 규칙 4·5·6·9의 통과 개수, 옮기기 전과 뒤 (생성 반복 검사 100개)", () => {
  // 2026-12-02 be가 이 테스트로 잰 값을 B3-82(2026-12-13, 우선순위 10 > 9 > 5 > 4 > 6)에서 다시 쟀다.
  // 판정 대상 날은 한 주 6일(일요일은 점심 치팅이라 제외)이다.
  // - 규칙 4: 해산물 메뉴가 이름으로 5개라 규칙 10이 해산물 5회를 강제해, 두 풀 모두 0주다 (B3-82 전 100주).
  // - 규칙 6 (옮기기 전): 메뉴 12개를 모두 넣으면서 6일을 다 맞추는 식단은 일요일 저녁이 가벼운 메뉴가 될 수 없어 0주다
  //   (B3-82 전 100주). 규칙 5가 규칙 6보다 앞선다. 옮긴 뒤에는 가벼운 저녁이 점심에도 와서 100주다.
  it("옮기기 전: 규칙 5 600/600일, 규칙 4 0주, 규칙 6 0주, 규칙 9 100주", () => {
    expect(softRulePasses(LEGACY, LEGACY_SEED_POOL)).toEqual({
      rule5MetDays: 600,
      rule4BalancedWeeks: 0,
      rule6LightSundays: 0,
      rule9Weeks: 100,
      lightDinnersAtLunch: 0,
    });
  });

  it("옮긴 뒤: 줄어든 규칙이 없다. 규칙 6(일요일 저녁 가벼운 메뉴)은 0주에서 100주로 늘고, 가벼운 저녁 둘은 점심에도 58번 나온다", () => {
    expect(softRulePasses(MOVED, SEED_POOL)).toEqual({
      rule5MetDays: 600,
      rule4BalancedWeeks: 0,
      rule6LightSundays: 100,
      rule9Weeks: 100,
      lightDinnersAtLunch: 58,
    });
  });
});

describe("B3-24 5번: 점심 칸 교체 후보는 점심만·둘 다에서 나오고 규칙 2·3·5를 지킨다", () => {
  it("생성한 식단 100개의 모든 점심·저녁 칸: 후보는 그 칸에 쓸 수 있는 활성 레시피이고, 넣으면 규칙 2·3을 지키고 기준 충족인 날은 충족 그대로다", () => {
    for (const { plan } of MOVED) {
      for (const date of WEEK_DATES) {
        for (const slot of ["lunch", "dinner"] as const) {
          if (itemAt(plan, date, slot).kind !== "recipe") continue;
          const found = findSwapCandidates({
            plan,
            target: { date, slot },
            recipes: SEED_POOL,
            standard: DEFAULT_SETTINGS,
            boundary: NO_BOUNDARY,
          });
          if (!found.ok) throw new Error("치팅 칸이 아닌데 거절됐다");
          const wasMet =
            judgeWeekPlan(plan, SEED_POOL, DEFAULT_SETTINGS).find(
              (day) => day.date === date,
            )?.verdict.status === "met";
          for (const candidate of found.candidates) {
            const recipe = SEED_POOL.find(
              (item) => item.id === candidate.recipeId,
            );
            expect(recipe?.isActive).toBe(true);
            expect(servesSlot(recipe?.meal ?? "snack", slot)).toBe(true);
            const swapped: WeekPlan = {
              ...plan,
              items: plan.items.map((item) => {
                if (item.date === date && item.slot === slot) {
                  return {
                    ...item,
                    kind: "recipe",
                    recipeId: candidate.recipeId,
                  };
                }
                if (
                  candidate.snackChange !== null &&
                  item.date === date &&
                  item.slot === "snack"
                ) {
                  return {
                    ...item,
                    kind: "recipe",
                    recipeId: candidate.snackChange.toRecipeId,
                  };
                }
                return item;
              }),
            };
            const week = readWeek(swapped, SEED_POOL);
            expect(findRepeatedMenus(week)).toEqual([]);
            expect(findSameProteinDays(week)).toEqual([]);
            if (wasMet) {
              expect(
                judgeWeekPlan(swapped, SEED_POOL, DEFAULT_SETTINGS).find(
                  (day) => day.date === date,
                )?.verdict.status,
              ).toBe("met");
            }
          }
        }
      }
    }
  });

  it("점심 칸 후보에 저녁만 레시피는 없고, 둘 다인 레시피는 있다", () => {
    const { plan } = MOVED[0];
    const found = findSwapCandidates({
      plan,
      target: { date: WEEK_DATES[0], slot: "lunch" },
      recipes: SEED_POOL,
      standard: { dailyKcal: 1800, dailyProteinG: 0 },
      boundary: NO_BOUNDARY,
    });
    if (!found.ok) throw new Error("치팅 칸이 아닌데 거절됐다");
    const meals = found.candidates.map(
      (candidate) =>
        SEED_POOL.find((recipe) => recipe.id === candidate.recipeId)?.meal,
    );
    expect(meals).not.toContain("dinner");
    expect(meals).toContain("lunch_dinner");
  });
});

describe("B3-24 7번: 평가 무게는 메뉴 이름으로 묶인다", () => {
  it("같은 이름 3쌍(점심만·저녁만)은 한 메뉴다: 무게가 이름 하나에 붙는다", () => {
    for (const name of [
      "소고기 등심 + 밥",
      "차돌박이 숙주볶음 + 밥",
      "돼지 목살 구이 + 밥",
    ]) {
      const pair = SEED_POOL.filter((recipe) => recipe.name === name);
      expect(pair.map((recipe) => recipe.meal).sort()).toEqual([
        "dinner",
        "lunch",
      ]);
      expect([...menuWeightsOf([{ name, again: 0, meh: 2 }]).keys()]).toEqual([
        name,
      ]);
    }
  });
});
