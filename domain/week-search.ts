/**
 * 길들의 묶음(week-graph.ts)에서 한 주를 하나 고른다. 식단 생성의 셋째 단계다.
 * 여기서 규칙 4(단백질 고르게)와 규칙 6(일요일 가벼운 저녁)을 맞춘다.
 *
 * 우선순위는 규칙 4 > 규칙 6이다 (Q4). 그래서 조건을 엄한 것부터 차례로 느슨하게 하며 찾는다.
 *   규칙 4 위반 0 + 가벼운 저녁 → 규칙 4 위반 0 → 위반 1 + 가벼운 저녁 → 위반 1 → …
 * 처음으로 길을 찾은 단계에서 끝낸다.
 *
 * 한 단계 안에서는 두 가지 방법을 차례로 쓴다.
 * 1. 고르게 뽑기(samplePath): 길 하나하나가 같은 확률로 나오게 뽑아 보고 조건을 지키면 받는다.
 *    조건을 지키는 길이 많을 때는 몇 번 안에 끝나고, 특정 요일에 특정 메뉴가 몰리지 않는다.
 * 2. 되짚어 가며 찾기(findPath): 뽑기로 못 찾았을 때 길을 차근차근 뒤진다.
 *    조건을 지키는 길이 드물어도 찾아내고, 다 뒤졌으면 "없다"고 확정한다.
 */
import type { DayOption } from "./day-options.ts";
import {
  countBalanceViolations,
  countOverLimit,
  type ProteinTally,
} from "./protein-balance.ts";
import { pickWeighted, type Random, shuffled } from "./random.ts";
import { LIGHT_DINNER_NAMES, type MainProtein } from "./recipe.ts";
import type { WeekGraph } from "./week-graph.ts";

/** 한 단계의 조건. */
type Tier = {
  /** 규칙 4 위반을 몇까지 받아들일지. */
  maxBalanceViolations: number;
  /** 일요일 저녁이 가벼운 메뉴여야 하는지. */
  requiresLightDinner: boolean;
};

/** pathCounts[요일][조합 번호] = 그 조합에서 일요일까지 가는 길의 수. */
type PathCounts = readonly (readonly number[])[];

/** 찾는 동안 바뀌지 않는 것들. */
type Search = {
  graph: WeekGraph;
  /** proteinIndexes[요일][조합 번호] = 그 조합의 점심·저녁 주 단백질이 "풀에 있는 분류" 가운데 몇 번째인지. */
  proteinIndexes: readonly (readonly (readonly number[])[])[];
  /** 풀에 있는 분류의 수. */
  proteinCount: number;
  random: Random;
};

/** 고르게 뽑기를 한 단계에서 몇 번까지 해 볼지. */
const SAMPLE_ATTEMPTS = 40;

/**
 * 되짚어 찾기가 한 단계에서 조합을 들여다보는 횟수의 한도.
 * 시드 풀 크기(점심 8, 저녁 7)에서는 길이 없는 단계를 끝까지 뒤져도 이 한도의 1/8쯤이라 빠짐없이 뒤진다.
 * 풀이 훨씬 커져서 한도를 넘기면 그 단계는 "못 찾음"으로 치고 다음(더 느슨한) 단계로 넘어간다.
 * 그때도 규칙 1·2·3·5·7은 묶음을 만들 때 이미 지켜져 있어 깨지지 않는다. 느슨해질 수 있는 것은 규칙 4와 6뿐이다.
 */
const MAX_SEARCH_VISITS = 300_000;

/** 일요일 저녁 조건을 지키는가. 저녁 칸을 채우지 않는 날(치팅·외식·스킵)은 지킨 것으로 본다. */
function hasLightDinner(option: DayOption): boolean {
  return (
    option.dinner === null || LIGHT_DINNER_NAMES.includes(option.dinner.name)
  );
}

function listProteinIndexes(
  option: DayOption,
  poolProteins: readonly MainProtein[],
): number[] {
  return [option.lunch, option.dinner]
    .map((recipe) =>
      recipe === null || recipe.mainProtein === null
        ? -1
        : poolProteins.indexOf(recipe.mainProtein),
    )
    .filter((index) => index >= 0);
}

