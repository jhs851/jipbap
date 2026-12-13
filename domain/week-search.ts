/**
 * 길들의 묶음(week-balance.ts, 바뀌기 전에는 week-graph.ts)에서 한 주를 하나 고른다. 식단 생성의 셋째 단계다.
 * 여기서 규칙 4(단백질 고르게), 규칙 6(일요일 가벼운 저녁)을 맞춘다.
 * B3-82부터 규칙 9는 묶음을 만들 때 규칙 5보다 먼저 맞춘다(repeatsSettled). 묶음이 규칙 9를 맞추지 못했을 때만
 * 아래 "규칙 9" 설명대로 여기서 맞춘다 (week-balance.ts 머리 주석 끝의 칸 수 한도).
 *
 * 우선순위는 규칙 4 > 규칙 6 > 규칙 9다 (Q4, 규칙 해석의 우선순위). 그래서 조건을 엄한 것부터 차례로 느슨하게 하며 찾는다.
 *   규칙 4 위반 0 + 가벼운 저녁 → 규칙 4 위반 0 → 위반 1 + 가벼운 저녁 → 위반 1 → …
 * 처음으로 길을 찾은 단계에서 끝낸다.
 * 규칙 9는 한 단계 안에서 맞춘다: 그 단계에서 길을 하나 찾으면, 그 길보다 반복이 적은 길이 있는지
 * 반복 초과 0부터 차례로 찾아보고 가장 적은 것을 고른다. 그래서 규칙 9 때문에 규칙 4나 6이 한 단계 더 느슨해지는 일은 없다.
 *
 * 한 단계 안에서는 두 가지 방법을 차례로 쓴다.
 * 1. 고르게 뽑기(samplePath): 길 하나하나가 같은 확률로 나오게 뽑아 보고 조건을 지키면 받는다.
 *    조건을 지키는 길이 많을 때는 몇 번 안에 끝나고, 특정 요일에 특정 메뉴가 몰리지 않는다.
 * 2. 되짚어 가며 찾기(findPath): 뽑기로 못 찾았을 때 길을 차근차근 뒤진다.
 *    조건을 지키는 길이 드물어도 찾아내고, 다 뒤졌으면 "없다"고 확정한다.
 *
 * 평가(v2 A3, B2-14)는 우선순위 맨 끝이다 (5 > 4 > 6 > 9 > 평가, v2 Q53).
 * 위 방법으로 길을 하나 찾은 뒤, 그 길과 같은 단계(규칙 4·6)이고 규칙 9 초과도 그 이하인 길을 몇 개 더 뽑아
 * 메뉴 무게(menuWeights)에 비례하는 확률로 하나를 고른다. 그래서 평가 때문에 규칙 5·4·6·9가 한 단계라도 느슨해지는 일은 없다.
 * 무게가 없으면(평가가 하나도 없으면) 이 단계를 건너뛴다. 평가 전과 같은 입력·같은 시드면 결과가 똑같다.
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

/** 한 단계의 조건에 규칙 9의 상한을 더한 것. */
type Limits = Tier & {
  /** 규칙 9 초과(2번을 넘긴 반복의 합)를 몇까지 받아들일지. 무한대면 보지 않는다. */
  maxRepeatExcess: number;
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
  /** nameIndexes[요일][조합 번호] = 그 조합의 점심·저녁 메뉴 이름이 묶음 전체의 이름 목록에서 몇 번째인지. */
  nameIndexes: readonly (readonly (readonly number[])[])[];
  /** 묶음에 나오는 서로 다른 메뉴 이름의 수. */
  nameCount: number;
  /** 규칙 9 초과의 하한 (minimumRepeatExcess). */
  minRepeatExcess: number;
  /** nameWeights[이름 번호] = 그 메뉴가 한 번 나올 때 곱할 무게 (평가, B2-14). 평가가 없는 메뉴는 1. */
  nameWeights: readonly number[];
  /** 묶음의 길이 모두 규칙 9 초과가 같고 가장 적은가 (week-balance.ts의 repeatsSettled). 그러면 규칙 9를 다시 찾지 않는다. */
  repeatsSettled: boolean;
  random: Random;
};

