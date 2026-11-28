/**
 * 식단 생성 테스트의 공통 입력과 "생성 반복 검사".
 * 기준 숫자(1,800 kcal / 165 g)는 docs/tickets.md "공통 용어와 기본값"의 기본값이다.
 */
import {
  type GenerateWeekPlanInput,
  type GenerateWeekPlanResult,
  generateWeekPlan,
} from "../generate-week-plan.ts";
import type { WeekBoundary } from "../plan.ts";
import type { Settings } from "../settings.ts";
import { SEED_POOL } from "./seed-pool.ts";

export const DEFAULT_SETTINGS: Settings = {
  dailyKcal: 1800,
  dailyProteinG: 165,
  cheatWeekday: "sun",
  cheatSlot: "lunch",
};

/** 2026-11-30(월) ~ 2026-12-06(일). */
export const WEEK_START = "2026-11-30";

export const NO_BOUNDARY: WeekBoundary = {
  previousSundayMenuNames: [],
  nextMondayMenuNames: [],
};

/** 시드 풀, 기본 설정, 고정된 끼니 없음, 앞뒤 주 없음. */
export const DEFAULT_INPUT: Omit<GenerateWeekPlanInput, "seed"> = {
  weekStart: WEEK_START,
  recipes: SEED_POOL,
  settings: DEFAULT_SETTINGS,
  fixedMeals: [],
  boundary: NO_BOUNDARY,
};

/** 생성 반복 검사에 쓰는 난수 시드 1~100. */
export const SEEDS: readonly number[] = Array.from(
  { length: 100 },
  (_, index) => index + 1,
);

export type GeneratedWeek = Extract<GenerateWeekPlanResult, { ok: true }>;

/** 식단이 만들어졌다고 보고 결과를 꺼낸다. 거절됐으면 테스트가 실패한다. */
export function expectGenerated(result: GenerateWeekPlanResult): GeneratedWeek {
  if (!result.ok) {
    throw new Error(`식단이 만들어져야 하는데 거절됐다: ${result.reason}`);
  }
  return result;
}

/** 적은 난수 시드마다 식단을 하나씩 만든다. 바꿀 입력만 넘긴다. 하나라도 거절되면 테스트가 실패한다. */
export function generateForSeeds(
  seeds: readonly number[],
  overrides: Partial<Omit<GenerateWeekPlanInput, "seed">> = {},
): GeneratedWeek[] {
  return seeds.map((seed) =>
    expectGenerated(generateWeekPlan({ ...DEFAULT_INPUT, ...overrides, seed })),
  );
}

/** 생성 반복 검사: 같은 입력에 난수 시드 1~100을 각각 넣어 식단 100개를 만든다. */
export function generateRepeatedly(
  overrides: Partial<Omit<GenerateWeekPlanInput, "seed">> = {},
): GeneratedWeek[] {
  return generateForSeeds(SEEDS, overrides);
}