function addToTally(
  tally: ProteinTally,
  proteinIndexes: readonly number[],
): number[] {
  const next = [...tally];
  for (const index of proteinIndexes) next[index] += 1;
  return next;
}

function tallyPath(search: Search, path: readonly number[]): number[] {
  let tally: number[] = new Array(search.proteinCount).fill(0);
  path.forEach((option, day) => {
    tally = addToTally(tally, search.proteinIndexes[day][option]);
  });
  return tally;
}

/**
 * 조합마다 "여기서 일요일까지 가는 길이 몇 개인지"를 센다.
 * 가벼운 저녁이 필요한 단계에서는 일요일 저녁이 가벼운 길만 센다.
 * 고르게 뽑을 때는 이 수가 무게가 되고, 되짚어 찾을 때는 0인 조합(조건에 닿을 길이 없음)을 건너뛰는 데 쓴다.
 */
function countPathsToEnd(
  graph: WeekGraph,
  requiresLightDinner: boolean,
): PathCounts {
  const lastDay = graph.days.length - 1;
  const pathCounts: number[][] = graph.days.map(() => []);
  for (let day = lastDay; day >= 0; day--) {
    graph.days[day].forEach((option, index) => {
      if (day === lastDay) {
        const allowed = !requiresLightDinner || hasLightDinner(option);
        pathCounts[day][index] = allowed ? 1 : 0;
        return;
      }
      pathCounts[day][index] = graph.nextOptions[day][index].reduce(
        (sum, next) => sum + pathCounts[day + 1][next],
        0,
      );
    });
  }
  return pathCounts;
}

/**
 * 길 하나를 고르게 뽑는다. 요일마다 "그 조합 뒤로 이어지는 길의 수"에 비례해 고르면
 * 묶음 안의 모든 길이 같은 확률로 나온다.
 */
function samplePath(search: Search, pathCounts: PathCounts): number[] {
  const path: number[] = [];
  let candidates = search.graph.starts;
  for (let day = 0; day < search.graph.days.length; day++) {
    const weights = candidates.map((option) => pathCounts[day][option]);
    const chosen = pickWeighted(candidates, weights, search.random);
    path.push(chosen);
    candidates = search.graph.nextOptions[day][chosen];
  }
  return path;
}

/** 고르게 뽑은 길 가운데 규칙 4 조건을 지키는 것이 나오면 돌려준다. 정해진 횟수 안에 안 나오면 null이다. */
function sampleSatisfyingPath(
  search: Search,
  tier: Tier,
  pathCounts: PathCounts,
): number[] | null {
  for (let attempt = 0; attempt < SAMPLE_ATTEMPTS; attempt++) {
    const path = samplePath(search, pathCounts);
    const violations = countBalanceViolations(tallyPath(search, path));
    if (violations <= tier.maxBalanceViolations) return path;
  }
  return null;
}

/**
 * 되짚어 가며 찾기 (backtracking).
 * 월요일부터 조합을 하나씩 골라 내려가다가 조건을 지킬 수 없게 되면 한 칸 물러나 다른 조합을 고른다.
 * 끝까지 가 봤는데 길이 없던 자리(요일, 조합, 그때까지의 단백질 횟수)는 적어 두고 다시 들어가지 않는다.
 * 길이 있으면 요일별 조합 번호를, 없으면(또는 정해진 수만큼 뒤져도 못 찾으면) null을 돌려준다.
 */
