/**
 * 레시피 고르게 쓰기 (SPEC 3장 규칙 10, B3-82). 식단 생성의 둘째 단계를 대신한다.
 *
 * 규칙 10: 채울 칸이 허락하는 한, 대상 레시피(활성 점심·저녁, "별로"가 "또 먹을래"보다 많은 메뉴는 뺌)는 한 주에 1번 이상 나온다.
 * 칸보다 대상이 많으면 최근 4주에 덜 나온 메뉴부터 넣는다. 횟수가 같으면 시드에 따라 무작위다.
 *
 * 우선순위 (decisions 462행): 반드시 지킬 것(규칙 1·2·3·7, 치팅) > 10 > 9 > 5 > 4 > 6 > 평가.
 * 이 파일은 10·9·5까지를 맞춘 "길들의 묶음"(WeekGraph)을 만든다. 4·6·평가는 그 묶음에서 week-search.ts가 고른다.
 *
 * 만드는 법
 * 1. 대상 메뉴를 최근 횟수가 적은 차례로 줄 세운다 (orderTargets).
 * 2. 반드시 넣을 메뉴(required)를 정한다 (selectRequiredBySlots·selectRequiredStepwise). 줄의 앞에서부터, 끼니 칸 수(점심만·저녁만 칸 포함)에 들어가는 만큼 담는다.
 *    그 묶음을 모두 넣는 한 주가 규칙 1·2·3 때문에 없으면, 줄의 앞에서부터 하나씩 "넣어도 한 주가 있는가"를 확인하며 다시 담는다.
 *    그래서 "덜 나온 메뉴부터"가 늘 지켜진다 (앞의 메뉴 하나를 넣으려고 뒤의 여러 개를 포기하는 쪽을 고른다).
 * 3. 날마다 (그날 조합, 지금까지 메뉴별 횟수)를 한 칸으로 하는 그래프를 월요일부터 만든다 (expandStates).
 *    횟수를 칸에 담았기 때문에 일요일에서 "반드시 넣을 메뉴가 모두 나왔는가", "규칙 9 초과가 얼마인가"를 정확히 안다.
 *    규칙 9 초과의 상한을 0부터 하나씩 올려 처음으로 한 주가 생기는 값을 쓴다 (그보다 적은 초과로는 한 주가 없다).
 * 4. 일요일부터 거꾸로 규칙 5 비용(벗어난 날 수, 그다음 벗어난 정도의 합)이 가장 낮은 길만 남긴다. week-graph.ts와 같은 방법이다.
 *
 * 칸 수가 너무 많아지면(MAX_STATES, 메뉴가 아주 많고 대상이 적을 때) 3번에서 규칙 9 횟수를 빼고 "반드시 넣을 메뉴가 나왔는가"만 담는다.
 * 그때는 10 > 5 > 4 > 6 > 9 순서가 된다 (규칙 9는 week-search.ts가 남은 길 안에서 맞춘다). 결과의 repeatsSettled가 false다.
 */
import type { DayOption, Rule5Cost } from "./day-options.ts";
import type { MenuRatingCount } from "./meal-rating.ts";
import { createRandom, type Random, shuffled } from "./random.ts";
import {
  LIGHT_DINNER_NAMES,
  type MainProtein,
  type PoolRecipe,
  servesSlot,
} from "./recipe.ts";
import type { WeekGraph } from "./week-graph.ts";

/** 최근 4주에 그 메뉴(이름)가 점심·저녁 칸에 나온 횟수 (★27). 없는 메뉴는 0으로 본다. */
export type RecentMenuCount = {
  name: string;
  count: number;
};

/** 고르게 쓸 대상 메뉴 하나. 같은 이름의 레시피가 여럿이면 하나로 묶고, 들어갈 수 있는 끼니는 합친다. */
export type BalanceTarget = {
  name: string;
  lunch: boolean;
  dinner: boolean;
};

/** 규칙 9: 한 주 점심·저녁에서 같은 메뉴 이름이 나올 수 있는 최대 횟수 (week-search.ts와 같은 값). */
const MAX_PER_MENU = 2;

/** 규칙 4: 한 분류가 한 주에 나올 수 있는 최대 횟수 (protein-balance.ts와 같은 값). 좁혀 찾기의 차례에만 쓴다. */
const MAX_PER_PROTEIN = 4;

/**
 * 3번 그래프를 빠짐없이 만들 때의 일의 한도: 칸 수와, 칸에서 다음 날 조합으로 넘어가 보는 횟수.
 * 넘으면 좁혀 찾은 결과(expandExactly)를 쓴다. 기본 기준의 시드 풀과 실제 사용자 풀(B3-82 보고)은 한도 안에서 끝난다.
 * 시드 풀에 단백질 185·200 g처럼 못 맞추는 날이 많은 기준은 한도를 넘는다(100,000으로 올려도 넘어 결과는 같고 느리기만 했다).
 */
const MAX_STATES = 30_000;
const MAX_TRANSITIONS = 180_000;

/**
 * 고르게 쓸 대상 메뉴 (규칙 10, ★30, Q-V3-63·64).
 * - 활성(숨기지 않음, 일요일 초안이면 싫어하는 재료로 빼지 않음)인 점심·저녁 레시피. 간식은 들지 않는다.
 * - 평가에서 "별로"가 "또 먹을래"보다 많은 메뉴는 뺀다.
 * 그 주에 들어갈 칸이 있는지는 여기서 보지 않는다 (selectRequiredBySlots가 칸 수로 거른다).
 */
export function listBalanceTargets(
  recipes: readonly PoolRecipe[],
  menuRatings: readonly MenuRatingCount[],
): BalanceTarget[] {
  const disliked = new Set(
    menuRatings
      .filter((menu) => menu.meh > menu.again)
      .map((menu) => menu.name),
  );
  const byName = new Map<string, BalanceTarget>();
  for (const recipe of recipes) {
    if (!recipe.isActive || recipe.meal === "snack") continue;
    if (disliked.has(recipe.name)) continue;
    const known = byName.get(recipe.name) ?? {
      name: recipe.name,
      lunch: false,
      dinner: false,
    };
    byName.set(recipe.name, {
      name: recipe.name,
      lunch: known.lunch || servesSlot(recipe.meal, "lunch"),
      dinner: known.dinner || servesSlot(recipe.meal, "dinner"),
    });
  }
  return [...byName.values()];
}

