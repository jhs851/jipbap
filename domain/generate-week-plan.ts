/**
 * 주간 식단 생성 (B-06 ~ B-11). DB도 화면도 모르는 순수 함수다.
 * 같은 입력과 같은 난수 시드면 항상 같은 식단이 나온다.
 *
 * 네 단계로 만든다.
 * 1. day-options.ts: 요일마다 놓을 수 있는 (점심, 저녁) 조합을 만든다 (규칙 1, 3, 7, 치팅, 조합마다 규칙 5 비용).
 * 2. week-graph.ts: 앞뒤 주 경계를 거르고, 규칙 1·2·3·7을 지키는 한 주가 있는지 본다. 없으면 거절한다.
 * 3. week-balance.ts: 규칙 10(레시피 고르게) > 규칙 9(메뉴 반복 2번까지) > 규칙 5(하루 기준)를 맞춘 길들의 묶음을 만든다 (B3-82).
 * 4. week-search.ts: 그 가운데 하나를 고른다 (규칙 4, 6, 평가).
 *
 * 규칙의 우선순위 (SPEC 3장 "우선순위", decisions 462행. 옛 순서 5 > 4 > 6 > 9 > 평가는 v2 Q53):
 * - 규칙 1·2·3·7과 치팅 고정은 반드시 지킨다. 지킬 수 없으면 식단을 만들지 않고 이유를 돌려준다.
 * - 그다음은 규칙 10 > 규칙 9 > 규칙 5 > 규칙 4 > 규칙 6(일요일 가벼운 저녁) 순서로 지킬 수 있는 만큼 지킨다.
 *   규칙 10·9를 양보해도 결과에 표시하지 않는다 (B-24).
 * - 규칙 5를 맞추지 못한 날(조합이 없거나 규칙 10·9를 지키느라)은 가장 가까운 조합으로 채우고 missedDays에 사유와 함께 넣는다.
 * - 평가(v2 A3)는 그 모든 규칙 다음, 맨 끝이다 (v2 Q53). 규칙을 덜 지키게 만들지 않는다.
 *   다만 "별로"가 "또 먹을래"보다 많은 메뉴는 규칙 10의 대상에서 빠진다 (Q-V3-63 A).
 */

import { weekDates } from "./date.ts";
import {
  buildDayOptions,
  buildKeptDayOption,
  type DayOption,
} from "./day-options.ts";
import { type JudgedDay, judgeWeekPlan } from "./judge-week-plan.ts";
import { type MenuRatingCount, menuWeightsOf } from "./meal-rating.ts";
import {
  DAY_SLOTS,
  type FixedMeal,
  type PlanItem,
  type WeekBoundary,
  type WeekPlan,
} from "./plan.ts";
import { createRandom, pickOne, type Random } from "./random.ts";
import {
  type MainProtein,
  type PoolRecipe,
  type Slot,
  servesSlot,
} from "./recipe.ts";
import type { Settings } from "./settings.ts";
import {
  buildBalancedWeek,
  listBalanceTargets,
  orderTargets,
  type RecentMenuCount,
} from "./week-balance.ts";
import { buildWeekGraph } from "./week-graph.ts";
import { type DayLayout, layoutWeek } from "./week-layout.ts";
import { searchWeek } from "./week-search.ts";

