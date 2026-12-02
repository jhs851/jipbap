import { describe, expect, it } from "vitest";
import { weekDates } from "./date.ts";
import { buildDayOptions, type DayOption } from "./day-options.ts";
import { generateWeekPlan } from "./generate-week-plan.ts";
import type { FixedMeal, MealRef } from "./plan.ts";
import {
  LIGHT_DINNER_NAMES,
  MAIN_PROTEINS,
  type MainProtein,
  type PoolRecipe,
} from "./recipe.ts";
import type { Settings, Weekday } from "./settings.ts";
import { WEEKDAYS } from "./settings.ts";
import { findSwapCandidates } from "./swap-candidates.ts";
import { buildPlan } from "./testing/build-plan.ts";
import {
  DEFAULT_INPUT,
  DEFAULT_SETTINGS,
  type GeneratedWeek,
  generateRepeatedly,
  NO_BOUNDARY,
  SEEDS,
  WEEK_START,
} from "./testing/generation-fixtures.ts";
import {
  countRepeatExcess,
  countWeekMenus,
  countWeekProteins,
  dayOf,
  findOverusedMenus,
  findRepeatedMenus,
  findSameProteinDays,
  findWrongSlotMeals,
  type ReadDay,
  readWeek,
} from "./testing/read-week.ts";
import {
  keepOnly,
  LEGACY_SEED_POOL,
  SEED_POOL,
  seedRecipe,
} from "./testing/seed-pool.ts";
import { buildWeekGraph } from "./week-graph.ts";
import { layoutWeek } from "./week-layout.ts";

// B-24 규칙 9: 한 주 안에서 같은 메뉴는 점심·저녁을 합쳐 2번까지 (메뉴 이름 기준, 간식 제외).
// 되도록 지키는 규칙이고 우선순위는 맨 마지막이다 (5 > 4 > 6 > 9). 교체 후보에는 적용하지 않는다.
// 10번(v1 docs/api.md, 지금 docs/archive/api.md에 적혀 있다)은 문서 검사였고 v1 문서를 archive로 옮기며 뺐다 (v2 회고 클린업).

const DATES = weekDates(WEEK_START);
const SUNDAY = DATES[6];
const CHEAT: MealRef = { date: SUNDAY, slot: "lunch" };

/** 치팅 칸(일요일 점심)을 뺀 점심·저녁 13칸. */
const FILLABLE_MEALS: readonly MealRef[] = DATES.flatMap((date) =>
  (["lunch", "dinner"] as const)
    .map((slot) => ({ date, slot }))
    .filter((meal) => !(meal.date === CHEAT.date && meal.slot === CHEAT.slot)),
);

function outAt(meals: readonly MealRef[], kind: FixedMeal["kind"]) {
  return meals.map((meal): FixedMeal => ({ ...meal, kind }));
}

/** 13칸 가운데 몇 칸을 외식·스킵으로 두는 입력. 칸 수마다 하나씩, 여러 요일에 흩어 둔다. */
const SEVERAL_OUT: readonly (readonly FixedMeal[])[] = [
  [
    ...outAt([FILLABLE_MEALS[0]], "eat_out"),
    ...outAt([FILLABLE_MEALS[7]], "skip"),
  ],
  outAt([FILLABLE_MEALS[1], FILLABLE_MEALS[4], FILLABLE_MEALS[12]], "eat_out"),
  [
    ...outAt([FILLABLE_MEALS[2], FILLABLE_MEALS[3]], "eat_out"),
    ...outAt([FILLABLE_MEALS[8], FILLABLE_MEALS[11]], "skip"),
  ],
  outAt(
    [
      FILLABLE_MEALS[0],
      FILLABLE_MEALS[3],
      FILLABLE_MEALS[6],
      FILLABLE_MEALS[9],
      FILLABLE_MEALS[12],
    ],
    "skip",
  ),
];

const defaultWeeks = generateRepeatedly();

const ONE_OUT = FILLABLE_MEALS.map((meal) => outAt([meal], "eat_out"));
/** 3번과 4번이 함께 쓰는 생성 결과. 외식·스킵 입력마다 생성 반복 검사를 한 번만 한다. */
const outWeeks = [...ONE_OUT, ...SEVERAL_OUT].map((fixedMeals) => ({
  fixedMeals,
  results: generateRepeatedly({ fixedMeals }),
}));