/** 줄 세운 대상: 최근 4주 횟수를 함께 든다. */
export type RankedTarget = BalanceTarget & { recent: number };

/** 대상을 최근 횟수가 적은 차례로 세운다. 횟수가 같으면 시드에 따라 섞인 차례다. */
export function orderTargets(
  targets: readonly BalanceTarget[],
  recent: readonly RecentMenuCount[],
  random: Random,
): RankedTarget[] {
  const countOf = new Map(recent.map((menu) => [menu.name, menu.count]));
  // 정렬은 안정 정렬이라, 먼저 섞어 두면 횟수가 같은 것끼리는 섞인 차례가 남는다
  return shuffled(targets, random)
    .map((target) => ({ ...target, recent: countOf.get(target.name) ?? 0 }))
    .sort((a, b) => a.recent - b.recent);
}

/**
 * 최근 횟수가 같은 메뉴들 가운데 몇 개만 넣을 수 있을 때의 조건: names 가운데 count개 이상이 나와야 한다.
 * 어느 것을 넣을지는 뒤 규칙(9·5·4·6)과 시드가 정한다 (횟수가 같으면 규칙 10으로는 가릴 것이 없다).
 */
type Quota = { names: readonly string[]; count: number };

function menuNamesOf(option: DayOption): string[] {
  const names: string[] = [];
  if (option.lunch !== null) names.push(option.lunch.name);
  if (option.dinner !== null) names.push(option.dinner.name);
  return names;
}

/** 그 주의 칸 모양. 같은 날의 조합은 채우는 칸이 모두 같으므로 첫 조합만 본다. */
type WeekShape = {
  /** fillsLunch[요일] = 그날 점심을 새로 고르는가 (그대로 둔 날은 고르지 않는다). */
  fillsLunch: readonly boolean[];
  fillsDinner: readonly boolean[];
  /** 그대로 둔 날에 이미 나온 메뉴 (★32). 반드시 넣을 메뉴에 칸 없이 든다. */
  keptNames: ReadonlySet<string>;
  /** keptNamesAfter[요일] = 그날 뒤(그날 제외)의 그대로 둔 날에 나오는 메뉴. */
  keptNamesAfter: readonly ReadonlySet<string>[];
};

function shapeOf(
  days: readonly (readonly DayOption[])[],
  keptDays: readonly boolean[],
): WeekShape {
  const fills = (meal: "lunch" | "dinner") =>
    days.map(
      (options, day) => keptDays[day] !== true && options[0]?.[meal] != null,
    );
  const keptNamesOn = days.map((options, day) =>
    keptDays[day] === true && options[0] !== undefined
      ? menuNamesOf(options[0])
      : [],
  );
  const keptNamesAfter = days.map(
    (_, day) => new Set(keptNamesOn.slice(day + 1).flat()),
  );
  return {
    fillsLunch: fills("lunch"),
    fillsDinner: fills("dinner"),
    keptNames: new Set(keptNamesOn.flat()),
    keptNamesAfter,
  };
}

function countTrue(values: readonly boolean[], from = 0): number {
  return values.slice(from).filter(Boolean).length;
}

/**
 * 반드시 넣을 메뉴의 끼니 칸 조건. 점심만 메뉴는 점심 칸 수까지, 저녁만 메뉴는 저녁 칸 수까지,
 * 모두 합쳐 점심·저녁 칸 수까지 들어간다 (각 메뉴를 칸 하나에 놓는 짝짓기가 있는 조건).
 */
function fitsSlots(
  targets: readonly BalanceTarget[],
  lunchSlots: number,
  dinnerSlots: number,
): boolean {
  const lunchOnly = targets.filter((target) => !target.dinner).length;
  const dinnerOnly = targets.filter((target) => !target.lunch).length;
  return (
    lunchOnly <= lunchSlots &&
    dinnerOnly <= dinnerSlots &&
    targets.length <= lunchSlots + dinnerSlots
  );
}

/**
 * 하루의 조합을 (메뉴 이름 묶음, 규칙 5 비용)으로 모은 것. 점심·저녁을 맞바꾼 두 조합은 이름도 비용도 같아서
 * 칸(state)을 만들 때는 하나로 다루고, 마지막에 WeekGraph로 옮길 때 다시 나눈다.
 * 이름이 같아도 비용이 다르면(같은 이름의 점심용·저녁용 레시피가 따로 있을 때) 다른 묶음이다.
 */
type OptionGroup = {
  names: readonly string[];
  options: readonly number[];
  cost: Rule5Cost;
};

type ExpandResult =
  | {
      kind: "graph";
      graph: WeekGraph;
      cost: Rule5Cost;
      /** 어떤 한 주도 이보다 좋을 수 없는 비용 (하한). cost와 같으면 이 묶음의 길은 가장 좋은 길이다. */
      rootBound: Rule5Cost;
    }
  | { kind: "none" }
  | { kind: "too_many" };

type ExpandSpec = {
  days: readonly (readonly DayOption[])[];
  keptDays: readonly boolean[];
  shape: WeekShape;
  /** 반드시 넣을 메뉴 (그대로 둔 날의 메뉴 포함). */
  required: readonly BalanceTarget[];
  /** 최근 횟수가 같은 메뉴들 가운데 몇 개 이상 (없으면 없음). */
  quota?: Quota;
  /** 규칙 9 초과의 상한. null이면 규칙 9를 세지 않고, 칸에는 반드시 넣을 메뉴가 나왔는지(0·1)만 담는다. */
  maxRepeatExcess: number | null;
  /**
   * 좁혀 찾기: 날마다 (지금까지 비용 + 하한)이 낮은 칸을 이 수만큼만 남긴다. 빠르지만 가장 좋은 길을 놓칠 수 있다.
   * 생략하면 빠짐없이 찾는다.
   */
  beamWidth?: number;
  /** 좁혀 찾기에서 추정이 같은 칸끼리의 차례를 섞는 난수. 섞지 않으면 앞 번호 조합만 남아 특정 요일에 특정 메뉴가 몰린다. */
  random?: Random;
  /**
   * 이미 아는 한 주의 비용. 빠짐없이 찾을 때 (지금까지 비용 + 하한)이 이보다 나쁜 칸은 버린다.
   * 같은 칸은 남기므로 가장 좋은 길은 모두 남는다.
   */
  incumbent?: Rule5Cost;
};