export type GenerateWeekPlanInput = {
  /** 만들 주의 월요일 (YYYY-MM-DD). */
  weekStart: string;
  /** 레시피 풀. 비활성 레시피가 섞여 있어도 된다. 활성인 것만 고른다. */
  recipes: readonly PoolRecipe[];
  settings: Settings;
  /** 외식·스킵으로 비워 둘 칸 (규칙 7). */
  fixedMeals: readonly FixedMeal[];
  /** 앞 주 일요일과 뒤 주 월요일의 메뉴 이름 (규칙 2의 주 경계). */
  boundary: WeekBoundary;
  /** 난수 시드. 32비트 정수로 바꿔 쓴다. */
  seed: number;
  /**
   * 메뉴별 평가 이력 (v2 A3, B2-14). 우선순위 맨 끝으로 쓴다: 규칙 10·9·5·4·6을 같은 수준으로 지키는 한 주들 가운데
   * "별로"가 많은 메뉴는 덜, "또 먹을래"가 많은 메뉴는 더 자주 나오게 고른다 (v2 Q12·Q53, domain/meal-rating.ts의 menuWeightsOf).
   * 생략하거나 비어 있으면 평가를 보지 않고, 같은 입력·같은 시드면 평가 전과 결과가 같다.
   * "별로"가 "또 먹을래"보다 많은 메뉴는 규칙 10(고르게)의 대상에서 빠진다 (Q-V3-63 A, week-balance.ts listBalanceTargets).
   */
  menuRatings?: readonly MenuRatingCount[];
  /**
   * 그대로 둘 날의 칸 (v2 Q61 A, B2-19 13번). 이번 주 초안을 대화 예외 뒤 새로 짤 때 오늘보다 앞선 날(먹은 끼니·평가)을 고정한다.
   * 날마다 세 칸(점심·간식·저녁)을 모두 넘긴다. 넘긴 날은 칸이 그대로 나오고(비활성 레시피여도, 치팅 설정이 바뀌었어도),
   * 한 주 전체의 규칙(2의 이웃한 날, 4, 6, 9, 평가)에는 그 날의 메뉴가 함께 들어간다. 그대로 둔 날끼리의 규칙 2·3은 이미 먹은 사실이라 따지지 않는다.
   * 생략하거나 비어 있으면 지금과 같다 (같은 입력·같은 시드면 같은 결과).
   */
  keptItems?: readonly PlanItem[];
  /**
   * 만들 주 바로 앞 4주에 메뉴(이름)별로 점심·저녁 칸에 나온 횟수 (규칙 10, ★27, B3-83이 저장된 식단에서 센다).
   * 칸보다 고르게 쓸 대상이 많을 때 덜 나온 메뉴부터 넣는다. 없는 메뉴와 생략은 0번으로 본다.
   */
  recentMenuCounts?: readonly RecentMenuCount[];
};

/**
 * 식단을 만들지 못한 이유.
 * - lunch_recipes_too_few / dinner_recipes_too_few: 점심(저녁)에 쓸 수 있는 활성 레시피(점심만·둘 다 / 저녁만·둘 다)가
 *   2개 미만이라 규칙 2를 지킬 수 없다.
 * - not_enough_recipes: 그 밖에 레시피가 모자라 규칙 1·2·3을 지키는 한 주가 없다.
 */
export const GENERATE_REFUSALS = [
  "lunch_recipes_too_few",
  "dinner_recipes_too_few",
  "not_enough_recipes",
] as const;
export type GenerateRefusal = (typeof GENERATE_REFUSALS)[number];

export type GenerateWeekPlanResult =
  | {
      ok: true;
      plan: WeekPlan;
      /** 7일의 하루 판정 (날짜순). */
      days: readonly JudgedDay[];
      /** 기준을 맞추지 못한 날. days 가운데 status가 "missed"인 것이다. 없으면 빈 배열. */
      missedDays: readonly JudgedDay[];
    }
  | { ok: false; reason: GenerateRefusal };

/** 규칙 2를 지키는 데 필요한 끼니별 최소 레시피 수. 이틀 연속 채우려면 서로 다른 메뉴가 둘은 있어야 한다. */
const MIN_RECIPES_PER_MEAL = 2;

function countActive(recipes: readonly PoolRecipe[], slot: Slot): number {
  return recipes.filter(
    (recipe) => recipe.isActive && servesSlot(recipe.meal, slot),
  ).length;
}

function fillsAny(layout: readonly DayLayout[], slot: Slot): boolean {
  return layout.some((day) => day.kinds[slot] === "recipe");
}

/** 한 주를 만들 수 없을 때 화면에 알릴 이유를 고른다. */
function explainRefusal(
  layout: readonly DayLayout[],
  recipes: readonly PoolRecipe[],
): GenerateRefusal {
  const isTooFew = (slot: Slot) =>
    fillsAny(layout, slot) && countActive(recipes, slot) < MIN_RECIPES_PER_MEAL;
  if (isTooFew("lunch")) return "lunch_recipes_too_few";
  if (isTooFew("dinner")) return "dinner_recipes_too_few";
  return "not_enough_recipes";
}

/** 풀의 활성 점심·저녁 레시피에 있는 주 단백질 분류 (규칙 4의 "풀에 있는 분류"). */
function listPoolProteins(recipes: readonly PoolRecipe[]): MainProtein[] {
  const proteins = new Set<MainProtein>();
  for (const recipe of recipes) {
    if (!recipe.isActive || recipe.meal === "snack") continue;
    if (recipe.mainProtein !== null) proteins.add(recipe.mainProtein);
  }
  return [...proteins];
}