/** B-06~B-11의 조건 (규칙 1·2·3·4·5·6·7, 치팅 고정). 기본 풀과 기본 설정 기준이다. */
function expectOtherRulesKept(
  result: GeneratedWeek,
  fixedMeals: readonly FixedMeal[],
) {
  const week = readWeek(result.plan, SEED_POOL);
  expect(findWrongSlotMeals(week), "규칙 1").toEqual([]);
  expect(findRepeatedMenus(week), "규칙 2").toEqual([]);
  expect(findSameProteinDays(week), "규칙 3").toEqual([]);
  const proteins = countWeekProteins(week);
  for (const protein of MAIN_PROTEINS) {
    expect(proteins[protein], `규칙 4 ${protein}`).toBeGreaterThanOrEqual(1);
    expect(proteins[protein], `규칙 4 ${protein}`).toBeLessThanOrEqual(4);
  }
  expect(result.missedDays, "규칙 5").toEqual([]);
  expect(dayOf(week, "sun").lunch.kind, "치팅 고정").toBe("cheat");
  const sundayDinner = dayOf(week, "sun").dinner;
  if (sundayDinner.kind === "recipe") {
    expect(LIGHT_DINNER_NAMES, "규칙 6").toContain(sundayDinner.recipe?.name);
  }
  for (const fixed of fixedMeals) {
    expect(result.plan.items, "규칙 7").toContainEqual({
      ...fixed,
      recipeId: null,
    });
  }
  const recipeMeals = result.plan.items.filter(
    (item) => item.kind === "recipe",
  );
  expect(recipeMeals.length).toBe(21 - 1 - fixedMeals.length);
}

describe("B-24 1번 [규칙 9]: 같은 메뉴는 점심·저녁을 합쳐 한 주에 2번까지", () => {
  it("생성 반복 검사: 100개 식단 어디에도 3번 이상 나온 메뉴 이름이 없다", () => {
    for (const { plan } of defaultWeeks) {
      expect(findOverusedMenus(readWeek(plan, SEED_POOL))).toEqual([]);
    }
  });

  it('점심과 저녁에 같은 이름이 있는 메뉴("돼지 목살 구이 + 밥" 등)는 끼니를 가리지 않고 합쳐 센다', () => {
    const sharedNames = [
      "돼지 목살 구이 + 밥",
      "차돌박이 숙주볶음 + 밥",
      "소고기 등심 + 밥",
    ];
    for (const name of sharedNames) {
      // 시드 풀에 두 끼니 모두 있는 이름인지 먼저 확인한다.
      expect(seedRecipe("lunch", name).name).toBe(name);
      expect(seedRecipe("dinner", name).name).toBe(name);
    }
    let usedInBothMeals = 0;
    for (const { plan } of defaultWeeks) {
      const week = readWeek(plan, SEED_POOL);
      for (const name of sharedNames) {
        const lunches = week.filter((day) => day.lunch.recipe?.name === name);
        const dinners = week.filter((day) => day.dinner.recipe?.name === name);
        if (lunches.length > 0 && dinners.length > 0) usedInBothMeals += 1;
        expect(lunches.length + dinners.length, name).toBeLessThanOrEqual(2);
      }
    }
    // 점심·저녁에 함께 나오는 경우가 실제로 있어야 "합쳐 센다"를 검사한 셈이다.
    expect(usedInBothMeals).toBeGreaterThan(0);
  });
});

describe("B-24 2번 [규칙 9]: 간식은 세지 않는다", () => {
  it("생성 반복 검사: 같은 간식이 한 주에 3번 이상 나오는 식단이 있고, 그래도 위반으로 세지 않는다", () => {
    let snackRepeatedThrice = 0;
    for (const { plan } of defaultWeeks) {
      const week = readWeek(plan, SEED_POOL);
      const snacks = new Map<string, number>();
      for (const day of week) {
        const name = day.snack.recipe?.name;
        if (name !== undefined) snacks.set(name, (snacks.get(name) ?? 0) + 1);
      }
      if ([...snacks.values()].some((count) => count >= 3)) {
        snackRepeatedThrice += 1;
      }
      for (const name of snacks.keys()) {
        expect(countWeekMenus(week).has(name)).toBe(false);
      }
    }
    expect(snackRepeatedThrice).toBeGreaterThan(0);
  });
});