const ZERO_COST: Rule5Cost = { missedDays: 0, distance: 0 };

function compareCost(a: Rule5Cost, b: Rule5Cost): number {
  if (a.missedDays !== b.missedDays) return a.missedDays - b.missedDays;
  return a.distance - b.distance;
}

function addCost(a: Rule5Cost, b: Rule5Cost): Rule5Cost {
  return {
    missedDays: a.missedDays + b.missedDays,
    distance: a.distance + b.distance,
  };
}

function groupOptions(options: readonly DayOption[]): OptionGroup[] {
  const groups = new Map<
    string,
    { names: string[]; options: number[]; cost: Rule5Cost }
  >();
  options.forEach((option, index) => {
    const names = menuNamesOf(option);
    const key = [
      ...[...names].sort(),
      option.cost.missedDays,
      option.cost.distance,
    ].join("\u0000");
    const known = groups.get(key);
    if (known === undefined) {
      groups.set(key, { names, options: [index], cost: option.cost });
    } else {
      known.options.push(index);
    }
  });
  return [...groups.values()];
}

/** 하루가 하루 판정을 받는 날인가: 점심·간식·저녁을 모두 새로 채우는 날. 그 밖의 날은 비용이 늘 0이다. */
function isJudgedDay(options: readonly DayOption[], kept: boolean): boolean {
  const [first] = options;
  return (
    !kept &&
    first !== undefined &&
    first.lunch !== null &&
    first.dinner !== null &&
    first.snacks.length > 0
  );
}

/** 한 주의 요일별 조합에서 한 번만 구해 두는 값. expandStates를 여러 번 불러도 다시 구하지 않는다. */
type Prepared = {
  groups: readonly (readonly OptionGroup[])[];
  /** compatible[요일][묶음] = 다음 날에 이어 붙일 수 있는 묶음 번호 (규칙 2). 일요일은 빈 배열. */
  compatible: readonly (readonly (readonly number[])[])[];
  /** groupProteins[요일][묶음] = 그 묶음 메뉴들의 분류 번호 (좁혀 찾기의 규칙 4 차례에만 씀). */
  groupProteins: readonly (readonly (readonly number[])[])[];
  proteinCount: number;
  judged: readonly boolean[];
  /** freeSlotsAfter[요일] = 그날 뒤 판정 받지 않는 날의 레시피 칸 수. */
  freeSlotsAfter: readonly number[];
  freeSlotsAtStart: number;
  lunchSlotsAfter: readonly number[];
  dinnerSlotsAfter: readonly number[];
  menuFloor: ReadonlyMap<string, Rule5Cost>;
};

const preparedCache = new WeakMap<
  readonly (readonly DayOption[])[],
  { keptDays: readonly boolean[]; prepared: Prepared }
>();

function prepare(
  days: readonly (readonly DayOption[])[],
  keptDays: readonly boolean[],
  shape: WeekShape,
): Prepared {
  const cached = preparedCache.get(days);
  if (cached !== undefined && cached.keptDays === keptDays) {
    return cached.prepared;
  }
  const lastDay = days.length - 1;
  const groups = days.map(groupOptions);
  // 규칙 2: 다음 날에 이어 붙일 수 있는 이름 묶음. 그대로 둔 이웃한 두 날 사이는 따지지 않는다
  const compatible = groups.map((dayGroups, day) =>
    day === lastDay
      ? []
      : dayGroups.map((group) =>
          groups[day + 1]
            .map((_, index) => index)
            .filter(
              (index) =>
                (keptDays[day] === true && keptDays[day + 1] === true) ||
                !groups[day + 1][index].names.some((name) =>
                  group.names.includes(name),
                ),
            ),
        ),
  );

  // 규칙 4 (좁혀 찾기의 차례에만 씀): 이름 묶음마다 분류 번호
  const proteinOrder: MainProtein[] = [];
  const proteinOf = (name: string): number => {
    for (const options of days) {
      for (const option of options) {
        for (const item of [option.lunch, option.dinner]) {
          if (
            item !== null &&
            item.name === name &&
            item.mainProtein !== null
          ) {
            const at = proteinOrder.indexOf(item.mainProtein);
            if (at >= 0) return at;
            proteinOrder.push(item.mainProtein);
            return proteinOrder.length - 1;
          }
        }
      }
    }
    return -1;
  };
  const nameProtein = new Map<string, number>();
  for (const dayGroups of groups) {
    for (const group of dayGroups) {
      for (const name of group.names) {
        if (!nameProtein.has(name)) nameProtein.set(name, proteinOf(name));
      }
    }
  }
  const groupProteins = groups.map((dayGroups) =>
    dayGroups.map((group) =>
      group.names
        .map((name) => nameProtein.get(name) ?? -1)
        .filter((index) => index >= 0),
    ),
  );

  // 하한에 쓰는 값
  const judged = days.map((options, day) =>
    isJudgedDay(options, keptDays[day] === true),
  );
  const freeSlotsFrom = (start: number) => {
    let free = 0;
    for (let later = start; later <= lastDay; later++) {
      if (judged[later] || keptDays[later] === true) continue;
      const first = days[later][0];
      if (first === undefined) continue;
      free += (first.lunch === null ? 0 : 1) + (first.dinner === null ? 0 : 1);
    }
    return free;
  };
  const freeSlotsAfter = days.map((_, day) => freeSlotsFrom(day + 1));
  const lunchSlotsAfter = days.map((_, day) =>
    countTrue(shape.fillsLunch, day + 1),
  );
  const dinnerSlotsAfter = days.map((_, day) =>
    countTrue(shape.fillsDinner, day + 1),
  );
  const menuFloor = new Map<string, Rule5Cost>();
  days.forEach((options, day) => {
    if (!judged[day]) return;
    for (const option of options) {
      for (const name of menuNamesOf(option)) {
        const known = menuFloor.get(name);
        if (known === undefined || compareCost(option.cost, known) < 0) {
          menuFloor.set(name, option.cost);
        }
      }
    }
  });

  const prepared: Prepared = {
    groups,
    compatible,
    groupProteins,
    proteinCount: proteinOrder.length,
    judged,
    freeSlotsAfter,
    freeSlotsAtStart: freeSlotsFrom(0),
    lunchSlotsAfter,
    dinnerSlotsAfter,
    menuFloor,
  };
  preparedCache.set(days, { keptDays, prepared });
  return prepared;
}

