import { describe, expect, it } from "vitest";
import { judgeWeekPlan } from "./judge-week-plan.ts";
import type { MealRef, PlanItem, WeekPlan } from "./plan.ts";
import type { Weekday } from "./settings.ts";
import { findSwapCandidates, type SwapCandidate } from "./swap-candidates.ts";
import { buildPlan, type DaySpec } from "./testing/build-plan.ts";
import {
  DEFAULT_SETTINGS,
  generateForSeeds,
  NO_BOUNDARY,
  SEEDS,
  WEEK_START,
} from "./testing/generation-fixtures.ts";
import { deactivate, SEED_POOL, seedRecipe } from "./testing/seed-pool.ts";

// B-12 규칙 8: 끼니 교체 후보. 후보는 규칙 2·3·5를 지키고 규칙 4·6은 적용하지 않는다 (Q5).

const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";
const BANANA_1 = "셰이크 1스쿱 + 바나나";
const EGG_1 = "셰이크 1스쿱 + 삶은 계란";

// 규칙 1~6을 모두 지키는 식단이다. 월~토는 기준 충족이고 일요일은 치팅이 있어 판정 제외다.
const BASE_DAYS: Record<Weekday, DaySpec> = {
  mon: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
  tue: ["소고기 안심 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
  wed: ["오징어볶음 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["두부 김치찌개 + 밥", APPLE_2, "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", BANANA_1, "닭가슴살 스테이크 + 밥"],
};
const BASE_PLAN = buildPlan(WEEK_START, BASE_DAYS);

const MON = "2026-11-30";
const TUE = "2026-12-01";
const WED = "2026-12-02";
const SAT = "2026-12-05";
const SUN = "2026-12-06";

/** 요일 몇 개만 바꾼 식단. */
function planWith(days: Partial<Record<Weekday, DaySpec>>): WeekPlan {
  return buildPlan(WEEK_START, { ...BASE_DAYS, ...days });
}

function candidatesFor(
  plan: WeekPlan,
  target: MealRef,
  overrides: Partial<Parameters<typeof findSwapCandidates>[0]> = {},
): readonly SwapCandidate[] {
  const result = findSwapCandidates({
    plan,
    target,
    recipes: SEED_POOL,
    standard: DEFAULT_SETTINGS,
    boundary: NO_BOUNDARY,
    ...overrides,
  });
  if (!result.ok) throw new Error(`교체할 수 없는 칸이다: ${result.reason}`);
  return result.candidates;
}

function nameOf(recipeId: number): string {
  const recipe = SEED_POOL.find((candidate) => candidate.id === recipeId);
  if (recipe === undefined) throw new Error(`풀에 없는 id: ${recipeId}`);
  return recipe.name;
}

function namesOf(candidates: readonly SwapCandidate[]): string[] {
  return candidates.map((candidate) => nameOf(candidate.recipeId));
}

/** 후보를 넣은 식단. 간식이 함께 바뀌는 후보면 간식도 바꾼다. */
function applyCandidate(
  plan: WeekPlan,
  target: MealRef,
  candidate: SwapCandidate,
): WeekPlan {
  const items = plan.items.map((item): PlanItem => {
    if (item.date !== target.date) return item;
    if (item.slot === target.slot) {
      return { ...target, kind: "recipe", recipeId: candidate.recipeId };
    }
    if (item.slot === "snack" && candidate.snackChange !== null) {
      return {
        ...item,
        kind: "recipe",
        recipeId: candidate.snackChange.toRecipeId,
      };
    }
    return item;
  });
  return { ...plan, items };
}

describe("기준 식단 (아래 테스트들이 출발점으로 쓰는 식단)", () => {
  it("월~토는 기준 충족, 일요일은 판정 제외다", () => {
    const statuses = judgeWeekPlan(BASE_PLAN, SEED_POOL, DEFAULT_SETTINGS).map(
      (day) => day.verdict.status,
    );
    expect(statuses).toEqual([
      "met",
      "met",
      "met",
      "met",
      "met",
      "met",
      "excluded",
    ]);
  });

  it("화요일 점심의 후보는 등심, 차돌박이, 두부 김치찌개다 (풀에 적힌 순서, 간식 변경 없음)", () => {
    // 빠지는 것: 안심(지금 메뉴), 제육(월 점심), 오징어(수 점심), 돼지 목살 구이(수 저녁과 같은 이름),
    // 새우 볶음(620 + 655 + 최대 340 = 1,615 kcal로 어떤 간식으로도 칼로리 부족).
    expect(candidatesFor(BASE_PLAN, { date: TUE, slot: "lunch" })).toEqual([
      {
        recipeId: seedRecipe("lunch", "소고기 등심 + 밥").id,
        snackChange: null,
      },
      {
        recipeId: seedRecipe("lunch", "차돌박이 숙주볶음 + 밥").id,
        snackChange: null,
      },
      {
        recipeId: seedRecipe("lunch", "두부 김치찌개 + 밥").id,
        snackChange: null,
      },
    ]);
  });
});

describe("B-12 1번 [규칙 8]: 전날과 같은 메뉴는 후보가 아니다", () => {
  it('월요일 점심이 "제육볶음 + 밥"이면 화요일 점심 후보에 "제육볶음 + 밥"이 없다', () => {
    const names = namesOf(
      candidatesFor(BASE_PLAN, { date: TUE, slot: "lunch" }),
    );
    expect(names).not.toContain("제육볶음 + 밥");
  });

  it("월요일 점심을 다른 메뉴로 바꾼 식단에서는 제육볶음이 후보에 나온다 (전날 때문에 빠졌다는 확인)", () => {
    const plan = planWith({
      mon: ["소고기 등심 + 밥", BANANA_2, "연어 구이 + 밥"],
    });
    const names = namesOf(candidatesFor(plan, { date: TUE, slot: "lunch" }));
    expect(names).toContain("제육볶음 + 밥");
    expect(names).not.toContain("소고기 등심 + 밥");
  });
});

describe("B-12 2번 [규칙 8]: 다음 날과 같은 메뉴도 후보가 아니다", () => {
  it('수요일 점심이 "오징어볶음 + 밥"이면 화요일 점심 후보에 "오징어볶음 + 밥"이 없다', () => {
    const names = namesOf(
      candidatesFor(BASE_PLAN, { date: TUE, slot: "lunch" }),
    );
    expect(names).not.toContain("오징어볶음 + 밥");
  });

  it("수요일 점심을 다른 메뉴로 바꾼 식단에서는 오징어볶음이 후보에 나온다 (다음 날 때문에 빠졌다는 확인)", () => {
    const plan = planWith({
      wed: ["새우 볶음 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
    });
    const names = namesOf(candidatesFor(plan, { date: TUE, slot: "lunch" }));
    expect(names).toContain("오징어볶음 + 밥");
  });

  it("끼니를 가리지 않는다: 수요일 저녁과 이름이 같은 점심 레시피도 화요일 점심 후보가 아니다 (Q1)", () => {
    const names = namesOf(
      candidatesFor(BASE_PLAN, { date: TUE, slot: "lunch" }),
    );
    expect(names).not.toContain("돼지 목살 구이 + 밥");
  });
});

describe("B-12 3번 [규칙 8]: 같은 날 다른 끼니와 주 단백질이 겹치면 후보가 아니다", () => {
  // 화요일 저녁을 돼지로, 수요일 저녁을 닭으로 바꾼다. 이제 화요일 점심 "돼지 목살 구이 + 밥"을 막는 것은 규칙 3뿐이다.
  const plan = planWith({
    tue: ["소고기 안심 + 밥", APPLE_2, "돼지 목살 구이 + 밥"],
    wed: ["오징어볶음 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
  });

  it("화요일 저녁 주 단백질이 돼지면 화요일 점심 후보에 돼지 레시피가 없다", () => {
    const candidates = candidatesFor(plan, { date: TUE, slot: "lunch" });
    const proteins = candidates.map(
      (candidate) =>
        SEED_POOL.find((recipe) => recipe.id === candidate.recipeId)
          ?.mainProtein,
    );

    expect(candidates.length).toBeGreaterThan(0);
    expect(proteins).not.toContain("pork");
    expect(namesOf(candidates)).not.toContain("돼지 목살 구이 + 밥");
  });

  it("저녁 쪽도 같다: 화요일 점심이 소면 화요일 저녁 후보에 소 레시피가 없다", () => {
    const names = namesOf(candidatesFor(plan, { date: TUE, slot: "dinner" }));
    expect(names).not.toContain("소고기 등심 + 밥");
    expect(names).not.toContain("차돌박이 숙주볶음 + 밥");
  });
});

describe("B-12 4번 [규칙 8]: 후보는 같은 끼니 풀의 활성 레시피이고 지금 메뉴는 없다", () => {
  const plans = generateForSeeds(SEEDS.slice(0, 20)).map(
    (result) => result.plan,
  );

  it("생성한 식단 20개의 모든 레시피 칸: 후보는 그 끼니의 활성 레시피이고, 지금 레시피가 아니고, 겹치지 않는다", () => {
    for (const plan of plans) {
      for (const item of plan.items) {
        if (item.kind !== "recipe") continue;
        const candidates = candidatesFor(plan, item);
        const ids = candidates.map((candidate) => candidate.recipeId);

        expect(new Set(ids).size).toBe(ids.length);
        expect(ids).not.toContain(item.recipeId);
        for (const id of ids) {
          const recipe = SEED_POOL.find((candidate) => candidate.id === id);
          expect(recipe?.slot).toBe(item.slot);
          expect(recipe?.isActive).toBe(true);
        }
      }
    }
  });

  it("비활성 레시피는 후보에 없다", () => {
    const pool = deactivate(SEED_POOL, "소고기 등심 + 밥");
    const names = namesOf(
      candidatesFor(BASE_PLAN, { date: TUE, slot: "lunch" }, { recipes: pool }),
    );
    expect(names).toEqual(["차돌박이 숙주볶음 + 밥", "두부 김치찌개 + 밥"]);
  });

  it("식단에 든 레시피가 나중에 비활성화돼도 후보를 구할 수 있다 (S5)", () => {
    const pool = deactivate(SEED_POOL, "소고기 안심 + 밥");
    const names = namesOf(
      candidatesFor(BASE_PLAN, { date: TUE, slot: "lunch" }, { recipes: pool }),
    );
    expect(names).toContain("소고기 등심 + 밥");
  });
});

describe("B-12 5번 [규칙 8]: 어떤 후보를 넣어도 그 날은 기준 충족이다 (Q5)", () => {
  it("생성한 식단 20개의 모든 판정 대상 날의 모든 칸: 후보를 넣으면(간식 변경 포함) 그 날이 기준 충족이다", () => {
    let checked = 0;
    for (const { plan, days } of generateForSeeds(SEEDS.slice(0, 20))) {
      for (const item of plan.items) {
        const today = days.find((day) => day.date === item.date);
        if (today?.verdict.status !== "met") continue;

        for (const candidate of candidatesFor(plan, item)) {
          const swapped = applyCandidate(plan, item, candidate);
          const verdict = judgeWeekPlan(
            swapped,
            SEED_POOL,
            DEFAULT_SETTINGS,
          ).find((day) => day.date === item.date)?.verdict;
          expect(verdict?.status, `${item.date} ${item.slot}`).toBe("met");
          checked += 1;
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  // 토요일: 돼지 목살 구이(720/55) + 셰이크 1스쿱 + 삶은 계란(190/31) + 소고기 등심(755/65) = 1,665 kcal / 151 g.
  const plan = planWith({
    fri: ["두부 김치찌개 + 밥", APPLE_2, "연어 구이 + 밥"],
    sat: ["돼지 목살 구이 + 밥", EGG_1, "소고기 등심 + 밥"],
  });

  it("간식을 바꿔야 기준이 맞는 후보에는 바뀔 간식이 함께 들어 있다", () => {
    const fromEgg = seedRecipe("snack", EGG_1).id;
    const toBanana = seedRecipe("snack", BANANA_2).id;

    // 제육볶음(700/45)을 넣으면 지금 간식으로는 141 g이라 단백질이 모자라고, 2스쿱으로 바꾸면 160 g이 된다.
    // 2스쿱 + 바나나(1,795 kcal)가 2스쿱 + 사과(1,785 kcal)보다 기준 1,800 kcal에 가까워서 바나나가 들어간다.
    expect(candidatesFor(plan, { date: SAT, slot: "lunch" })).toEqual([
      {
        recipeId: seedRecipe("lunch", "제육볶음 + 밥").id,
        snackChange: { fromRecipeId: fromEgg, toRecipeId: toBanana },
      },
      {
        recipeId: seedRecipe("lunch", "오징어볶음 + 밥").id,
        snackChange: { fromRecipeId: fromEgg, toRecipeId: toBanana },
      },
      {
        recipeId: seedRecipe("lunch", "새우 볶음 + 밥").id,
        snackChange: { fromRecipeId: fromEgg, toRecipeId: toBanana },
      },
    ]);
  });

  it("그 후보와 간식을 함께 넣으면 기준 충족이고, 간식을 그대로 두면 기준을 벗어난다", () => {
    const target = { date: SAT, slot: "lunch" } as const;
    const saturday = (candidate: SwapCandidate) =>
      judgeWeekPlan(
        applyCandidate(plan, target, candidate),
        SEED_POOL,
        DEFAULT_SETTINGS,
      ).find((day) => day.date === SAT)?.verdict;

    for (const candidate of candidatesFor(plan, target)) {
      expect(saturday(candidate)?.status).toBe("met");
      expect(saturday({ ...candidate, snackChange: null })?.status).toBe(
        "missed",
      );
    }
  });

  it("지금 간식으로 기준이 맞는 후보에는 간식 변경이 없다", () => {
    for (const candidate of candidatesFor(BASE_PLAN, {
      date: TUE,
      slot: "lunch",
    })) {
      expect(candidate.snackChange).toBeNull();
    }
  });

  it("간식 칸의 후보는 그 날을 기준 충족으로 만드는 간식뿐이다", () => {
    // 화요일: 소고기 안심(650/53) + 닭가슴살 스테이크(655/65). 1스쿱 간식으로는 칼로리가 모자란다.
    const names = namesOf(
      candidatesFor(BASE_PLAN, { date: TUE, slot: "snack" }),
    );
    expect(names).toEqual([BANANA_2]);
  });

  it("판정 제외인 날의 칸에는 규칙 5를 적용하지 않는다 (Q4): 치팅이 있는 일요일의 간식 후보는 나머지 간식 전부다", () => {
    const names = namesOf(
      candidatesFor(BASE_PLAN, { date: SUN, slot: "snack" }),
    );
    expect(names).toEqual([BANANA_2, APPLE_2, EGG_1]);
  });

  it("판정 제외인 날의 칸에는 규칙 5를 적용하지 않는다 (Q4): 외식이 있는 날의 점심 후보는 칼로리가 모자라도 나온다", () => {
    // 화요일 저녁을 외식으로 둔다. 새우 볶음은 기준 식단에서 칼로리 부족으로 빠졌던 후보다.
    const plan = planWith({ tue: ["소고기 안심 + 밥", APPLE_2, "eat_out"] });
    const names = namesOf(candidatesFor(plan, { date: TUE, slot: "lunch" }));
    expect(names).toContain("새우 볶음 + 밥");
  });
});

describe("B-12 6번: 규칙 4와 규칙 6은 후보를 거르지 않는다 (Q5)", () => {
  it("일요일 저녁 후보에 가벼운 저녁이 아닌 레시피도 나온다", () => {
    // 빠지는 것: 닭가슴살(지금 메뉴), 연어(토 저녁), 돼지 목살 구이(토 점심과 같은 이름).
    expect(
      namesOf(candidatesFor(BASE_PLAN, { date: SUN, slot: "dinner" })),
    ).toEqual([
      "새우 + 두부 + 밥",
      "대구 구이 + 밥",
      "차돌박이 숙주볶음 + 밥",
      "소고기 등심 + 밥",
    ]);
  });

  it("그 분류가 이미 4회인 주에도 같은 분류의 레시피가 후보에 나온다", () => {
    // 기준 식단의 해산물은 월 연어, 수 오징어, 목 대구, 토 연어로 이미 4회다.
    const seafoodCount = BASE_PLAN.items.filter(
      (item) =>
        item.kind === "recipe" &&
        SEED_POOL.find((recipe) => recipe.id === item.recipeId)?.mainProtein ===
          "seafood",
    ).length;
    expect(seafoodCount).toBe(4);

    const names = namesOf(
      candidatesFor(BASE_PLAN, { date: SUN, slot: "dinner" }),
    );
    expect(names).toContain("새우 + 두부 + 밥");
    expect(names).toContain("대구 구이 + 밥");
  });
});

describe("B-12 7번: 조건을 지키는 후보가 없으면 빈 목록이다", () => {
  it("기준 단백질 200 g에서는 판정 대상 날의 점심 후보가 없고 오류도 나지 않는다", () => {
    const result = findSwapCandidates({
      plan: BASE_PLAN,
      target: { date: TUE, slot: "lunch" },
      recipes: SEED_POOL,
      standard: { ...DEFAULT_SETTINGS, dailyProteinG: 200 },
      boundary: NO_BOUNDARY,
    });
    expect(result).toEqual({ ok: true, candidates: [] });
  });

  it("그 끼니에 다른 활성 레시피가 없어도 빈 목록이다", () => {
    const pool = SEED_POOL.map((recipe) =>
      recipe.slot === "snack" && recipe.name !== BANANA_1
        ? { ...recipe, isActive: false }
        : recipe,
    );
    expect(
      candidatesFor(BASE_PLAN, { date: SUN, slot: "snack" }, { recipes: pool }),
    ).toEqual([]);
  });
});

describe("B-12 8번: 치팅 칸은 교체할 수 없다", () => {
  it("치팅 칸의 후보를 구하면 교체할 수 없다는 결과가 온다", () => {
    const result = findSwapCandidates({
      plan: BASE_PLAN,
      target: { date: SUN, slot: "lunch" },
      recipes: SEED_POOL,
      standard: DEFAULT_SETTINGS,
      boundary: NO_BOUNDARY,
    });
    expect(result).toEqual({ ok: false, reason: "cheat_cell" });
  });
});

describe("B-12 9번 [규칙 8]: 지난 주 일요일과도 검사한다 (Q1)", () => {
  it("지난 주 식단이 없으면 월요일 점심 후보는 등심, 차돌박이, 두부 김치찌개, 돼지 목살 구이다", () => {
    expect(
      namesOf(candidatesFor(BASE_PLAN, { date: MON, slot: "lunch" })),
    ).toEqual([
      "소고기 등심 + 밥",
      "차돌박이 숙주볶음 + 밥",
      "두부 김치찌개 + 밥",
      "돼지 목살 구이 + 밥",
    ]);
  });

  it('지난 주 일요일 저녁이 "돼지 목살 구이 + 밥"이면 월요일 점심 후보에 그 메뉴가 없다', () => {
    const names = namesOf(
      candidatesFor(
        BASE_PLAN,
        { date: MON, slot: "lunch" },
        {
          boundary: {
            ...NO_BOUNDARY,
            previousSundayMenuNames: ["돼지 목살 구이 + 밥"],
          },
        },
      ),
    );
    expect(names).toEqual([
      "소고기 등심 + 밥",
      "차돌박이 숙주볶음 + 밥",
      "두부 김치찌개 + 밥",
    ]);
  });

  it("지난 주 일요일의 메뉴는 화요일 후보에는 영향을 주지 않는다", () => {
    const boundary = {
      ...NO_BOUNDARY,
      previousSundayMenuNames: ["소고기 등심 + 밥"],
    };
    const names = namesOf(
      candidatesFor(BASE_PLAN, { date: TUE, slot: "lunch" }, { boundary }),
    );
    expect(names).toContain("소고기 등심 + 밥");
  });
});

describe("B-12 10번 [규칙 8]: 다음 주 월요일과도 검사한다 (N3)", () => {
  it('다음 주 월요일 점심이 "소고기 등심 + 밥"이면 일요일 저녁 후보에 그 메뉴가 없다', () => {
    const names = namesOf(
      candidatesFor(
        BASE_PLAN,
        { date: SUN, slot: "dinner" },
        {
          boundary: {
            ...NO_BOUNDARY,
            nextMondayMenuNames: ["소고기 등심 + 밥"],
          },
        },
      ),
    );
    expect(names).toEqual([
      "새우 + 두부 + 밥",
      "대구 구이 + 밥",
      "차돌박이 숙주볶음 + 밥",
    ]);
  });

  it("다음 주 월요일의 메뉴는 토요일 후보에는 영향을 주지 않는다", () => {
    const boundary = {
      ...NO_BOUNDARY,
      nextMondayMenuNames: ["차돌박이 숙주볶음 + 밥"],
    };
    const names = namesOf(
      candidatesFor(BASE_PLAN, { date: SAT, slot: "dinner" }, { boundary }),
    );
    expect(names).toContain("차돌박이 숙주볶음 + 밥");
  });
});

describe("B-12: 외식·스킵 칸과 잘못된 입력", () => {
  it("외식 칸을 가리키면 그 칸을 다시 채울 때 넣을 수 있는 레시피가 나온다 (규칙 2·3·5 적용)", () => {
    // 수요일 저녁이 외식이다. 채우면 수요일이 판정 대상 날이 되므로 규칙 5도 본다.
    // 빠지는 것: 해산물 셋(점심 오징어와 같은 분류), 닭가슴살(화 저녁), 차돌박이(목 점심과 같은 이름).
    const plan = planWith({ wed: ["오징어볶음 + 밥", BANANA_2, "eat_out"] });
    expect(namesOf(candidatesFor(plan, { date: WED, slot: "dinner" }))).toEqual(
      ["돼지 목살 구이 + 밥", "소고기 등심 + 밥"],
    );
  });

  it("식단에 없는 칸을 가리키면 오류를 던진다 (넘긴 쪽의 실수)", () => {
    expect(() =>
      candidatesFor(BASE_PLAN, { date: "2026-12-07", slot: "lunch" }),
    ).toThrow();
  });

  it("식단에 든 레시피가 풀에 없으면 오류를 던진다 (넘긴 쪽의 실수)", () => {
    const pool = SEED_POOL.filter(
      (recipe) => recipe.name !== "소고기 안심 + 밥",
    );
    expect(() =>
      candidatesFor(BASE_PLAN, { date: TUE, slot: "lunch" }, { recipes: pool }),
    ).toThrow();
  });
});