function findPath(
  search: Search,
  tier: Tier,
  pathCounts: PathCounts,
): number[] | null {
  const { graph } = search;
  const lastDay = graph.days.length - 1;
  const deadEnds = new Set<string>();
  let visits = 0;

  const extend = (
    day: number,
    option: number,
    tallyBefore: ProteinTally,
  ): number[] | null => {
    visits += 1;
    // 이 단계의 일요일 저녁 조건에 닿을 길이 없는 조합에는 들어가지 않는다.
    if (pathCounts[day][option] === 0) return null;
    const tally = addToTally(tallyBefore, search.proteinIndexes[day][option]);
    // 4회를 넘긴 횟수는 뒤로 갈수록 늘기만 하므로 여기서 이미 넘었으면 더 볼 필요가 없다.
    if (countOverLimit(tally) > tier.maxBalanceViolations) return null;
    if (day === lastDay) {
      const violations = countBalanceViolations(tally);
      return violations <= tier.maxBalanceViolations ? [option] : null;
    }

    const key = `${day}:${option}:${tally.join(",")}`;
    if (deadEnds.has(key)) return null;

    for (const next of shuffled(
      graph.nextOptions[day][option],
      search.random,
    )) {
      if (visits >= MAX_SEARCH_VISITS) return null;
      const rest = extend(day + 1, next, tally);
      if (rest !== null) return [option, ...rest];
    }
    // 한도 때문에 멈춘 것이면 "길이 없다"고 확정한 것이 아니므로 적지 않는다.
    if (visits < MAX_SEARCH_VISITS) deadEnds.add(key);
    return null;
  };

  const emptyTally: number[] = new Array(search.proteinCount).fill(0);
  for (const start of shuffled(graph.starts, search.random)) {
    if (visits >= MAX_SEARCH_VISITS) return null;
    const found = extend(0, start, emptyTally);
    if (found !== null) return found;
  }
  return null;
}

function countMealsToFill(graph: WeekGraph): number {
  return graph.days.reduce((sum, options) => {
    // 같은 날의 조합은 채우는 칸이 모두 같으므로 첫 조합만 보면 된다.
    const [first] = options;
    if (first === undefined) return sum;
    return (
      sum + (first.lunch === null ? 0 : 1) + (first.dinner === null ? 0 : 1)
    );
  }, 0);
}

/** 엄한 조건부터 느슨한 조건까지의 단계. 마지막 단계는 어떤 길이든 받아들인다. */
function listTiers(graph: WeekGraph, proteinCount: number): Tier[] {
  // 위반이 가장 클 때: 모든 끼니가 한도를 넘고 모든 분류가 빠졌을 때. 이보다 큰 위반은 없다.
  const worst = countMealsToFill(graph) + proteinCount;
  const tiers: Tier[] = [];
  for (let violations = 0; violations <= worst; violations++) {
    tiers.push({ maxBalanceViolations: violations, requiresLightDinner: true });
    tiers.push({
      maxBalanceViolations: violations,
      requiresLightDinner: false,
    });
  }
  return tiers;
}

function hasAnyPath(graph: WeekGraph, pathCounts: PathCounts): boolean {
  return graph.starts.some((start) => pathCounts[0][start] > 0);
}

/**
 * 한 주를 고른다. 요일별 조합 번호를 돌려준다.
 * poolProteins는 풀의 활성 점심·저녁 레시피에 있는 주 단백질 분류다 (규칙 4의 "1회 이상" 대상).
 */
export function searchWeek(
  graph: WeekGraph,
  poolProteins: readonly MainProtein[],
  random: Random,
): number[] {
  const search: Search = {
    graph,
    proteinIndexes: graph.days.map((options) =>
      options.map((option) => listProteinIndexes(option, poolProteins)),
    ),
    proteinCount: poolProteins.length,
    random,
  };
  const lightPathCounts = countPathsToEnd(graph, true);
  const allPathCounts = countPathsToEnd(graph, false);

  for (const tier of listTiers(graph, poolProteins.length)) {
    const pathCounts = tier.requiresLightDinner
      ? lightPathCounts
      : allPathCounts;
    if (!hasAnyPath(graph, pathCounts)) continue;
    const path =
      sampleSatisfyingPath(search, tier, pathCounts) ??
      findPath(search, tier, pathCounts);
    if (path !== null) return path;
  }
  throw new Error("길이 있는 묶음에서는 마지막 단계가 반드시 길을 찾는다");
}