/**
 * 3·4번. 날마다 (이름 묶음, 횟수) 칸을 만들고, 일요일에 반드시 넣을 메뉴가 모두 나온 칸만 끝으로 인정한다.
 * 그다음 거꾸로 올라가며 규칙 5 비용이 가장 낮은 길만 남겨 WeekGraph로 돌려준다.
 *
 * 칸을 줄이는 하한: 아직 안 나온 반드시 넣을 메뉴는 어딘가에 놓여야 한다.
 * 판정 받지 않는 칸(외식 곁 칸, 일요일 치팅 곁 칸 등)에 놓으면 비용이 0이고, 판정 받는 날에 놓으면
 * 그날 비용은 "그 메뉴가 든 조합 가운데 가장 낮은 비용(menuFloor)" 이상이다. 판정 받는 날 하나에는 두 메뉴가 들어간다.
 * 그래서 menuFloor가 큰 메뉴부터 비용 0 칸에 넣고, 나머지를 큰 차례로 둘씩 묶어 묶음마다 큰 쪽을 더한 값이 하한이다.
 *
 * 칸마다 횟수 배열 전체를 다시 훑지 않도록, 규칙 9 초과·아직 안 나온 메뉴 수·하한에 쓰는 값은 넘어갈 때마다 고쳐 들고 다닌다.
 * 같은 칸을 찾는 열쇠는 횟수의 해시(Zobrist)이고, 해시가 같으면 횟수를 견줘 확인한다.
 */