describe("B-24 3번 [규칙 9]: 외식·스킵 칸이 있어도 지킨다", () => {
  it("생성 반복 검사: 13칸 각각에 외식 1칸을 둔 13가지 입력과 외식·스킵을 2~5칸 둔 4가지 입력 모두에서 3번 이상 나오는 메뉴가 없다", () => {
    expect(outWeeks.map(({ fixedMeals }) => fixedMeals.length)).toEqual([
      ...ONE_OUT.map(() => 1),
      2,
      3,
      4,
      5,
    ]);
    for (const { fixedMeals, results } of outWeeks) {
      const label = fixedMeals
        .map((meal) => `${meal.date} ${meal.slot}`)
        .join(", ");
      for (const result of results) {
        const week = readWeek(result.plan, SEED_POOL);
        expect(findOverusedMenus(week), label).toEqual([]);
      }
    }
  });
});

describe("B-24 4번: 규칙 9를 더해도 B-06~B-11의 조건은 그대로다", () => {
  it("1번의 생성 결과 100개가 규칙 1·2·3·4·5·6·7과 치팅 고정을 지킨다", () => {
    for (const result of defaultWeeks) expectOtherRulesKept(result, []);
  });

  it("3번의 생성 결과(외식 1칸 13가지, 2~5칸 4가지)가 같은 조건을 지킨다", () => {
    for (const { fixedMeals, results } of outWeeks) {
      for (const result of results) expectOtherRulesKept(result, fixedMeals);
    }
  });
});

// 규칙 5와 부딪히는 기준. 시드 풀로 기준을 맞추는 날의 조합이 적어 같은 메뉴를 3번 넘게 써야 한다.
const CONFLICTING: Record<string, Settings> = {
  "단백질 185 g": { ...DEFAULT_SETTINGS, dailyProteinG: 185 },
  "칼로리 1,950 kcal": { ...DEFAULT_SETTINGS, dailyKcal: 1950 },
};

/** 규칙 5가 없는 한 주의 하루 비용을 생성 코드와 따로 센다: 그 날 기준을 맞추는 조합이 하나라도 있는지. */
function daysThatCanMeet(settings: Settings): number {
  const layout = layoutWeek(WEEK_START, settings, []);
  return layout.filter((day) =>
    buildDayOptions(day, SEED_POOL, settings).some(
      (option) => option.cost.missedDays === 0,
    ),
  ).length;
}

describe("B-24 5번: 규칙 5와 부딪히면 규칙 5를 지키고 규칙 9를 양보한다", () => {
  for (const [label, settings] of Object.entries(CONFLICTING)) {
    it(`${label}: 생성 반복 검사에서 거절 없이 21칸이 채워지고, 규칙 5는 하루도 못 맞춘 날이 없다`, () => {
      // 이 기준에서도 7일 모두 기준을 맞출 수 있는 조합이 있다. 그래서 규칙 9가 없을 때의 결과도 "못 맞춘 날 0"이고,
      // 그보다 나빠지지 않았다는 것은 못 맞춘 날이 0이고 벗어난 정도도 0이라는 뜻이다.
      expect(daysThatCanMeet(settings)).toBe(7);
      let yielded = 0;
      for (const result of generateRepeatedly({ settings })) {
        expect(result.plan.items).toHaveLength(21);
        expect(result.missedDays).toEqual([]);
        for (const day of result.days) {
          expect(day.verdict.status).not.toBe("missed");
        }
        if (findOverusedMenus(readWeek(result.plan, SEED_POOL)).length > 0) {
          yielded += 1;
        }
      }
      // 이 기준에서는 실제로 3번 이상 나오는 메뉴가 생긴다 (규칙 5 > 규칙 9).
      expect(yielded).toBeGreaterThan(0);
    });
  }
});

type WeekScore = {
  /** 규칙 4를 어긴 정도: 4회를 넘긴 횟수의 합 + 한 번도 안 나온 분류의 수. */
  balance: number;
  /** 일요일 저녁이 가벼운 메뉴가 아니면 1. */
  heavySunday: number;
  /** 규칙 9를 넘긴 정도. */
  repeatExcess: number;
};

