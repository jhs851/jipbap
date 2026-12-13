import { describe, expect, it } from "vitest";
import { weekDates } from "./date.ts";
import { buildDayOptions } from "./day-options.ts";
import { distanceFromStandard } from "./day-verdict.ts";
import { generateWeekPlan } from "./generate-week-plan.ts";
import type { FixedMeal, MealRef } from "./plan.ts";
import {
  LIGHT_DINNER_NAMES,
  MAIN_PROTEINS,
  type PoolRecipe,
} from "./recipe.ts";
import type { Settings } from "./settings.ts";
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
  readWeek,
} from "./testing/read-week.ts";
import {
  keepOnly,
  LEGACY_SEED_POOL,
  SEED_POOL,
  seedRecipe,
} from "./testing/seed-pool.ts";
import { layoutWeek } from "./week-layout.ts";

// B-24 규칙 9: 한 주 안에서 같은 메뉴는 점심·저녁을 합쳐 2번까지 (메뉴 이름 기준, 간식 제외).
// 되도록 지키는 규칙이고 교체 후보에는 적용하지 않는다.
// 우선순위는 처음 5 > 4 > 6 > 9였고, B3-82(decisions 462행)에서 10 > 9 > 5 > 4 > 6 > 평가로 바뀌었다.
// 그래서 5·6번은 "규칙 5를 지키고 규칙 9를 양보"에서 "규칙 9를 지키고 규칙 5를 양보"로 고쳤다.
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
    // B3-82: 시드 풀의 해산물 메뉴는 이름으로 5개라 칸이 12개 이상이면 규칙 10(규칙 4보다 앞)이 해산물 5회를 강제한다.
    expect(proteins[protein], `규칙 4 ${protein}`).toBeLessThanOrEqual(
      protein === "seafood" ? 5 : 4,
    );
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
function daysThatCanMeet(
  settings: Settings,
  pool: readonly PoolRecipe[] = SEED_POOL,
): number {
  const layout = layoutWeek(WEEK_START, settings, []);
  return layout.filter((day) =>
    buildDayOptions(day, pool, settings).some(
      (option) => option.cost.missedDays === 0,
    ),
  ).length;
}

describe("B-24 5번: 규칙 5와 부딪히면 규칙 9를 지키고 규칙 5를 양보한다 (B3-82로 뒤집힘)", () => {
  for (const [label, settings] of Object.entries(CONFLICTING)) {
    it(`${label}: 생성 반복 검사에서 거절 없이 21칸이 채워지고, 3번 이상 나오는 메뉴가 없으며, 못 맞춘 날은 기준 벗어남으로 표시된다`, () => {
      // 이 기준에서도 7일 모두 기준을 맞출 수 있는 조합이 있다 (규칙 9를 양보하면 못 맞춘 날 0인 식단이 있다).
      expect(daysThatCanMeet(settings)).toBe(7);
      const missedCounts = new Set<number>();
      for (const result of generateRepeatedly({ settings })) {
        expect(result.plan.items).toHaveLength(21);
        expect(findOverusedMenus(readWeek(result.plan, SEED_POOL))).toEqual([]);
        expect(result.missedDays.length).toBeGreaterThan(0);
        missedCounts.add(result.missedDays.length);
      }
      // 규칙 9를 지키는 식단들 가운데 못 맞춘 날이 가장 적은 식단이라 시드마다 같다.
      expect(missedCounts.size).toBe(1);
    });
  }
});

describe("B-24 6번: 상한을 지킬 수 있으면 규칙 5를 양보해서라도 지키고, 규칙 5는 그 안에서 가장 가깝게 한다 (B3-82로 뒤집힘)", () => {
  // B3-82 전에는 규칙 5를 가장 잘 지키는 길들을 다 늘어놓고 규칙 4 → 6 → 9 순서로 가장 좋은 점수와 비교했다.
  // 지금은 규칙 9가 규칙 5보다 앞서 늘어놓을 길이 규칙 1·2·3을 지키는 모든 길이 되어 다 셀 수 없다.
  // "규칙 10·9를 지키는 모든 식단을 다 세어 구한 최소 규칙 5 비용과 같다"는 작은 풀로 generate-week-plan.b3-82.test.ts 4번이 확인한다.
  for (const [label, settings] of Object.entries(CONFLICTING)) {
    it(`${label}: 옮기기 전 시드 풀에서 생성 반복 검사의 100개가 모두 반복 초과 0이고, 벗어난 날 수와 벗어난 정도의 합이 같다`, () => {
      expect(daysThatCanMeet(settings, LEGACY_SEED_POOL)).toBe(7);
      const costs = new Set<string>();
      for (const result of generateRepeatedly({
        settings,
        recipes: LEGACY_SEED_POOL,
      })) {
        expect(countRepeatExcess(readWeek(result.plan, LEGACY_SEED_POOL))).toBe(
          0,
        );
        const distance = result.missedDays.reduce(
          (sum, day) => sum + distanceFromStandard(day.verdict, settings),
          0,
        );
        costs.add(`${result.missedDays.length}/${distance}`);
      }
      expect(costs.size).toBe(1);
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
  // B3-82: 단백질 185 g은 이제 규칙 9를 양보하지 않는다(5번). 양보하는 입력은 저녁 3개뿐인 풀이다.
  const yieldedInputs = [{ recipes: THREE_DINNERS }];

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