function expandStates(spec: ExpandSpec): ExpandResult {
  const { days, keptDays, shape, required } = spec;
  const tracksRepeats = spec.maxRepeatExcess !== null;
  const maxExcess = spec.maxRepeatExcess ?? Number.POSITIVE_INFINITY;
  const lastDay = days.length - 1;

  const {
    groups,
    compatible,
    groupProteins,
    proteinCount,
    freeSlotsAfter,
    freeSlotsAtStart,
    lunchSlotsAfter,
    dinnerSlotsAfter,
    menuFloor,
  } = prepare(days, keptDays, shape);
  // 횟수를 세는 이름. 규칙 9를 셀 때는 나오는 모든 메뉴, 아니면 반드시 넣을 메뉴만
  const quota = spec.quota ?? { names: [], count: 0 };
  const trackedNames = tracksRepeats
    ? [...new Set(days.flatMap((options) => options.flatMap(menuNamesOf)))]
    : [...new Set([...required.map((target) => target.name), ...quota.names])];
  const nameIndex = new Map(trackedNames.map((name, index) => [name, index]));
  const requiredIndexes = required.map(
    (target) => nameIndex.get(target.name) ?? -1,
  );
  const quotaIndexes = new Set(
    quota.names
      .map((name) => nameIndex.get(name))
      .filter((index) => index !== undefined),
  );
  const groupIndexes = groups.map((dayGroups) =>
    dayGroups.map((group) =>
      group.names
        .map((name) => nameIndex.get(name))
        .filter((index) => index !== undefined),
    ),
  );
  // 반드시 넣을 메뉴 가운데 그대로 둔 날에 나오지 않는 것 (그대로 둔 날의 메뉴는 어차피 나온다)
  type CoverFact = {
    lunchOnly: boolean;
    dinnerOnly: boolean;
    floorBit: number;
  };
  const floors: Rule5Cost[] = [];
  const coverFacts = new Map<number, CoverFact>();
  required.forEach((target, index) => {
    if (shape.keptNames.has(target.name)) return;
    const floor = menuFloor.get(target.name);
    let floorBit = -1;
    // 하한에 쓰는 메뉴는 30개까지만 비트로 든다 (넘으면 그 메뉴는 하한에 넣지 않는다. 하한이 낮아질 뿐 맞다)
    if (
      floor !== undefined &&
      (floor.missedDays > 0 || floor.distance > 0) &&
      floors.length < 30
    ) {
      floorBit = floors.length;
      floors.push(floor);
    }
    coverFacts.set(requiredIndexes[index], {
      lunchOnly: !target.dinner,
      dinnerOnly: !target.lunch,
      floorBit,
    });
  });
  const boundCache = new Map<number, Rule5Cost>();
  const boundOf = (floorMask: number, freeSlots: number): Rule5Cost => {
    if (floorMask === 0) return ZERO_COST;
    const key = floorMask * 32 + freeSlots;
    const cached = boundCache.get(key);
    if (cached !== undefined) return cached;
    const missing = floors
      .filter((_, bit) => (floorMask & (1 << bit)) !== 0)
      .sort((a, b) => compareCost(b, a));
    let bound = ZERO_COST;
    for (let index = freeSlots; index < missing.length; index += 2) {
      bound = addCost(bound, missing[index]);
    }
    boundCache.set(key, bound);
    return bound;
  };

  // Zobrist 해시: (이름, 횟수)와 이름 묶음마다 정해 둔 난수. 시드가 고정이라 늘 같은 값이다.
  const hashRandom = createRandom(0x5eed);
  const maxCount = days.length * 2 + 1;
  const hashPart = () => Math.floor(hashRandom() * 2 ** 26);
  const zobristA = trackedNames.map(() =>
    Array.from({ length: maxCount + 1 }, hashPart),
  );
  const zobristB = trackedNames.map(() =>
    Array.from({ length: maxCount + 1 }, hashPart),
  );
  const groupA = groups.map((dayGroups) => dayGroups.map(hashPart));
  const groupB = groups.map((dayGroups) => dayGroups.map(hashPart));

  type Node = {
    group: number;
    counts: Uint8Array;
    hashA: number;
    hashB: number;
    excess: number;
    missing: number;
    /** 최근 횟수가 같은 메뉴들(quota) 가운데 이미 나온 수. */
    quotaCovered: number;
    lunchOnlyMissing: number;
    dinnerOnlyMissing: number;
    floorMask: number;
    proteins: Uint8Array;
    over: number;
    costSoFar: Rule5Cost;
    estimate: Rule5Cost;
    children: number[];
  };
  const layers: Node[][] = days.map(() => []);

  // 처음(월요일 앞)의 값
  let startMissing = 0;
  let startLunchOnly = 0;
  let startDinnerOnly = 0;
  let startMask = 0;
  for (const fact of coverFacts.values()) {
    startMissing += 1;
    if (fact.lunchOnly) startLunchOnly += 1;
    if (fact.dinnerOnly) startDinnerOnly += 1;
    if (fact.floorBit >= 0) startMask |= 1 << fact.floorBit;
  }
  const root: Node = {
    group: -1,
    counts: new Uint8Array(trackedNames.length),
    hashA: 0,
    hashB: 0,
    excess: 0,
    missing: startMissing,
    quotaCovered: 0,
    lunchOnlyMissing: startLunchOnly,
    dinnerOnlyMissing: startDinnerOnly,
    floorMask: startMask,
    proteins: new Uint8Array(proteinCount),
    over: 0,
    costSoFar: ZERO_COST,
    estimate: ZERO_COST,
    children: [],
  };
  const rootBound =
    root.lunchOnlyMissing > countTrue(shape.fillsLunch) ||
    root.dinnerOnlyMissing > countTrue(shape.fillsDinner) ||
    root.missing > countTrue(shape.fillsLunch) + countTrue(shape.fillsDinner)
      ? ZERO_COST
      : boundOf(root.floorMask, freeSlotsAtStart);

  let total = 0;
  let transitions = 0;
  const sameCounts = (a: Uint8Array, b: Uint8Array) => {
    for (let index = 0; index < a.length; index++) {
      if (a[index] !== b[index]) return false;
    }
    return true;
  };

  /** from에서 day의 이름 묶음 group으로 넘어간다. 받아들인 칸의 번호, 아니면 -1. */
  const step = (
    from: Node,
    day: number,
    group: number,
    keys: Map<number, number[]>,
  ): number => {
    let {
      hashA,
      hashB,
      excess,
      missing,
      quotaCovered,
      lunchOnlyMissing,
      dinnerOnlyMissing,
      floorMask,
    } = from;
    const indexes = groupIndexes[day][group];
    // 같은 이름이 한 묶음에 두 번 들 수 있어 바뀐 횟수를 따로 적는다
    const changedAt: number[] = [];
    const changedTo: number[] = [];
    for (const index of indexes) {
      const at = changedAt.indexOf(index);
      const before = at >= 0 ? changedTo[at] : from.counts[index];
      const after = tracksRepeats ? before + 1 : 1;
      if (after === before) continue;
      if (at >= 0) changedTo[at] = after;
      else {
        changedAt.push(index);
        changedTo.push(after);
      }
      hashA ^= zobristA[index][before] ^ zobristA[index][after];
      hashB ^= zobristB[index][before] ^ zobristB[index][after];
      if (after > MAX_PER_MENU) excess += 1;
      if (before === 0 && quotaIndexes.has(index)) quotaCovered += 1;
      if (before === 0) {
        const fact = coverFacts.get(index);
        if (fact !== undefined) {
          missing -= 1;
          if (fact.lunchOnly) lunchOnlyMissing -= 1;
          if (fact.dinnerOnly) dinnerOnlyMissing -= 1;
          if (fact.floorBit >= 0) floorMask &= ~(1 << fact.floorBit);
        }
      }
    }
    if (excess > maxExcess) return -1;
    const lunchSlots = lunchSlotsAfter[day];
    const dinnerSlots = dinnerSlotsAfter[day];
    if (
      lunchOnlyMissing > lunchSlots ||
      dinnerOnlyMissing > dinnerSlots ||
      missing + Math.max(0, quota.count - quotaCovered) >
        lunchSlots + dinnerSlots
    ) {
      return -1;
    }
    const costSoFar = addCost(from.costSoFar, groups[day][group].cost);
    const estimate = addCost(
      costSoFar,
      boundOf(floorMask, freeSlotsAfter[day]),
    );
    if (
      spec.incumbent !== undefined &&
      compareCost(estimate, spec.incumbent) > 0
    ) {
      return -1;
    }
    const keyA = hashA ^ groupA[day][group];
    const keyB = hashB ^ groupB[day][group];
    const key = keyA * 2 ** 26 + keyB;
    const candidates = keys.get(key);
    const counts = from.counts.slice();
    changedAt.forEach((index, at) => {
      counts[index] = changedTo[at];
    });
    if (candidates !== undefined) {
      for (const known of candidates) {
        const node = layers[day][known];
        if (node.group === group && sameCounts(node.counts, counts)) {
          if (compareCost(costSoFar, node.costSoFar) < 0) {
            node.costSoFar = costSoFar;
            node.estimate = estimate;
          }
          return known;
        }
      }
    }
    const proteins = from.proteins.slice();
    let over = from.over;
    for (const protein of groupProteins[day][group]) {
      proteins[protein] += 1;
      if (proteins[protein] > MAX_PER_PROTEIN) over += 1;
    }
    const index = layers[day].length;
    layers[day].push({
      group,
      counts,
      hashA,
      hashB,
      excess,
      missing,
      quotaCovered,
      lunchOnlyMissing,
      dinnerOnlyMissing,
      floorMask,
      proteins,
      over,
      costSoFar,
      estimate,
      children: [],
    });
    if (candidates === undefined) keys.set(key, [index]);
    else candidates.push(index);
    return index;
  };

  // 규칙 6 (좁혀 찾기의 차례에만 씀): 일요일에 가벼운 저녁 묶음이 있으면, 그 묶음을 아직 넣을 수 있는 칸을 앞에 둔다
  const lightGroups = groups[lastDay]
    .map((group, index) => ({ group, index }))
    .filter(({ group }) =>
      group.options.some((option) => {
        const dinner = days[lastDay][option].dinner;
        return dinner !== null && LIGHT_DINNER_NAMES.includes(dinner.name);
      }),
    );
  const sundaySlots =
    (shape.fillsLunch[lastDay] ? 1 : 0) + (shape.fillsDinner[lastDay] ? 1 : 0);
  const lightBlocked = (node: Node, day: number): number => {
    if (lightGroups.length === 0 || !tracksRepeats) return 0;
    const slotsBeforeSunday =
      lunchSlotsAfter[day] + dinnerSlotsAfter[day] - sundaySlots;
    const open = lightGroups.some(({ group, index }) => {
      if (day === lastDay - 1 && !compatible[day][node.group].includes(index)) {
        return false;
      }
      let covers = 0;
      for (const name of group.names) {
        const at = nameIndex.get(name);
        if (at === undefined) continue;
        if (node.counts[at] >= MAX_PER_MENU) return false;
        if (node.counts[at] === 0 && coverFacts.has(at)) covers += 1;
      }
      // 아직 안 나온 반드시 넣을 메뉴를 일요일 전 칸에 다 넣을 수 있어야 일요일을 가벼운 저녁으로 둘 수 있다
      const quotaNeed = Math.max(0, quota.count - node.quotaCovered);
      return node.missing + quotaNeed - covers <= slotsBeforeSunday;
    });
    return open ? 0 : 1;
  };

  // 좁혀 찾기: 추정이 낮은 칸만 남긴다. 추정이 같으면 규칙 4(분류마다 4번까지)를 이미 넘긴 칸, 그다음 일요일 가벼운 저녁(규칙 6)을
  // 넣을 수 없게 된 칸을 뒤로 보낸다 (규칙 4·6은 규칙 5 다음이라 추정보다 앞서지 않는다).
  // 일요일은 좁히지 않는다: 일요일 조합은 week-search.ts가 남은 길 안에서 고른다.
  const narrow = (day: number): Map<number, number> | null => {
    const width = spec.beamWidth;
    if (width === undefined || day === lastDay || layers[day].length <= width) {
      return null;
    }
    const numbered = layers[day].map((node, index) => ({
      node,
      index,
      blocked: lightBlocked(node, day),
    }));
    const mixed =
      spec.random === undefined ? numbered : shuffled(numbered, spec.random);
    const kept = mixed
      .sort(
        (a, b) =>
          compareCost(a.node.estimate, b.node.estimate) ||
          a.blocked - b.blocked ||
          a.node.over - b.node.over,
      )
      .slice(0, width);
    layers[day] = kept.map(({ node }) => node);
    return new Map(kept.map(({ index }, at) => [index, at]));
  };

  {
    const keys = new Map<number, number[]>();
    groups[0].forEach((_, group) => {
      step(root, 0, group, keys);
    });
    narrow(0);
    total += layers[0].length;
  }
  for (let day = 0; day < lastDay; day++) {
    const keys = new Map<number, number[]>();
    for (const node of layers[day]) {
      const next = compatible[day][node.group];
      transitions += next.length;
      if (spec.beamWidth === undefined && transitions > MAX_TRANSITIONS) {
        return { kind: "too_many" };
      }
      for (const group of next) {
        const placed = step(node, day + 1, group, keys);
        if (placed >= 0) node.children.push(placed);
      }
    }
    const renumbered = narrow(day + 1);
    if (renumbered !== null) {
      for (const node of layers[day]) {
        node.children = node.children
          .map((child) => renumbered.get(child))
          .filter((child) => child !== undefined);
      }
    }
    total += layers[day + 1].length;
    if (spec.beamWidth === undefined && total > MAX_STATES) {
      return { kind: "too_many" };
    }
    if (layers[day + 1].length === 0) return { kind: "none" };
  }

  // 일요일에 반드시 넣을 메뉴가 모두 나온 칸만 끝이 된다
  const coversAll = (node: Node) =>
    node.quotaCovered >= quota.count &&
    requiredIndexes.every((index) => index >= 0 && node.counts[index] > 0);

  // bestToEnd[요일][칸] = 그 칸부터 일요일까지의 가장 좋은 규칙 5 비용. 끝에 닿지 못하면 null.
  const bestToEnd: (Rule5Cost | null)[][] = days.map(() => []);
  const keptChildren: number[][][] = days.map(() => []);
  for (let day = lastDay; day >= 0; day--) {
    layers[day].forEach((node, index) => {
      const cost = groups[day][node.group].cost;
      if (day === lastDay) {
        bestToEnd[day][index] = coversAll(node) ? cost : null;
        keptChildren[day][index] = [];
        return;
      }
      let cheapest: Rule5Cost | null = null;
      for (const child of node.children) {
        const childCost = bestToEnd[day + 1][child];
        if (childCost === null) continue;
        if (cheapest === null || compareCost(childCost, cheapest) < 0) {
          cheapest = childCost;
        }
      }
      if (cheapest === null) {
        bestToEnd[day][index] = null;
        keptChildren[day][index] = [];
        return;
      }
      const best = cheapest;
      bestToEnd[day][index] = addCost(cost, best);
      keptChildren[day][index] = node.children.filter((child) => {
        const childCost = bestToEnd[day + 1][child];
        return childCost !== null && compareCost(childCost, best) === 0;
      });
    });
  }

  let weekCost: Rule5Cost | null = null;
  for (const cost of bestToEnd[0]) {
    if (cost === null) continue;
    if (weekCost === null || compareCost(cost, weekCost) < 0) weekCost = cost;
  }
  if (weekCost === null) return { kind: "none" };
  const cheapestWeek = weekCost;
  const startNodes = layers[0]
    .map((_, index) => index)
    .filter((index) => {
      const cost = bestToEnd[0][index];
      return cost !== null && compareCost(cost, cheapestWeek) === 0;
    });

  // 남은 길에 닿는 칸을 조합(점심·저녁 순서까지)마다 하나씩 WeekGraph의 칸으로 옮긴다
  const firstOptionIndex: Map<number, number>[] = days.map(() => new Map());
  const graphDays: DayOption[][] = days.map(() => []);
  const graphNext: number[][][] = days.map(() => []);
  const order: number[][] = days.map(() => []);
  const visit = (day: number, index: number) => {
    if (firstOptionIndex[day].has(index)) return;
    firstOptionIndex[day].set(index, graphDays[day].length);
    order[day].push(index);
    for (const option of groups[day][layers[day][index].group].options) {
      graphDays[day].push(days[day][option]);
    }
  };
  for (const index of startNodes) visit(0, index);
  for (let day = 0; day < lastDay; day++) {
    for (const index of order[day]) {
      for (const child of keptChildren[day][index]) visit(day + 1, child);
    }
  }
  const expand = (day: number, index: number): number[] => {
    const first = firstOptionIndex[day].get(index) ?? -1;
    const size = groups[day][layers[day][index].group].options.length;
    return Array.from({ length: size }, (_, offset) => first + offset);
  };
  for (let day = 0; day <= lastDay; day++) {
    for (const index of order[day]) {
      const next =
        day === lastDay
          ? []
          : keptChildren[day][index].flatMap((child) => expand(day + 1, child));
      for (const _ of expand(day, index)) graphNext[day].push(next);
    }
  }
  return {
    kind: "graph",
    graph: {
      days: graphDays,
      starts: startNodes.flatMap((index) => expand(0, index)),
      nextOptions: graphNext,
    },
    cost: cheapestWeek,
    rootBound,
  };
}