function scoreWeek(
  week: readonly ReadDay[],
  poolProteins: readonly MainProtein[],
): WeekScore {
  const counts = countWeekProteins(week);
  const balance = poolProteins.reduce(
    (sum, protein) =>
      sum + Math.max(0, counts[protein] - 4) + (counts[protein] === 0 ? 1 : 0),
    0,
  );
  const sunday = dayOf(week, "sun").dinner.recipe;
  const heavySunday =
    sunday !== null && !LIGHT_DINNER_NAMES.includes(sunday.name) ? 1 : 0;
  return { balance, heavySunday, repeatExcess: countRepeatExcess(week) };
}

function compareScores(a: WeekScore, b: WeekScore): number {
  return (
    a.balance - b.balance ||
    a.heavySunday - b.heavySunday ||
    a.repeatExcess - b.repeatExcess
  );
}

function asReadWeek(options: readonly DayOption[]): ReadDay[] {
  return options.map((option, index) => ({
    date: DATES[index],
    weekday: WEEKDAYS[index] as Weekday,
    lunch: {
      kind: option.lunch === null ? "cheat" : "recipe",
      recipe: option.lunch,
    },
    snack: { kind: "recipe", recipe: null },
    dinner: {
      kind: option.dinner === null ? "cheat" : "recipe",
      recipe: option.dinner,
    },
  }));
}

/**
 * 규칙 1·2·3·7을 지키고 규칙 5를 가장 잘 지키는 한 주를 전부 늘어놓고, 그 가운데 가장 좋은 점수를 구한다.
 * 점수는 규칙 4 → 규칙 6 → 규칙 9 순서로 비교한다. 생성 코드의 탐색을 쓰지 않고 길을 하나하나 다 센다.
 */
function bestScoreByBruteForce(
  settings: Settings,
  pool: readonly PoolRecipe[],
): WeekScore {
  const layout = layoutWeek(WEEK_START, settings, []);
  const graph = buildWeekGraph(
    layout.map((day) => buildDayOptions(day, pool, settings)),
    NO_BOUNDARY,
  );
  if (graph === null) throw new Error("규칙을 지키는 한 주가 없다");
  const poolProteins = MAIN_PROTEINS.filter((protein) =>
    pool.some((recipe) => recipe.isActive && recipe.mainProtein === protein),
  );

  let best: WeekScore | null = null;
  let paths = 0;
  const walk = (day: number, option: number, chosen: DayOption[]) => {
    const next = [...chosen, graph.days[day][option]];
    if (day === graph.days.length - 1) {
      paths += 1;
      const score = scoreWeek(asReadWeek(next), poolProteins);
      if (best === null || compareScores(score, best) < 0) best = score;
      return;
    }
    for (const following of graph.nextOptions[day][option]) {
      walk(day + 1, following, next);
    }
  };
  for (const start of graph.starts) walk(0, start, []);
  // 다 셀 수 있는 크기인지 확인한다 (시드 풀에서 수백 개).
  expect(paths).toBeLessThan(10_000);
  if (best === null) throw new Error("길이 없다");
  return best;
}

describe("B-24 6번: 상한을 지킬 수 없으면 앞 규칙을 같은 수준으로 지키는 식단 가운데 반복이 가장 적은 식단", () => {
  for (const [label, settings] of Object.entries(CONFLICTING)) {
    it(`${label}: 생성 반복 검사의 100개가 모두, 다 늘어놓고 고른 가장 좋은 식단과 같은 점수다`, () => {
      // 옮기기 전(v3 C-3 전) 시드 풀로 본다. 옮긴 풀은 하루 조합이 늘어 다 늘어놓기(bestScoreByBruteForce의 크기 한도 10,000)를
      // 넘는다 (2026-12-02 be 확인: 단백질 185 g 1,486,080, 칼로리 1,950 kcal 12,800).
      const best = bestScoreByBruteForce(settings, LEGACY_SEED_POOL);
      // 규칙 9를 실제로 양보해야 하는 경우인지 확인한다.
      expect(best.repeatExcess).toBeGreaterThan(0);
      for (const { plan } of generateRepeatedly({
        settings,
        recipes: LEGACY_SEED_POOL,
      })) {
        const score = scoreWeek(
          readWeek(plan, LEGACY_SEED_POOL),
          MAIN_PROTEINS,
        );
        expect(score).toEqual(best);
      }
    });
  }
});

