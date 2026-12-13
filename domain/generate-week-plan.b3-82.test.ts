import { describe, expect, it } from "vitest";
import { weekDates } from "./date.ts";
import { buildDayOptions } from "./day-options.ts";
import { distanceFromStandard } from "./day-verdict.ts";
import { generateWeekPlan } from "./generate-week-plan.ts";
import type { MenuRatingCount } from "./meal-rating.ts";
import type { FixedMeal, PlanItem } from "./plan.ts";
import type { MainProtein, PoolRecipe } from "./recipe.ts";
import {
  DEFAULT_INPUT,
  DEFAULT_SETTINGS,
  expectGenerated,
  type GeneratedWeek,
  generateForSeeds,
  NO_BOUNDARY,
  WEEK_START,
} from "./testing/generation-fixtures.ts";
import {
  LOOKALIKE_PASSING_IDS,
  LOOKALIKE_POOL,
  LOOKALIKE_RULE3_BLOCKED,
} from "./testing/lookalike-pool.ts";
import {
  countWeekMenus,
  countWeekProteins,
  dayOf,
  findOverusedMenus,
  findRepeatedMenus,
  findSameProteinDays,
  findWrongSlotMeals,
  readWeek,
} from "./testing/read-week.ts";
import { SEED_POOL } from "./testing/seed-pool.ts";
import type { RecentMenuCount } from "./week-balance.ts";
import type { DayLayout } from "./week-layout.ts";

// B3-82 규칙 10 "레시피를 고르게 쓴다" (SPEC 3장, decisions 462행).
// 채울 칸이 허락하는 한 대상 레시피(활성 점심·저녁, "별로"가 "또 먹을래"보다 많은 메뉴는 뺌)는 한 주에 1번 이상 나온다.
// 칸보다 대상이 많으면 최근 4주에 덜 나온 것부터. 우선순위: 반드시(1·2·3·7·치팅) > 10 > 9 > 5 > 4 > 6 > 평가.
// 실제 사용자 풀은 저장소에 두지 않고 모양이 같은 가상 풀(testing/lookalike-pool.ts)로 확인한다 (468행, Q-V3-66 A).

const DATES = weekDates(WEEK_START);
const SEEDS_20 = Array.from({ length: 20 }, (_, index) => index + 1);

function recipe(
  id: number,
  name: string,
  meal: PoolRecipe["meal"],
  mainProtein: MainProtein | null,
  kcal: number,
  proteinG: number,
): PoolRecipe {
  return { id, name, meal, mainProtein, kcal, proteinG, isActive: true };
}

function mainNames(pool: readonly PoolRecipe[]): string[] {
  return pool
    .filter((item) => item.isActive && item.meal !== "snack")
    .map((item) => item.name);
}

function menuCounts(week: GeneratedWeek, pool: readonly PoolRecipe[]) {
  return countWeekMenus(readWeek(week.plan, pool));
}

function eatOut(date: string, slot: FixedMeal["slot"]): FixedMeal {
  return { date, slot, kind: "eat_out" };
}

/** 월~목 점심 외식 4칸: 레시피 칸이 13칸에서 9칸으로 준다. */
const FOUR_LUNCHES_OUT: readonly FixedMeal[] = DATES.slice(0, 4).map((date) =>
  eatOut(date, "lunch"),
);

describe("B3-82 0번: 가상 풀이 실제 풀의 모양을 따른다 (지금 하루 조합 단계로 셈)", () => {
  const layout: DayLayout = {
    date: DATES[0],
    kinds: { lunch: "recipe", snack: "recipe", dinner: "recipe" },
  };
  const passing = (pool: readonly PoolRecipe[]) =>
    buildDayOptions(layout, pool, DEFAULT_SETTINGS).filter(
      (option) => option.cost.missedDays === 0,
    );
  const combosOf = (pool: readonly PoolRecipe[]) =>
    new Set(
      passing(pool).flatMap((option) =>
        option.snacks.map(
          (snack) =>
            `${[option.lunch?.id, option.dinner?.id].sort().join("+")}+${snack.id}`,
        ),
      ),
    );
  const usedIds = (pool: readonly PoolRecipe[]) =>
    [
      ...new Set(
        passing(pool).flatMap((option) => [
          option.lunch?.id ?? 0,
          option.dinner?.id ?? 0,
        ]),
      ),
    ].sort((a, b) => a - b);

  it("규칙 3까지 넣어 기준을 통과하는 하루 조합(점심 + 저녁 + 간식)은 7개, 쓰이는 레시피는 5개다", () => {
    expect(combosOf(LOOKALIKE_POOL).size).toBe(7);
    expect(usedIds(LOOKALIKE_POOL)).toEqual([...LOOKALIKE_PASSING_IDS]);
  });

  it("규칙 3을 끄면(분류를 모두 다르게) 통과 조합에 드는 레시피는 규칙 3에 걸리던 하나만 늘어난다", () => {
    const noRule3 = LOOKALIKE_POOL.map((item) =>
      item.meal === "snack" ? item : { ...item, mainProtein: null },
    );
    expect(usedIds(noRule3)).toEqual(
      [...LOOKALIKE_PASSING_IDS, LOOKALIKE_RULE3_BLOCKED].sort((a, b) => a - b),
    );
  });
});