/** 좁혀 찾기에서 날마다 남길 칸의 수. */
const BEAM_WIDTH = 60;

/**
 * 빠짐없이 찾기가 한도를 넘었을 때 한 번 더 넓게 좁혀 찾는 칸의 수.
 * 시드 풀에 단백질 200 g(어느 날도 못 맞춤)을 넣은 경우, 60으로는 시드마다 규칙 5 비용이 달랐고 200부터 모두 가장 좋은 값과 같았다 (B3-82 측정).
 */
const WIDE_BEAM_WIDTH = 500;

/**
 * 좁혀 찾기로 먼저 한 주를 얻는다. 그 비용이 하한과 같으면 가장 좋은 길들이므로 그대로 쓴다
 * (기준을 맞추는 조합이 많은 풀에서는 비용 0인 길이 아주 많아, 빠짐없이 모으면 느리기만 하다).
 * 하한보다 나쁘면 그 비용을 기준으로 빠짐없이 찾아 더 좋은 길이 있는지 본다.
 * 빠짐없이 찾다 한도를 넘으면 더 넓게 좁혀 찾고, 두 좁혀 찾기 가운데 비용이 낮은 쪽을 쓴다
 * (규칙 10·9는 지키고 규칙 5가 가장 좋지 않을 수 있다. api-v3 20장 "정확하지 않을 수 있는 경우").
 */