function toItem(
  date: string,
  slot: Slot,
  kind: DayLayout["kinds"][Slot],
  recipe: PoolRecipe | null,
): PlanItem {
  if (kind !== "recipe") return { date, slot, kind, recipeId: null };
  if (recipe === null) {
    throw new Error(`레시피로 채울 칸에 레시피가 없다: ${date} ${slot}`);
  }
  return { date, slot, kind, recipeId: recipe.id };
}

/** 고른 조합을 하루 세 칸으로 옮긴다. 간식은 그 조합에 넣을 수 있는 것 가운데 하나를 무작위로 고른다. */
function toDayItems(
  layout: DayLayout,
  option: DayOption,
  random: Random,
): PlanItem[] {
  const recipes: Record<Slot, PoolRecipe | null> = {
    lunch: option.lunch,
    snack: option.snacks.length === 0 ? null : pickOne(option.snacks, random),
    dinner: option.dinner,
  };
  return DAY_SLOTS.map((slot) =>
    toItem(layout.date, slot, layout.kinds[slot], recipes[slot]),
  );
}

/** 그대로 둘 날을 날짜별 세 칸으로 묶는다. 그 주 밖의 날짜나 세 칸이 아닌 날은 넘긴 쪽의 실수다. */
function groupKeptDays(
  weekStart: string,
  keptItems: readonly PlanItem[],
): Map<string, PlanItem[]> {
  const dates = weekDates(weekStart);
  const byDate = new Map<string, PlanItem[]>();
  for (const item of keptItems) {
    if (!dates.includes(item.date)) {
      throw new Error(`그대로 둘 칸이 ${weekStart} 주 밖이다: "${item.date}"`);
    }
    byDate.set(item.date, [...(byDate.get(item.date) ?? []), item]);
  }
  for (const [date, items] of byDate) {
    const slots = items.map((item) => item.slot).sort();
    if (slots.join() !== [...DAY_SLOTS].sort().join()) {
      throw new Error(`그대로 둘 날은 세 칸을 모두 넘긴다: ${date}`);
    }
  }
  return byDate;
}

export function generateWeekPlan(
  input: GenerateWeekPlanInput,
): GenerateWeekPlanResult {
  const { weekStart, recipes, settings, fixedMeals, boundary, seed } = input;
  const random = createRandom(seed);
  const kept = groupKeptDays(weekStart, input.keptItems ?? []);

  const layout = layoutWeek(weekStart, settings, fixedMeals).map((day) => {
    const items = kept.get(day.date);
    if (items === undefined) return day;
    // 그대로 둘 날은 저장된 칸의 종류 그대로다 (치팅 설정이 그 뒤 바뀌었어도)
    const kinds = { ...day.kinds };
    for (const item of items) kinds[item.slot] = item.kind;
    return { ...day, kinds };
  });
  const dayOptions = layout.map((day) => {
    const items = kept.get(day.date);
    return items === undefined
      ? buildDayOptions(day, recipes, settings)
      : [buildKeptDayOption(items, recipes, settings)];
  });
  const keptDays = layout.map((day) => kept.has(day.date));
  const graph = buildWeekGraph(dayOptions, boundary, keptDays);
  if (graph === null) {
    return { ok: false, reason: explainRefusal(layout, recipes) };
  }

  const menuRatings = input.menuRatings ?? [];
  const balanced = buildBalancedWeek(
    graph.days,
    keptDays,
    orderTargets(
      listBalanceTargets(recipes, menuRatings),
      input.recentMenuCounts ?? [],
      random,
    ),
    random,
  );
  const chosen = searchWeek(
    balanced.graph,
    listPoolProteins(recipes),
    random,
    menuWeightsOf(menuRatings),
    { repeatsSettled: balanced.repeatsSettled },
  );
  const items = layout.flatMap((day, index) =>
    toDayItems(day, balanced.graph.days[index][chosen[index]], random),
  );

  const plan: WeekPlan = { weekStart, items };
  const days = judgeWeekPlan(plan, recipes, settings);
  const missedDays = days.filter((day) => day.verdict.status === "missed");
  return { ok: true, plan, days, missedDays };
}
