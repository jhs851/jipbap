import { describe, expect, it } from "vitest";
import { judgeWeekPlan } from "./judge-week-plan.ts";
import type { MealRef, PlanItem, WeekPlan } from "./plan.ts";
import { servesSlot } from "./recipe.ts";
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
// 이 파일의 후보 목록은 끼니를 옮기기 전(v3 C-3 전) 시드 풀 기준이다. 옮긴 풀의 교체 후보는 swap-candidates.b3-24.test.ts.
import {
  deactivate,
  LEGACY_SEED_POOL as SEED_POOL,
  legacySeedRecipe as seedRecipe,
} from "./testing/seed-pool.ts";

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
        staysMissed: false,
      },
      {
        recipeId: seedRecipe("lunch", "차돌박이 숙주볶음 + 밥").id,
        snackChange: null,
        staysMissed: false,
      },
      {
        recipeId: seedRecipe("lunch", "두부 김치찌개 + 밥").id,
        snackChange: null,
        staysMissed: false,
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
          expect(servesSlot(recipe?.meal ?? "snack", item.slot)).toBe(true);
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

describe("B-12 5번 [규칙 8]: 지금 기준 충족인 날에는 어떤 후보를 넣어도 그 날은 기준 충족이다 (Q5)", () => {
  // 지금 "기준 벗어남"인 날의 칸은 이 조건 대신 11번을 따른다 (Q5 변경). 아래 "B-12 11번"에서 검사한다.
  it("생성한 식단 20개의 기준 충족인 모든 날의 모든 칸: 후보를 넣으면(간식 변경 포함) 그 날이 기준 충족이고, 넣어도 기준 벗어남이라는 표시가 없다", () => {
    let checked = 0;
    for (const { plan, days } of generateForSeeds(SEEDS.slice(0, 20))) {
      for (const item of plan.items) {
        const today = days.find((day) => day.date === item.date);
        if (today?.verdict.status !== "met") continue;

        for (const candidate of candidatesFor(plan, item)) {
          expect(candidate.staysMissed).toBe(false);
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
        staysMissed: false,
      },
      {
        recipeId: seedRecipe("lunch", "오징어볶음 + 밥").id,
        snackChange: { fromRecipeId: fromEgg, toRecipeId: toBanana },
        staysMissed: false,
      },
      {
        recipeId: seedRecipe("lunch", "새우 볶음 + 밥").id,
        snackChange: { fromRecipeId: fromEgg, toRecipeId: toBanana },
        staysMissed: false,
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
  it("기준 단백질 200 g에서 단백질이 가장 많은 점심이 든 날: 다른 점심은 전부 지금보다 멀어져서 후보가 없고 오류도 나지 않는다", () => {
    // 화요일: 소고기 등심(720/60) + 2스쿱 바나나(340/50) + 연어 구이(675/55) = 1,735 kcal / 165 g. 하한 180 g에 못 미친다.
    // 다른 점심은 전부 단백질이 60 g보다 적어서 넣으면 지금보다 멀어진다 (지금 "기준 벗어남"인 날의 조건은 11번이다).
    const plan = planWith({
      mon: ["제육볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
      tue: ["소고기 등심 + 밥", BANANA_2, "연어 구이 + 밥"],
    });
    const result = findSwapCandidates({
      plan,
      target: { date: TUE, slot: "lunch" },
      recipes: SEED_POOL,
      standard: { ...DEFAULT_SETTINGS, dailyProteinG: 200 },
      boundary: NO_BOUNDARY,
    });
    expect(result).toEqual({ ok: true, candidates: [] });
  });

  it("기준 충족인 날에서 규칙 2·3·5를 지키는 다른 레시피가 없으면 빈 목록이다", () => {
    // 화요일 간식: 안심(650/53) + 닭가슴살(655/65)인 날에 1스쿱 간식은 칼로리가 모자란다.
    // 2스쿱 사과를 비활성으로 두면 기준을 맞추는 간식은 지금 든 2스쿱 바나나뿐이다.
    const plan = planWith({
      tue: ["소고기 안심 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
    });
    expect(
      candidatesFor(
        plan,
        { date: TUE, slot: "snack" },
        { recipes: deactivate(SEED_POOL, APPLE_2) },
      ),
    ).toEqual([]);
  });

  it("그 끼니에 다른 활성 레시피가 없어도 빈 목록이다", () => {
    const pool = SEED_POOL.map((recipe) =>
      recipe.meal === "snack" && recipe.name !== BANANA_1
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

// 기준 단백질 200 g(하한 180 g). 시드 풀로는 어떤 조합도 180 g에 닿지 못한다 (최대 60 + 50 + 65 = 175 g).
const HIGH_PROTEIN = { ...DEFAULT_SETTINGS, dailyProteinG: 200 };

function verdictOf(plan: WeekPlan, date: string, standard = HIGH_PROTEIN) {
  const verdict = judgeWeekPlan(plan, SEED_POOL, standard).find(
    (day) => day.date === date,
  )?.verdict;
  if (verdict === undefined) throw new Error(`식단에 없는 날짜: ${date}`);
  return verdict;
}

describe("B-12 11번 (Q5 변경): 지금 기준 벗어남인 날에는 지금보다 나빠지지 않는 레시피가 후보다", () => {
  // 수요일: 제육볶음(700/45) + 2스쿱 바나나(340/50) + 연어 구이(675/55) = 1,715 kcal / 150 g. 단백질 부족이다.
  // 이웃한 화요일과 목요일은 수요일 점심 후보의 이름과 겹치지 않게 둔다.
  const neighbors: Partial<Record<Weekday, DaySpec>> = {
    tue: ["두부 김치찌개 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
    thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  };
  const porkDay = planWith({
    ...neighbors,
    wed: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
  });
  const sirloinDay = planWith({
    ...neighbors,
    wed: ["소고기 등심 + 밥", BANANA_2, "연어 구이 + 밥"],
  });
  const target = { date: WED, slot: "lunch" } as const;
  const high = { standard: HIGH_PROTEIN };

  it("출발점: 그 날은 1,715 kcal / 150 g으로 단백질 부족이다", () => {
    expect(verdictOf(porkDay, WED)).toEqual({
      kcal: 1715,
      proteinG: 150,
      status: "missed",
      reasons: ["protein_low"],
    });
  });

  it('점심이 "제육볶음 + 밥"인 날의 점심 후보에 "소고기 등심 + 밥"(165 g)과 "소고기 안심 + 밥"(158 g)이 있다', () => {
    const names = namesOf(candidatesFor(porkDay, target, high));
    expect(names).toContain("소고기 등심 + 밥");
    expect(names).toContain("소고기 안심 + 밥");
  });

  it('점심이 "소고기 등심 + 밥"인 날(1,735 kcal / 165 g)의 점심 후보에 "제육볶음 + 밥"(150 g)과 "소고기 안심 + 밥"(158 g)은 없다', () => {
    expect(verdictOf(sirloinDay, WED)).toMatchObject({
      kcal: 1735,
      proteinG: 165,
      status: "missed",
    });
    const names = namesOf(candidatesFor(sirloinDay, target, high));
    expect(names).not.toContain("제육볶음 + 밥");
    expect(names).not.toContain("소고기 안심 + 밥");
  });

  it("벗어난 정도가 지금과 같은 레시피도 후보다", () => {
    // 차돌박이 숙주볶음(750/45)은 제육볶음과 단백질이 같고 칼로리는 범위 안이라 벗어난 정도가 같다.
    // 목요일 점심이 차돌박이면 규칙 2로 빠지므로 목요일을 다른 메뉴로 둔다.
    const plan = planWith({
      ...neighbors,
      wed: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
      thu: ["소고기 안심 + 밥", BANANA_2, "대구 구이 + 밥"],
    });
    expect(namesOf(candidatesFor(plan, target, high))).toContain(
      "차돌박이 숙주볶음 + 밥",
    );
  });

  it("후보를 넣은 뒤의 벗어난 정도는 모두 지금 이하이고, 후보가 아닌 레시피는 규칙 2·3에 걸리거나 지금보다 멀어진다", () => {
    const before = verdictOf(porkDay, WED);
    const candidates = candidatesFor(porkDay, target, high);
    expect(candidates.length).toBeGreaterThan(0);
    for (const candidate of candidates) {
      const after = verdictOf(applyCandidate(porkDay, target, candidate), WED);
      // 단백질만 모자란 날이라 단백질이 줄지 않고 칼로리가 범위 안이면 나빠지지 않은 것이다.
      expect(after.proteinG, nameOf(candidate.recipeId)).toBeGreaterThanOrEqual(
        before.proteinG,
      );
      expect(after.reasons).not.toContain("kcal_low");
      expect(after.reasons).not.toContain("kcal_high");
    }
    // 오징어볶음과 새우 볶음은 같은 날 저녁 연어와 해산물로 겹쳐 규칙 3에 걸린다.
    const names = namesOf(candidates);
    expect(names).not.toContain("오징어볶음 + 밥");
    expect(names).not.toContain("새우 볶음 + 밥");
  });

  it("규칙 2·3은 기준 벗어남인 날에도 그대로 지킨다", () => {
    // 화요일 점심을 등심으로 두면 수요일 점심 후보에서 등심이 빠진다.
    const plan = planWith({
      ...neighbors,
      tue: ["소고기 등심 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
      wed: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
    });
    expect(namesOf(candidatesFor(plan, target, high))).not.toContain(
      "소고기 등심 + 밥",
    );
  });

  it("간식 칸도 같다: 지금보다 멀어지는 간식은 후보가 아니다", () => {
    // 지금 간식 2스쿱 바나나(50 g). 2스쿱 사과(50 g, 1,705 kcal)는 같은 정도라 후보이고, 1스쿱 간식은 단백질이 줄어 빠진다.
    const candidates = candidatesFor(
      porkDay,
      { date: WED, slot: "snack" },
      high,
    );
    expect(namesOf(candidates)).toEqual([APPLE_2]);
    expect(candidates[0].staysMissed).toBe(true);
  });

  it("기본 설정에서 기준 벗어남인 날: 넣으면 기준 충족이 되는 후보가 먼저, 넣어도 벗어남인 후보가 뒤에 온다", () => {
    // 수요일: 새우 볶음(620/45) + 1스쿱 바나나(220/25) + 대구 구이(625/58) = 1,465 kcal / 128 g. 칼로리와 단백질이 모두 부족하다.
    const plan = planWith({
      ...neighbors,
      wed: ["새우 볶음 + 밥", BANANA_1, "돼지 목살 구이 + 밥"],
      thu: ["소고기 안심 + 밥", BANANA_2, "대구 구이 + 밥"],
    });
    expect(verdictOf(plan, WED, DEFAULT_SETTINGS).status).toBe("missed");
    const candidates = candidatesFor(plan, target);
    const flags = candidates.map((candidate) => candidate.staysMissed);
    expect(flags).toEqual([...flags].sort((a, b) => Number(a) - Number(b)));
    for (const candidate of candidates) {
      const after = verdictOf(
        applyCandidate(plan, target, candidate),
        WED,
        DEFAULT_SETTINGS,
      );
      expect(after.status === "missed", nameOf(candidate.recipeId)).toBe(
        candidate.staysMissed,
      );
    }
    expect(flags).toContain(false);
  });
});

describe("B-12 12번 (Q5 변경): 지금 기준 충족인 날의 후보 규칙은 그대로다", () => {
  it('저녁이 "새우 + 두부 + 밥"인 기준 충족 날의 점심 후보에 "소고기 안심 + 밥"은 없다 (어떤 간식으로도 최대 1,615 kcal)', () => {
    const plan = planWith({
      mon: ["제육볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
      tue: ["소고기 등심 + 밥", BANANA_2, "새우 + 두부 + 밥"],
    });
    expect(verdictOf(plan, TUE, DEFAULT_SETTINGS).status).toBe("met");
    const candidates = candidatesFor(plan, { date: TUE, slot: "lunch" });
    expect(namesOf(candidates)).not.toContain("소고기 안심 + 밥");
    expect(candidates.every((candidate) => !candidate.staysMissed)).toBe(true);
  });
});

describe("B-12 13번 (Q5 변경): 후보마다 넣은 뒤에도 기준 벗어남인지가 함께 온다", () => {
  it("기준 단백질 200 g의 기준 벗어남인 날: 후보 전부가 넣어도 기준 벗어남이라고 온다", () => {
    const plan = planWith({
      tue: ["두부 김치찌개 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
      wed: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
    });
    const target = { date: WED, slot: "lunch" } as const;
    const candidates = candidatesFor(plan, target, {
      standard: HIGH_PROTEIN,
    });
    expect(candidates.length).toBeGreaterThan(0);
    for (const candidate of candidates) {
      expect(candidate.staysMissed).toBe(true);
      expect(candidate.snackChange).toBeNull();
      expect(
        verdictOf(applyCandidate(plan, target, candidate), WED).status,
      ).toBe("missed");
    }
  });

  it("판정 제외로 남는 날의 후보는 아니라고 온다", () => {
    const candidates = candidatesFor(BASE_PLAN, { date: SUN, slot: "dinner" });
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates.every((candidate) => !candidate.staysMissed)).toBe(true);
  });
});

describe("B-12 14번: 기준 벗어남인 날에서 간식을 함께 바꾸는 경우", () => {
  // 간식은 그 날을 기준 충족으로 만들 수 있을 때만 함께 바꾼다. 넣어도 기준 벗어남으로 남는 후보는 간식을 건드리지 않는다.
  // 수요일: 차돌박이 숙주볶음(750/45) + 1스쿱 계란(190/31) + 대구 구이(625/58) = 1,565 kcal / 134 g. 둘 다 부족하다.
  const plan = planWith({
    tue: ["두부 김치찌개 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
    wed: ["차돌박이 숙주볶음 + 밥", EGG_1, "대구 구이 + 밥"],
    thu: ["소고기 안심 + 밥", BANANA_2, "연어 구이 + 밥"],
  });
  const target = { date: WED, slot: "lunch" } as const;

  it("간식을 바꾸면 기준 충족이 되는 후보에는 바뀔 간식이 들어 있고, 넣어도 기준 벗어남이라는 표시는 없다", () => {
    expect(verdictOf(plan, WED, DEFAULT_SETTINGS).status).toBe("missed");
    const withSnack = candidatesFor(plan, target).filter(
      (candidate) => candidate.snackChange !== null,
    );
    expect(withSnack.length).toBeGreaterThan(0);
    for (const candidate of withSnack) {
      expect(candidate.staysMissed).toBe(false);
      expect(
        verdictOf(
          applyCandidate(plan, target, candidate),
          WED,
          DEFAULT_SETTINGS,
        ).status,
      ).toBe("met");
    }
  });

  it("넣어도 기준 벗어남인 후보에는 간식 변경이 없다", () => {
    for (const standard of [DEFAULT_SETTINGS, HIGH_PROTEIN]) {
      for (const candidate of candidatesFor(plan, target, { standard })) {
        if (candidate.staysMissed) expect(candidate.snackChange).toBeNull();
      }
    }
  });
});

describe("B-12: 외식·스킵 칸과 잘못된 입력", () => {
  it("외식 칸을 가리키면 그 칸을 다시 채울 때 넣을 수 있는 레시피가 나온다 (규칙 2·3을 지키는 것 전부, 기준을 맞추는 것이 먼저)", () => {
    // 수요일 저녁이 외식이다. 견줄 "지금의 벗어난 정도"가 없어서 규칙 2·3을 지키는 저녁이 모두 나온다 (Q5 변경).
    // 빠지는 것: 해산물 셋(점심 오징어와 같은 분류), 닭가슴살(화 저녁), 차돌박이(목 점심과 같은 이름).
    const plan = planWith({ wed: ["오징어볶음 + 밥", BANANA_2, "eat_out"] });
    const candidates = candidatesFor(plan, { date: WED, slot: "dinner" });
    expect(namesOf(candidates)).toEqual([
      "돼지 목살 구이 + 밥",
      "소고기 등심 + 밥",
    ]);
    expect(candidates.map((candidate) => candidate.staysMissed)).toEqual([
      false,
      false,
    ]);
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