function expandExactly(spec: ExpandSpec): ExpandResult {
  const beam = expandStates({ ...spec, beamWidth: BEAM_WIDTH });
  if (beam.kind === "graph" && compareCost(beam.cost, beam.rootBound) === 0) {
    return beam;
  }
  const exact = expandStates({
    ...spec,
    incumbent: beam.kind === "graph" ? beam.cost : undefined,
  });
  if (exact.kind !== "too_many") return exact;
  const wide = expandStates({ ...spec, beamWidth: WIDE_BEAM_WIDTH });
  if (beam.kind !== "graph") return wide.kind === "graph" ? wide : exact;
  if (wide.kind !== "graph") return beam;
  return compareCost(wide.cost, beam.cost) <= 0 ? wide : beam;
}

/** 반드시 넣을 메뉴를 모두 넣는 한 주가 규칙 1·2·3(과 그대로 둔 날)으로 있는가. */
function canCoverAll(
  days: readonly (readonly DayOption[])[],
  keptDays: readonly boolean[],
  shape: WeekShape,
  required: readonly BalanceTarget[],
  quota?: Quota,
): boolean {
  const spec: ExpandSpec = {
    days,
    keptDays,
    shape,
    required,
    quota,
    maxRepeatExcess: null,
  };
  if (expandStates({ ...spec, beamWidth: BEAM_WIDTH }).kind === "graph")
    return true;
  // 칸 수 한도를 넘으면 확인하지 못한 것이다. 넣을 수 있다고 보고 넘긴다 (buildBalancedWeek가 길이 없으면 줄인다).
  return expandStates(spec).kind !== "none";
}
/**
 * 2번 앞부분. 최근 횟수가 적은 무리부터 끼니 칸 수에 들어가는 만큼 담는다. 그대로 둔 날에 이미 나온 메뉴는 칸을 쓰지 않고 든다.
 * 한 무리(최근 횟수가 같은 메뉴들)를 다 담을 수 없으면 그 무리에서 몇 개 이상(quota)만 정하고, 어느 것인지는 뒤 규칙과 시드가 고른다.
 * 규칙 2·3까지 따지지 않으므로 모두 넣는 한 주가 없을 수 있다 (그때는 selectRequiredStepwise).
 */
function selectRequiredBySlots(
  shape: WeekShape,
  ordered: readonly RankedTarget[],
): { required: BalanceTarget[]; quota: Quota } {
  const lunchSlots = countTrue(shape.fillsLunch);
  const dinnerSlots = countTrue(shape.fillsDinner);
  const required: BalanceTarget[] = ordered.filter((target) =>
    shape.keptNames.has(target.name),
  );
  const rest = ordered.filter((target) => !shape.keptNames.has(target.name));
  const placed: BalanceTarget[] = [];
  let at = 0;
  while (at < rest.length) {
    const recent = rest[at].recent;
    const tier = rest.filter((target) => target.recent === recent);
    at += tier.length;
    if (fitsSlots([...placed, ...tier], lunchSlots, dinnerSlots)) {
      placed.push(...tier);
      continue;
    }
    // 이 무리는 다 들어가지 않는다: 들어가는 만큼(줄 차례로 담아 본 수)만 정한다
    const fitting: BalanceTarget[] = [];
    for (const target of tier) {
      if (fitsSlots([...placed, ...fitting, target], lunchSlots, dinnerSlots)) {
        fitting.push(target);
      }
    }
    return {
      required: [...required, ...placed],
      quota: {
        names: tier.map((target) => target.name),
        count: fitting.length,
      },
    };
  }
  return { required: [...required, ...placed], quota: { names: [], count: 0 } };
}