describe("B3-82 1~3번: 가상 풀, 레시피 칸 13개, 시드 20개", () => {
  const weeks = generateForSeeds(SEEDS_20, { recipes: LOOKALIKE_POOL });

  it("1번: 시드마다 활성 점심·저녁 레시피 11개가 모두 1번 이상 나온다", () => {
    for (const week of weeks) {
      const counts = menuCounts(week, LOOKALIKE_POOL);
      for (const name of mainNames(LOOKALIKE_POOL)) {
        expect(counts.get(name) ?? 0, name).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("2번: 시드마다 같은 메뉴가 3번 이상 나오지 않는다", () => {
    for (const week of weeks) {
      expect(findOverusedMenus(readWeek(week.plan, LOOKALIKE_POOL))).toEqual(
        [],
      );
    }
  });

  it("3번: 규칙 1·2·3 위반이 없고 일요일 점심은 치팅이다", () => {
    for (const week of weeks) {
      const read = readWeek(week.plan, LOOKALIKE_POOL);
      expect(findWrongSlotMeals(read)).toEqual([]);
      expect(findRepeatedMenus(read)).toEqual([]);
      expect(findSameProteinDays(read)).toEqual([]);
      expect(dayOf(read, "sun").lunch.kind).toBe("cheat");
    }
  });

  it("영양이 모자란 날은 지금 하루 판정으로 missedDays에 나온다 (새 경고 없음)", () => {
    for (const week of weeks) {
      expect(week.missedDays.length).toBeGreaterThan(0);
      for (const day of week.missedDays) {
        expect(day.verdict.status).toBe("missed");
        expect(day.verdict.reasons.length).toBeGreaterThan(0);
      }
    }
  });

  it("3번 주 경계: 앞 주 일요일·뒤 주 월요일 메뉴와 겹치지 않는다", () => {
    const boundary = {
      previousSundayMenuNames: ["가상 메뉴 B"],
      nextMondayMenuNames: ["가상 메뉴 D"],
    };
    for (const week of generateForSeeds(SEEDS_20, {
      recipes: LOOKALIKE_POOL,
      boundary,
    })) {
      const read = readWeek(week.plan, LOOKALIKE_POOL);
      expect(
        [read[0].lunch, read[0].dinner].map((meal) => meal.recipe?.name),
      ).not.toContain("가상 메뉴 B");
      expect(
        [read[6].lunch, read[6].dinner].map((meal) => meal.recipe?.name),
      ).not.toContain("가상 메뉴 D");
      const counts = menuCounts(week, LOOKALIKE_POOL);
      expect(mainNames(LOOKALIKE_POOL).every((name) => counts.has(name))).toBe(
        true,
      );
    }
  });
});

/**
 * 4번 다 세기: 작은 주의 모든 식단을 테스트가 직접 센다. 생성 코드(조합·묶음·찾기)를 빌리지 않는다.
 * 하루 판정 비용만 day-verdict.ts의 distanceFromStandard를 쓴다 (화면과 생성이 같이 쓰는 판정 함수다).
 */
describe("B3-82 4번: 결과의 규칙 5 비용이 반드시·10·9를 지키는 모든 식단의 최솟값과 같다", () => {
  // 점심·저녁 겸용 5개 + 간식 2개. 기준을 통과하기 쉬운 것과 못 하는 것을 섞었다
  const pool: readonly PoolRecipe[] = [
    recipe(1, "작은 풀 1", "lunch_dinner", "seafood", 600, 70),
    recipe(2, "작은 풀 2", "lunch_dinner", "pork", 750, 55),
    recipe(3, "작은 풀 3", "lunch_dinner", "beef", 1000, 40),
    recipe(4, "작은 풀 4", "lunch_dinner", "seafood", 350, 15),
    recipe(5, "작은 풀 5", "lunch_dinner", "chicken", 650, 60),
    recipe(6, "작은 간식 1", "snack", null, 300, 40),
    recipe(7, "작은 간식 2", "snack", null, 200, 20),
  ];
  const mains = pool.filter((item) => item.meal !== "snack");
  const snacks = pool.filter((item) => item.meal === "snack");

  // 칸 배치들: [점심 채움, 저녁 채움, 간식 채움] × 7일. 일요일 점심은 치팅
  const layouts: { label: string; fixedMeals: FixedMeal[] }[] = [
    {
      // 월·화·수 세 칸, 목 점심만, 금·토 비움, 일 저녁 비움 → 레시피 칸 7개
      label: "칸 7개",
      fixedMeals: [
        eatOut(DATES[3], "dinner"),
        ...[4, 5].flatMap((day) =>
          (["lunch", "snack", "dinner"] as const).map((slot) =>
            eatOut(DATES[day], slot),
          ),
        ),
        eatOut(DATES[6], "dinner"),
      ],
    },
    {
      // 월·화·수·목 세 칸, 금·토 비움, 일 저녁 → 레시피 칸 9개 (5개 × 2 = 10칸 안)
      label: "칸 9개",
      fixedMeals: [4, 5].flatMap((day) =>
        (["lunch", "snack", "dinner"] as const).map((slot) =>
          eatOut(DATES[day], slot),
        ),
      ),
    },
  ];

  type Slot = { day: number; meal: "lunch" | "dinner" };

  function slotsOf(fixedMeals: readonly FixedMeal[]): {
    slots: Slot[];
    snackDays: Set<number>;
  } {
    const isOut = (day: number, slot: FixedMeal["slot"]) =>
      fixedMeals.some(
        (fixed) => fixed.date === DATES[day] && fixed.slot === slot,
      );
    const slots: Slot[] = [];
    const snackDays = new Set<number>();
    for (let day = 0; day < 7; day++) {
      if (!(day === 6) && !isOut(day, "lunch"))
        slots.push({ day, meal: "lunch" });
      if (!isOut(day, "dinner")) slots.push({ day, meal: "dinner" });
      if (!isOut(day, "snack")) snackDays.add(day);
    }
    return { slots, snackDays };
  }

  /** 반드시(1·2·3) + 10(모두 1번 이상) + 9(초과 최소)를 지키는 식단 가운데 (벗어난 날 수, 벗어난 정도의 합)의 최솟값. */
  function bruteForceBest(fixedMeals: readonly FixedMeal[]) {
    const { slots, snackDays } = slotsOf(fixedMeals);
    let best: { excess: number; missed: number; distance: number } | null =
      null;
    const pick: PoolRecipe[] = [];
    const visit = (index: number) => {
      if (index === slots.length) {
        const byDay = new Map<number, PoolRecipe[]>();
        slots.forEach((slot, at) => {
          byDay.set(slot.day, [...(byDay.get(slot.day) ?? []), pick[at]]);
        });
        // 규칙 2 (이웃한 날 같은 이름), 규칙 3 (같은 날 같은 분류)
        for (let day = 0; day < 7; day++) {
          const today = byDay.get(day) ?? [];
          if (
            today.length === 2 &&
            today[0].mainProtein === today[1].mainProtein
          ) {
            return;
          }
          const tomorrow = byDay.get(day + 1) ?? [];
          if (
            today.some((item) =>
              tomorrow.some((next) => next.name === item.name),
            )
          ) {
            return;
          }
        }
        const counts = new Map<string, number>();
        for (const item of pick)
          counts.set(item.name, (counts.get(item.name) ?? 0) + 1);
        if (counts.size < mains.length) return; // 규칙 10: 칸이 넉넉해 모두 나와야 한다
        let excess = 0;
        for (const count of counts.values()) excess += Math.max(0, count - 2);
        let missed = 0;
        let distance = 0;
        for (const [day, today] of byDay) {
          if (today.length !== 2 || !snackDays.has(day)) continue;
          const closest = Math.min(
            ...snacks.map((snack) =>
              distanceFromStandard(
                {
                  kcal: today[0].kcal + today[1].kcal + snack.kcal,
                  proteinG:
                    today[0].proteinG + today[1].proteinG + snack.proteinG,
                },
                DEFAULT_SETTINGS,
              ),
            ),
          );
          if (closest > 0) missed += 1;
          distance += closest;
        }
        const candidate = { excess, missed, distance };
        if (
          best === null ||
          candidate.excess < best.excess ||
          (candidate.excess === best.excess &&
            (candidate.missed < best.missed ||
              (candidate.missed === best.missed &&
                candidate.distance < best.distance)))
        ) {
          best = candidate;
        }
        return;
      }
      for (const item of mains) {
        pick[index] = item;
        visit(index + 1);
      }
    };
    visit(0);
    if (best === null) throw new Error("다 세기에서 식단이 없다");
    return best as { excess: number; missed: number; distance: number };
  }

  function costOf(week: GeneratedWeek) {
    let distance = 0;
    for (const day of week.missedDays) {
      distance += distanceFromStandard(day.verdict, DEFAULT_SETTINGS);
    }
    return { missed: week.missedDays.length, distance };
  }

  for (const { label, fixedMeals } of layouts) {
    it(`${label}: 시드 20개 모두 다 세기의 최솟값과 같다`, () => {
      const best = bruteForceBest(fixedMeals);
      for (const week of generateForSeeds(SEEDS_20, {
        recipes: pool,
        fixedMeals,
      })) {
        const read = readWeek(week.plan, pool);
        const counts = countWeekMenus(read);
        expect(counts.size).toBe(mains.length);
        let excess = 0;
        for (const count of counts.values()) excess += Math.max(0, count - 2);
        expect(excess).toBe(best.excess);
        expect(costOf(week)).toEqual({
          missed: best.missed,
          distance: best.distance,
        });
      }
    });
  }
});

describe("B3-82 5번: 칸보다 대상이 많으면 최근에 덜 나온 메뉴부터", () => {
  const recent: RecentMenuCount[] = [
    { name: "가상 메뉴 B", count: 3 },
    { name: "가상 메뉴 J", count: 4 },
    { name: "가상 메뉴 A", count: 1 },
  ];

  it("외식 4칸이라 레시피 칸 9개: 서로 다른 9개가 나오고, 빠진 2개는 최근 횟수가 가장 많은 둘이다", () => {
    for (const week of generateForSeeds(SEEDS_20, {
      recipes: LOOKALIKE_POOL,
      fixedMeals: FOUR_LUNCHES_OUT,
      recentMenuCounts: recent,
    })) {
      const counts = menuCounts(week, LOOKALIKE_POOL);
      expect(counts.size).toBe(9);
      expect([...counts.values()].every((count) => count === 1)).toBe(true);
      const missing = mainNames(LOOKALIKE_POOL).filter(
        (name) => !counts.has(name),
      );
      expect(missing.sort()).toEqual(["가상 메뉴 B", "가상 메뉴 J"]);
    }
  });

  it("최근 횟수가 같은 메뉴끼리는 시드에 따라 빠지는 것이 바뀐다", () => {
    const missingSets = new Set(
      generateForSeeds(SEEDS_20, {
        recipes: LOOKALIKE_POOL,
        fixedMeals: FOUR_LUNCHES_OUT,
      }).map((week) => {
        const counts = menuCounts(week, LOOKALIKE_POOL);
        return mainNames(LOOKALIKE_POOL)
          .filter((name) => !counts.has(name))
          .sort()
          .join();
      }),
    );
    expect(missingSets.size).toBeGreaterThan(1);
  });

  it("최근 횟수가 적은 메뉴를 넣느라 규칙 3에 걸리면, 그 메뉴를 넣고 뒤의 메뉴를 포기한다", () => {
    // 월요일 점심·저녁만 채우는 주. 줄의 앞 두 메뉴가 같은 해산물이라 함께 넣을 수 없다
    const onlyMonday: FixedMeal[] = DATES.slice(1).flatMap((date, index) =>
      (index === 5
        ? (["dinner"] as const)
        : (["lunch", "snack", "dinner"] as const)
      ).map((slot) => eatOut(date, slot)),
    );
    const pool = [
      recipe(1, "해산물 1", "lunch_dinner", "seafood", 700, 60),
      recipe(2, "해산물 2", "lunch_dinner", "seafood", 700, 60),
      recipe(3, "돼지 1", "lunch_dinner", "pork", 700, 60),
      recipe(4, "소 1", "lunch_dinner", "beef", 700, 60),
      recipe(5, "간식", "snack", null, 300, 40),
    ];
    const recentCounts: RecentMenuCount[] = [
      { name: "해산물 1", count: 0 },
      { name: "해산물 2", count: 1 },
      { name: "돼지 1", count: 2 },
      { name: "소 1", count: 3 },
    ];
    for (const week of generateForSeeds(SEEDS_20, {
      recipes: pool,
      fixedMeals: onlyMonday,
      recentMenuCounts: recentCounts,
    })) {
      const monday = readWeek(week.plan, pool)[0];
      expect(
        [monday.lunch.recipe?.name, monday.dinner.recipe?.name].sort(),
      ).toEqual(["돼지 1", "해산물 1"]);
    }
  });
});

describe("B3-82 6번: 점심만·저녁만 레시피", () => {
  const pool: readonly PoolRecipe[] = [
    ...LOOKALIKE_POOL,
    recipe(21, "점심만 메뉴", "lunch", "tofu", 600, 50),
    recipe(22, "저녁만 메뉴", "dinner", "chicken", 600, 50),
  ];

  it("각자 자기 끼니 칸에만 나오고 1번 이상 나온다", () => {
    for (const week of generateForSeeds(SEEDS_20, { recipes: pool })) {
      const read = readWeek(week.plan, pool);
      expect(findWrongSlotMeals(read)).toEqual([]);
      const counts = countWeekMenus(read);
      expect(counts.get("점심만 메뉴") ?? 0).toBeGreaterThanOrEqual(1);
      expect(counts.get("저녁만 메뉴") ?? 0).toBeGreaterThanOrEqual(1);
    }
  });

  it("저녁 칸이 모두 외식인 주에는 저녁만 메뉴가 대상이 아니고, 식단은 만들어진다", () => {
    const dinnersOut = DATES.map((date) => eatOut(date, "dinner"));
    for (const week of generateForSeeds(SEEDS_20, {
      recipes: pool,
      fixedMeals: dinnersOut,
    })) {
      // 점심 칸 6개에 대상 12개라 최근 횟수(모두 0)가 같은 것끼리 시드로 고른다. 저녁만 메뉴는 고를 칸이 없다
      const counts = menuCounts(week, pool);
      expect(counts.has("저녁만 메뉴")).toBe(false);
      expect(counts.size).toBe(6);
    }
  });
});

describe("B3-82 7번: 비활성·숨긴 레시피", () => {
  it("대상이 아니고 나오지 않는다", () => {
    const pool = LOOKALIKE_POOL.map((item) =>
      item.id === 6 ? { ...item, isActive: false } : item,
    );
    for (const week of generateForSeeds(SEEDS_20, { recipes: pool })) {
      const counts = menuCounts(week, pool);
      expect(counts.has("가상 메뉴 F")).toBe(false);
      for (const name of mainNames(pool)) {
        expect(counts.get(name) ?? 0, name).toBeGreaterThanOrEqual(1);
      }
    }
  });
});

describe('B3-82 8번: "별로"가 "또 먹을래"보다 많은 메뉴는 1번 이상 넣을 대상이 아니다 (Q-V3-63 A)', () => {
  // 점심·저녁 겸용 8개가 모두 어떤 짝으로도 기준을 맞춘다. 13칸이라 한 메뉴를 빼도 7개 × 2 = 14칸으로 규칙 9를 지킨다
  const proteins: MainProtein[] = [
    "beef",
    "pork",
    "chicken",
    "seafood",
    "tofu",
    "beef",
    "pork",
    "chicken",
  ];
  const pool: readonly PoolRecipe[] = [
    ...proteins.map((protein, index) =>
      recipe(
        index + 1,
        `고른 메뉴 ${index + 1}`,
        "lunch_dinner",
        protein,
        700,
        65,
      ),
    ),
    recipe(20, "고른 간식", "snack", null, 350, 40),
  ];
  const target = "고른 메뉴 1";
  const countsOver = (menuRatings: readonly MenuRatingCount[]) =>
    generateForSeeds(SEEDS_20, { recipes: pool, menuRatings }).map(
      (week) => menuCounts(week, pool).get(target) ?? 0,
    );

  it("별로 2번·또 먹을래 0번이면 시드 20개 가운데 그 메뉴가 0번인 시드가 있다", () => {
    expect(countsOver([{ name: target, again: 0, meh: 2 }])).toContain(0);
  });

  it("평가를 지우면 시드마다 1번 이상 나온다", () => {
    expect(Math.min(...countsOver([]))).toBeGreaterThanOrEqual(1);
  });

  it("또 먹을래 2번을 더하면(무게 1) 시드마다 1번 이상 나온다", () => {
    expect(
      Math.min(...countsOver([{ name: target, again: 2, meh: 2 }])),
    ).toBeGreaterThanOrEqual(1);
  });
});

describe("B3-82 9번: 규칙 10·9·5가 같은 수준인 식단들 안에서 규칙 4·6이 작동한다", () => {
  // 시드 풀(SPEC 4장)은 기준을 맞추는 조합이 많아 규칙 10·9·5를 같은 수준으로 지키는 식단이 여럿이다
  const weeks = generateForSeeds(SEEDS_20, { recipes: SEED_POOL });

  it("규칙 6: 일요일 저녁이 가벼운 메뉴다", () => {
    for (const week of weeks) {
      const sunday = dayOf(readWeek(week.plan, SEED_POOL), "sun");
      expect(["닭가슴살 스테이크 + 밥", "대구 구이 + 밥"]).toContain(
        sunday.dinner.recipe?.name,
      );
    }
  });

  it("규칙 4: 칸이 메뉴보다 하나 적어 하나를 빼야 하면, 해산물 메뉴 하나를 빼서 분류마다 1번 이상 4번 이하로 둔다", () => {
    // 시드 풀은 메뉴 12개(해산물 5개)다. 13칸 그대로면 규칙 10이 해산물 5회를 강제한다(규칙 4보다 앞).
    // 수요일 점심·저녁 외식으로 칸이 11개가 되면 규칙 10은 "서로 다른 11개"만 정하고, 어느 것을 뺄지는
    // 규칙 10·9·5가 같은 수준인 식단들 가운데 규칙 4가 고른다. 빠지는 해산물은 시드마다 다를 수 있다.
    const seafoodNames = new Set(
      SEED_POOL.filter((item) => item.mainProtein === "seafood").map(
        (item) => item.name,
      ),
    );
    expect(seafoodNames.size).toBe(5);
    const dropped = new Set<string>();
    for (const week of generateForSeeds(SEEDS_20, {
      recipes: SEED_POOL,
      fixedMeals: [eatOut(DATES[2], "lunch"), eatOut(DATES[2], "dinner")],
    })) {
      const read = readWeek(week.plan, SEED_POOL);
      const proteins = countWeekProteins(read);
      for (const count of Object.values(proteins)) {
        expect(count).toBeGreaterThanOrEqual(1);
        expect(count).toBeLessThanOrEqual(4);
      }
      const counts = menuCounts(week, SEED_POOL);
      expect(counts.size).toBe(11);
      for (const name of seafoodNames) {
        if (!counts.has(name)) dropped.add(name);
      }
    }
    expect(dropped.size).toBeGreaterThan(1);
  });
});

describe("B3-82 11번: 같은 입력·같은 시드면 결과가 같다", () => {
  it("가상 풀, 최근 횟수와 외식이 있어도 같다", () => {
    const input = {
      ...DEFAULT_INPUT,
      recipes: LOOKALIKE_POOL,
      fixedMeals: FOUR_LUNCHES_OUT,
      recentMenuCounts: [{ name: "가상 메뉴 C", count: 2 }],
      seed: 42,
    };
    expect(generateWeekPlan(input)).toEqual(generateWeekPlan(input));
  });
});

describe('B3-82 ★32: 그대로 둔 날의 메뉴도 "나왔다"로 센다', () => {
  it("그대로 둔 월요일의 두 메뉴는 남은 칸이 다른 메뉴를 모두 넣을 수 있으면 다시 나오지 않는다", () => {
    // 월요일을 그대로 둔다. 화·수 점심 외식이라 남은 레시피 칸은 9개, 남은 대상도 9개다
    const kept: PlanItem[] = [
      { date: DATES[0], slot: "lunch", kind: "recipe", recipeId: 2 },
      { date: DATES[0], slot: "snack", kind: "recipe", recipeId: 14 },
      { date: DATES[0], slot: "dinner", kind: "recipe", recipeId: 4 },
    ];
    const fixedMeals = DATES.slice(1, 3).map((date) => eatOut(date, "lunch"));
    for (const seed of SEEDS_20) {
      const week = expectGenerated(
        generateWeekPlan({
          weekStart: WEEK_START,
          recipes: LOOKALIKE_POOL,
          settings: DEFAULT_SETTINGS,
          fixedMeals,
          boundary: NO_BOUNDARY,
          seed,
          keptItems: kept,
        }),
      );
      const counts = menuCounts(week, LOOKALIKE_POOL);
      expect(counts.get("가상 메뉴 B")).toBe(1);
      expect(counts.get("가상 메뉴 D")).toBe(1);
      expect(counts.size).toBe(11);
    }
  });
});