const THREE_DINNERS = keepOnly(
  SEED_POOL,
  "dinner",
  "연어 구이 + 밥",
  "대구 구이 + 밥",
  "닭가슴살 스테이크 + 밥",
);

describe("B-24 7번: 저녁 레시피가 3개뿐이어도 거절하지 않는다", () => {
  it("생성 반복 검사: 21칸이 채워지고, 저녁 7칸에 3개를 쓰므로 반복은 꼭 필요한 만큼(2번을 넘긴 것 1번)만 나온다", () => {
    for (const { plan } of generateRepeatedly({ recipes: THREE_DINNERS })) {
      expect(plan.items).toHaveLength(21);
      const week = readWeek(plan, THREE_DINNERS);
      expect(week.every((day) => day.dinner.recipe !== null)).toBe(true);
      expect(findOverusedMenus(week)).toHaveLength(1);
      expect(countRepeatExcess(week)).toBe(1);
    }
  });
});

describe("B-24 8번: 상한이 양보돼도 표시하지 않고 missedDays에 영향이 없다", () => {
  const yieldedInputs = [
    { recipes: THREE_DINNERS },
    { settings: CONFLICTING["단백질 185 g"] },
  ];

  it("결과에는 ok, plan, days, missedDays만 있다 (양보를 알리는 항목이 없다)", () => {
    for (const overrides of yieldedInputs) {
      const result = generateWeekPlan({
        ...DEFAULT_INPUT,
        ...overrides,
        seed: 1,
      });
      expect(Object.keys(result).sort()).toEqual(
        ["days", "missedDays", "ok", "plan"].sort(),
      );
    }
  });

  it("생성 반복 검사: 양보된 식단의 missedDays는 비어 있고, 하루 판정에 반복을 이유로 든 날이 없다", () => {
    for (const overrides of yieldedInputs) {
      for (const result of generateRepeatedly(overrides)) {
        expect(result.missedDays).toEqual([]);
        for (const day of result.days) {
          expect(day.verdict.reasons).toEqual([]);
        }
      }
    }
  });
});

describe("B-24 9번 [규칙 8]: 교체 후보에는 규칙 9를 적용하지 않는다", () => {
  it('"소고기 등심 + 밥"이 이미 2번 든 식단에서 다른 칸의 후보에 "소고기 등심 + 밥"이 나온다', () => {
    const plan = buildPlan(WEEK_START, {
      mon: ["소고기 등심 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
      tue: [
        "소고기 안심 + 밥",
        "셰이크 2스쿱 + 사과",
        "닭가슴살 스테이크 + 밥",
      ],
      wed: ["오징어볶음 + 밥", "셰이크 2스쿱 + 바나나", "돼지 목살 구이 + 밥"],
      thu: [
        "차돌박이 숙주볶음 + 밥",
        "셰이크 2스쿱 + 바나나",
        "대구 구이 + 밥",
      ],
      fri: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "소고기 등심 + 밥"],
      sat: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
      sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
    });
    const week = readWeek(plan, SEED_POOL);
    expect(countWeekMenus(week).get("소고기 등심 + 밥")).toBe(2);

    // 수요일 점심: 전날·다음 날에 등심이 없고(규칙 2), 저녁이 돼지라 소와 겹치지 않는다(규칙 3).
    const result = findSwapCandidates({
      plan,
      target: { date: DATES[2], slot: "lunch" },
      recipes: SEED_POOL,
      standard: DEFAULT_SETTINGS,
      boundary: NO_BOUNDARY,
    });
    if (!result.ok) throw new Error(result.reason);
    const sirloin = seedRecipe("lunch", "소고기 등심 + 밥");
    expect(result.candidates.map((candidate) => candidate.recipeId)).toContain(
      sirloin.id,
    );
  });
});

describe("B-24: 같은 입력과 같은 난수 시드면 같은 식단이다", () => {
  it("규칙 9를 양보하는 입력에서도 두 번 만든 결과가 같다", () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const input = { ...DEFAULT_INPUT, recipes: THREE_DINNERS, seed };
      expect(generateWeekPlan(input)).toEqual(generateWeekPlan(input));
    }
  });
});