/**
 * 2번 뒷부분. 칸 수로는 들어가도 규칙 2·3 때문에 모두 넣는 한 주가 없을 때, 줄의 앞에서부터 하나씩 "넣어도 한 주가 있는가"를 확인하며 담는다.
 * 그래서 앞의 메뉴 하나를 넣으려고 뒤의 여러 개를 포기하는 쪽을 고른다 ("덜 나온 메뉴부터").
 */
function selectRequiredStepwise(
  days: readonly (readonly DayOption[])[],
  keptDays: readonly boolean[],
  shape: WeekShape,
  ordered: readonly BalanceTarget[],
): BalanceTarget[] {
  const lunchSlots = countTrue(shape.fillsLunch);
  const dinnerSlots = countTrue(shape.fillsDinner);
  const free = ordered.filter((target) => shape.keptNames.has(target.name));
  const chosen: BalanceTarget[] = [];
  for (const target of ordered) {
    if (shape.keptNames.has(target.name)) continue;
    const candidate = [...chosen, target];
    if (!fitsSlots(candidate, lunchSlots, dinnerSlots)) continue;
    if (canCoverAll(days, keptDays, shape, [...free, ...candidate])) {
      chosen.push(target);
    }
  }
  return [...free, ...chosen];
}

/** 규칙 9 초과가 적어도 얼마일지 (week-search.ts minimumRepeatExcess와 같은 셈). 이보다 작은 상한은 해 보지 않는다. */
function minimumRepeatExcess(days: readonly (readonly DayOption[])[]): number {
  const bound = (meal: "lunch" | "dinner") => {
    const names = new Set<string>();
    let filled = 0;
    for (const options of days) {
      for (const option of options) {
        const recipe = option[meal];
        if (recipe !== null) names.add(recipe.name);
      }
      if (options[0]?.[meal] != null) filled += 1;
    }
    return Math.max(0, filled - MAX_PER_MENU * names.size);
  };
  return Math.max(bound("lunch"), bound("dinner"));
}

export type BalancedWeek = {
  graph: WeekGraph;
  /** 반드시 넣은 메뉴 이름 (그대로 둔 날의 메뉴 포함). */
  requiredNames: readonly string[];
  /**
   * 규칙 9를 이 묶음에서 이미 맞췄는가. true면 남은 길은 모두 규칙 9 초과가 같고 가장 적다.
   * false면(칸 수 한도를 넘어 규칙 9를 세지 못함) week-search.ts가 규칙 9를 맞춘다.
   */
  repeatsSettled: boolean;
};

/**
 * 규칙 10·9·5를 맞춘 길들의 묶음을 만든다.
 * days는 앞뒤 주 경계(규칙 2)를 걸러 낸 요일별 조합이다 (buildWeekGraph가 돌려준 graph.days).
 * 규칙 1·2·3을 지키는 한 주가 있다는 것은 넘긴 쪽이 이미 확인했다.
 */
export function buildBalancedWeek(
  days: readonly (readonly DayOption[])[],
  keptDays: readonly boolean[],
  ordered: readonly RankedTarget[],
  random: Random,
): BalancedWeek {
  const shape = shapeOf(days, keptDays);
  const recipeSlots = days.reduce(
    (sum, options) =>
      sum +
      (options[0]?.lunch != null ? 1 : 0) +
      (options[0]?.dinner != null ? 1 : 0),
    0,
  );
  // 규칙 9 초과의 상한을 하한부터 올리며 처음으로 한 주가 생기는 값을 쓴다
  const settle = (
    required: readonly BalanceTarget[],
    quota: Quota | undefined,
  ): BalancedWeek | null => {
    for (
      let maxRepeatExcess = minimumRepeatExcess(days);
      maxRepeatExcess <= recipeSlots;
      maxRepeatExcess++
    ) {
      const result = expandExactly({
        days,
        keptDays,
        shape,
        required,
        quota,
        maxRepeatExcess,
        random,
      });
      if (result.kind === "graph") {
        return {
          graph: result.graph,
          requiredNames: required.map((target) => target.name),
          repeatsSettled: true,
        };
      }
      if (result.kind === "too_many") return null;
    }
    return null;
  };

  const bySlots = selectRequiredBySlots(shape, ordered);
  let required = bySlots.required;
  let quota: Quota | undefined = bySlots.quota;
  const settled = settle(required, quota);
  if (settled !== null) return settled;
  if (!canCoverAll(days, keptDays, shape, required, quota)) {
    required = selectRequiredStepwise(days, keptDays, shape, ordered);
    quota = undefined;
    const retried = settle(required, quota);
    if (retried !== null) return retried;
  }

  // 규칙 9를 세지 않고 다시 만든다. 그래도 칸 수 한도를 넘으면 반드시 넣을 메뉴 없이(바뀌기 전 생성과 같은 묶음) 만든다
  for (const fallbackRequired of [required, []]) {
    const fallback = expandExactly({
      days,
      keptDays,
      shape,
      required: fallbackRequired,
      quota: fallbackRequired.length === 0 ? undefined : quota,
      maxRepeatExcess: null,
      random,
    });
    if (fallback.kind === "graph") {
      return {
        graph: fallback.graph,
        requiredNames: fallbackRequired.map((target) => target.name),
        repeatsSettled: false,
      };
    }
  }
  // 반드시 넣을 메뉴가 없으면 칸은 (요일, 조합) 하나씩이라 한도에 닿지 않고, 규칙 1·2·3을 지키는 한 주는 넘긴 쪽이 확인했다
  throw new Error("규칙 1·2·3을 지키는 한 주가 없다");
}