/** 규칙 9: 한 주 점심·저녁에서 같은 메뉴 이름이 나올 수 있는 최대 횟수. */
const MAX_PER_MENU = 2;

/** 2번을 넘긴 반복의 합. 같은 메뉴가 4번 나왔으면 2다. 뒤로 갈수록 늘기만 한다. */
function countRepeatExcess(nameTally: readonly number[]): number {
  return nameTally.reduce(
    (excess, count) => excess + Math.max(0, count - MAX_PER_MENU),
    0,
  );
}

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

/** 묶음에 나오는 점심·저녁 메뉴 이름마다 번호를 붙인다. 간식은 세지 않는다. */
function listNameIndexes(graph: WeekGraph): {
  nameIndexes: number[][][];
  nameCount: number;
  names: string[];
} {
  const numbers = new Map<string, number>();
  const numberOf = (name: string): number => {
    const known = numbers.get(name);
    if (known !== undefined) return known;
    numbers.set(name, numbers.size);
    return numbers.size - 1;
  };
  const nameIndexes = graph.days.map((options) =>
    options.map((option) =>
      [option.lunch, option.dinner]
        .filter((recipe) => recipe !== null)
        .map((recipe) => numberOf(recipe.name)),
    ),
  );
  return { nameIndexes, nameCount: numbers.size, names: [...numbers.keys()] };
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

function tallyNames(search: Search, path: readonly number[]): number[] {
  let tally: number[] = new Array(search.nameCount).fill(0);
  path.forEach((option, day) => {
    tally = addToTally(tally, search.nameIndexes[day][option]);
  });
  return tally;
}

function repeatExcessOf(search: Search, path: readonly number[]): number {
  return countRepeatExcess(tallyNames(search, path));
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

/** 고르게 뽑은 길 가운데 규칙 4·9 조건을 지키는 것이 나오면 돌려준다. 정해진 횟수 안에 안 나오면 null이다. */
function sampleSatisfyingPath(
  search: Search,
  limits: Limits,
  pathCounts: PathCounts,
): number[] | null {
  for (let attempt = 0; attempt < SAMPLE_ATTEMPTS; attempt++) {
    const path = samplePath(search, pathCounts);
    const violations = countBalanceViolations(tallyPath(search, path));
    if (
      violations <= limits.maxBalanceViolations &&
      repeatExcessOf(search, path) <= limits.maxRepeatExcess
    ) {
      return path;
    }
  }
  return null;
}

/**
 * 되짚어 가며 찾기 (backtracking).
 * 월요일부터 조합을 하나씩 골라 내려가다가 조건을 지킬 수 없게 되면 한 칸 물러나 다른 조합을 고른다.
 * 끝까지 가 봤는데 길이 없던 자리(요일, 조합, 그때까지의 단백질 횟수와 메뉴 횟수)는 적어 두고 다시 들어가지 않는다.
 * 길이 있으면 요일별 조합 번호를, 없으면(또는 정해진 수만큼 뒤져도 못 찾으면) null을 돌려준다.
 */
function findPath(
  search: Search,
  limits: Limits,
  pathCounts: PathCounts,
): number[] | null {
  const { graph } = search;
  const lastDay = graph.days.length - 1;
  const deadEnds = new Set<string>();
  let visits = 0;

  // 규칙 9를 보지 않을 때는 메뉴 횟수를 적지 않는다. 같은 자리를 더 많이 "길 없음"으로 묶을 수 있다.
  const tracksNames = Number.isFinite(limits.maxRepeatExcess);

  const extend = (
    day: number,
    option: number,
    tallyBefore: ProteinTally,
    namesBefore: readonly number[],
  ): number[] | null => {
    visits += 1;
    // 이 단계의 일요일 저녁 조건에 닿을 길이 없는 조합에는 들어가지 않는다.
    if (pathCounts[day][option] === 0) return null;
    const tally = addToTally(tallyBefore, search.proteinIndexes[day][option]);
    // 4회를 넘긴 횟수는 뒤로 갈수록 늘기만 하므로 여기서 이미 넘었으면 더 볼 필요가 없다.
    if (countOverLimit(tally) > limits.maxBalanceViolations) return null;
    const names = tracksNames
      ? addToTally(namesBefore, search.nameIndexes[day][option])
      : namesBefore;
    // 규칙 9 초과도 뒤로 갈수록 늘기만 한다.
    if (tracksNames && countRepeatExcess(names) > limits.maxRepeatExcess) {
      return null;
    }
    if (day === lastDay) {
      const violations = countBalanceViolations(tally);
      return violations <= limits.maxBalanceViolations ? [option] : null;
    }

    const key = `${day}:${option}:${tally.join(",")}:${names.join(",")}`;
    if (deadEnds.has(key)) return null;

    for (const next of shuffled(
      graph.nextOptions[day][option],
      search.random,
    )) {
      if (visits >= MAX_SEARCH_VISITS) return null;
      const rest = extend(day + 1, next, tally, names);
      if (rest !== null) return [option, ...rest];
    }
    // 한도 때문에 멈춘 것이면 "길이 없다"고 확정한 것이 아니므로 적지 않는다.
    if (visits < MAX_SEARCH_VISITS) deadEnds.add(key);
    return null;
  };

  const emptyTally: number[] = new Array(search.proteinCount).fill(0);
  const emptyNames: number[] = tracksNames
    ? new Array(search.nameCount).fill(0)
    : [];
  for (const start of shuffled(graph.starts, search.random)) {
    if (visits >= MAX_SEARCH_VISITS) return null;
    const found = extend(0, start, emptyTally, emptyNames);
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
 * 규칙 9 초과가 적어도 얼마일지. 점심(저녁) 칸이 그 끼니에 놓일 수 있는 메뉴 이름 수의 2배보다 많으면 그만큼은 반드시 넘는다.
 * 이보다 작은 초과로는 찾아볼 필요가 없어서, 지킬 수 없는 게 뻔한 찾기(끝까지 뒤져야 "없음"이 나온다)를 건너뛴다.
 * 점심과 저녁에 같은 이름이 있으면 두 끼니의 초과가 겹칠 수 있어 더하지 않고 큰 쪽을 쓴다.
 */
function minimumRepeatExcess(graph: WeekGraph): number {
  const bound = (meal: "lunch" | "dinner") => {
    const names = new Set<string>();
    let filled = 0;
    for (const options of graph.days) {
      for (const option of options) {
        const recipe = option[meal];
        if (recipe !== null) names.add(recipe.name);
      }
      // 같은 날의 조합은 채우는 칸이 모두 같으므로 첫 조합만 보면 된다.
      if (options[0]?.[meal] != null) filled += 1;
    }
    return Math.max(0, filled - MAX_PER_MENU * names.size);
  };
  return Math.max(bound("lunch"), bound("dinner"));
}

function findWithin(
  search: Search,
  limits: Limits,
  pathCounts: PathCounts,
): number[] | null {
  return (
    sampleSatisfyingPath(search, limits, pathCounts) ??
    findPath(search, limits, pathCounts)
  );
}

/**
 * 한 단계(규칙 4·6의 조건) 안에서 규칙 9 초과가 가장 적은 길을 찾는다. 그 단계에 길이 없으면 null이다.
 * 먼저 규칙 9를 보지 않고 길을 하나 찾아 초과의 상한을 얻는다. 그 길의 초과가 0이 아니면 0부터 그보다 하나 작은 값까지 차례로 더 엄하게 찾아본다.
 */
function findFewestRepeats(
  search: Search,
  tier: Tier,
  pathCounts: PathCounts,
): number[] | null {
  const within = (maxRepeatExcess: number) =>
    findWithin(search, { ...tier, maxRepeatExcess }, pathCounts);

  // 규칙 9를 보지 않는 찾기는 "길 없음"을 넓게 묶을 수 있어 빠르다. 길이 없는 단계는 여기서 바로 넘긴다.
  const any = within(Number.POSITIVE_INFINITY);
  if (any === null) return null;
  // 묶음의 길이 모두 규칙 9 초과가 같으면(week-balance.ts가 이미 맞춤) 더 찾을 것이 없다
  if (search.repeatsSettled) return any;
  const anyExcess = repeatExcessOf(search, any);
  for (let excess = search.minRepeatExcess; excess < anyExcess; excess++) {
    const fewer = within(excess);
    if (fewer !== null) return fewer;
  }
  return any;
}

/** 평가를 반영할 때 같은 단계에서 더 뽑아 볼 길의 수 (찾은 길까지 합친 최대 후보 수). */
const RATING_CANDIDATES = 30;

/** 길 하나의 무게: 길에 나오는 점심·저녁 메뉴의 무게를 모두 곱한다. */
function pathWeight(search: Search, path: readonly number[]): number {
  let weight = 1;
  path.forEach((option, day) => {
    for (const name of search.nameIndexes[day][option]) {
      weight *= search.nameWeights[name];
    }
  });
  return weight;
}

/**
 * 평가 반영 (맨 끝 우선순위). found와 같은 단계(tier)이고 규칙 9 초과가 found 이하인 길을 더 뽑아,
 * 길의 무게에 비례해 하나를 고른다. 더 뽑지 못하면 found 그대로다.
 */
function preferRatedPath(
  search: Search,
  tier: Tier,
  pathCounts: PathCounts,
  found: number[],
): number[] {
  const limits: Limits = {
    ...tier,
    maxRepeatExcess: repeatExcessOf(search, found),
  };
  const candidates = new Map<string, number[]>([[found.join(","), found]]);
  for (let attempt = 1; attempt < RATING_CANDIDATES; attempt++) {
    const path = sampleSatisfyingPath(search, limits, pathCounts);
    if (path === null) break;
    candidates.set(path.join(","), path);
  }
  const paths = [...candidates.values()];
  return pickWeighted(
    paths,
    paths.map((path) => pathWeight(search, path)),
    search.random,
  );
}

/**
 * 이 주에 나올 수 있는 메뉴의 무게가 모두 같은가 (B2-14 6번, 2026-11-30 심바 결정 A).
 * 그러면 어느 길이든 무게가 같아(무게^칸 수) 고를 일이 없으므로, 평가가 없을 때와 같은 길을 쓴다.
 * 후보를 더 뽑지 않아 난수도 쓰지 않는다: 같은 시드면 평가 없을 때와 식단이 똑같다.
 */
function hasUniformWeights(search: Search): boolean {
  const [first, ...rest] = search.nameWeights;
  return first === undefined || rest.every((weight) => weight === first);
}

/**
 * 한 주를 고른다. 요일별 조합 번호를 돌려준다.
 * poolProteins는 풀의 활성 점심·저녁 레시피에 있는 주 단백질 분류다 (규칙 4의 "1회 이상" 대상).
 * menuWeights는 메뉴 이름별 무게다 (평가, B2-14). 비어 있으면 평가를 보지 않는다.
 * options.repeatsSettled가 참이면 묶음이 규칙 9를 이미 맞춘 것이다 (week-balance.ts, B3-82). 규칙 9 찾기를 건너뛴다.
 */
export function searchWeek(
  graph: WeekGraph,
  poolProteins: readonly MainProtein[],
  random: Random,
  menuWeights: ReadonlyMap<string, number> = new Map(),
  options: { repeatsSettled?: boolean } = {},
): number[] {
  const { nameIndexes, nameCount, names } = listNameIndexes(graph);
  const search: Search = {
    graph,
    proteinIndexes: graph.days.map((options) =>
      options.map((option) => listProteinIndexes(option, poolProteins)),
    ),
    proteinCount: poolProteins.length,
    nameIndexes,
    nameCount,
    minRepeatExcess: minimumRepeatExcess(graph),
    nameWeights: names.map((name) => menuWeights.get(name) ?? 1),
    repeatsSettled: options.repeatsSettled === true,
    random,
  };
  const lightPathCounts = countPathsToEnd(graph, true);
  const allPathCounts = countPathsToEnd(graph, false);

  for (const tier of listTiers(graph, poolProteins.length)) {
    const pathCounts = tier.requiresLightDinner
      ? lightPathCounts
      : allPathCounts;
    if (!hasAnyPath(graph, pathCounts)) continue;
    const path = findFewestRepeats(search, tier, pathCounts);
    if (path === null) continue;
    return menuWeights.size === 0 || hasUniformWeights(search)
      ? path
      : preferRatedPath(search, tier, pathCounts, path);
  }
  throw new Error("길이 있는 묶음에서는 마지막 단계가 반드시 길을 찾는다");
}
