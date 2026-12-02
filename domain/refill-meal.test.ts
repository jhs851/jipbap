import { describe, expect, it } from "vitest";
import { judgeWeekPlan } from "./judge-week-plan.ts";
import type { MealRef, WeekPlan } from "./plan.ts";
import { chooseRefill } from "./refill-meal.ts";
import type { Settings, Weekday } from "./settings.ts";
import { buildPlan, type DaySpec } from "./testing/build-plan.ts";
import {
  DEFAULT_SETTINGS,
  NO_BOUNDARY,
  WEEK_START,
} from "./testing/generation-fixtures.ts";
// 이 파일의 채울 레시피는 끼니를 옮기기 전(v3 C-3 전) 시드 풀 기준이다. 옮긴 풀은 swap-candidates.b3-24.test.ts.
import {
  keepOnly,
  LEGACY_SEED_POOL as SEED_POOL,
} from "./testing/seed-pool.ts";

// 외식·스킵 표시를 해제할 때 넣을 레시피 고르기 (B-14 4·10·11번의 순수 함수 부분).
// 저장까지 포함한 검사는 data/meal-change.b14.test.ts에 있다.

const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";
const BANANA_1 = "셰이크 1스쿱 + 바나나";
const EGG_1 = "셰이크 1스쿱 + 삶은 계란";

const BASE_DAYS: Record<Weekday, DaySpec> = {
  mon: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
  tue: ["소고기 안심 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
  wed: ["오징어볶음 + 밥", BANANA_2, "eat_out"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["두부 김치찌개 + 밥", APPLE_2, "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", BANANA_1, "닭가슴살 스테이크 + 밥"],
};
const WED = "2026-12-02";
const WED_DINNER: MealRef = { date: WED, slot: "dinner" };
const HIGH_PROTEIN: Settings = { ...DEFAULT_SETTINGS, dailyProteinG: 200 };

function planWith(days: Partial<Record<Weekday, DaySpec>>): WeekPlan {
  return buildPlan(WEEK_START, { ...BASE_DAYS, ...days });
}

function refill(
  plan: WeekPlan,
  target: MealRef,
  overrides: Partial<Parameters<typeof chooseRefill>[0]> = {},
) {
  const result = chooseRefill({
    plan,
    target,
    recipes: SEED_POOL,
    standard: DEFAULT_SETTINGS,
    boundary: NO_BOUNDARY,
    ...overrides,
  });
  if (!result.ok) throw new Error(result.reason);
  return result.candidate;
}

function nameOf(recipeId: number | undefined): string | undefined {
  return SEED_POOL.find((recipe) => recipe.id === recipeId)?.name;
}

describe("B-14 4번: 해제하면 규칙 2·3·5를 지키는 레시피가 들어간다", () => {
  it("기준을 맞추는 저녁이 있으면 그 가운데 풀에서 앞선 것이 나오고, 간식은 그대로다", () => {
    // 수요일 점심 오징어(해산물). 규칙 2·3을 지키는 저녁은 돼지 목살 구이와 소고기 등심이고 둘 다 기준을 맞춘다.
    const candidate = refill(planWith({}), WED_DINNER);
    expect(nameOf(candidate?.recipeId)).toBe("돼지 목살 구이 + 밥");
    expect(candidate).toMatchObject({ snackChange: null, staysMissed: false });
  });

  it("지금 간식으로는 안 되고 간식을 바꾸면 기준이 맞을 때는 간식이 함께 바뀐다", () => {
    // 수요일 간식이 1스쿱 계란(190/31)이면 오징어(650/50) + 목살 구이(695/58) = 1,535 kcal로 모자란다.
    const candidate = refill(
      planWith({ wed: ["오징어볶음 + 밥", EGG_1, "eat_out"] }),
      WED_DINNER,
    );
    expect(candidate?.staysMissed).toBe(false);
    expect(nameOf(candidate?.snackChange?.fromRecipeId)).toBe(EGG_1);
    expect(nameOf(candidate?.snackChange?.toRecipeId)).toBeDefined();
  });

  it("간식을 바꾸지 않아도 되는 레시피가 있으면 그쪽을 먼저 고른다", () => {
    // 2스쿱 사과(330/50)에서: 목살 구이는 650 + 330 + 695 = 1,675로 그대로 맞는다.
    const candidate = refill(
      planWith({ wed: ["오징어볶음 + 밥", APPLE_2, "eat_out"] }),
      WED_DINNER,
    );
    expect(candidate?.snackChange).toBeNull();
  });

  it("규칙 2·3을 지키는 레시피가 없으면 null이다 (해제 거절)", () => {
    // 저녁 풀에 연어 구이만 남기면 점심 오징어와 해산물로 겹친다.
    const candidate = refill(planWith({}), WED_DINNER, {
      recipes: keepOnly(SEED_POOL, "dinner", "연어 구이 + 밥"),
    });
    expect(candidate).toBeNull();
  });

  it("치팅 칸은 고를 수 없다", () => {
    expect(
      chooseRefill({
        plan: planWith({}),
        target: { date: "2026-12-06", slot: "lunch" },
        recipes: SEED_POOL,
        standard: DEFAULT_SETTINGS,
        boundary: NO_BOUNDARY,
      }),
    ).toEqual({ ok: false, reason: "cheat_cell" });
  });
});

describe("B-14 10·11번 (Q5 변경, N11 추천안): 기준을 맞추는 레시피가 없어도 가장 가까운 레시피가 들어간다", () => {
  it("기준 단백질 200 g: 규칙 2·3을 지키는 저녁 가운데 넣은 뒤 벗어난 정도가 가장 작은 것이 나온다", () => {
    // 후보는 돼지 목살 구이(695/58)와 소고기 등심(755/65). 등심을 넣으면 165 g, 목살 구이는 158 g이라 등심이 더 가깝다.
    const plan = planWith({});
    const candidate = refill(plan, WED_DINNER, { standard: HIGH_PROTEIN });
    expect(nameOf(candidate?.recipeId)).toBe("소고기 등심 + 밥");
    expect(candidate).toMatchObject({ snackChange: null, staysMissed: true });

    const filled: WeekPlan = {
      ...plan,
      items: plan.items.map((item) =>
        item.date === WED && item.slot === "dinner" && candidate !== null
          ? { ...item, kind: "recipe", recipeId: candidate.recipeId }
          : item,
      ),
    };
    const verdict = judgeWeekPlan(filled, SEED_POOL, HIGH_PROTEIN).find(
      (day) => day.date === WED,
    )?.verdict;
    expect(verdict).toMatchObject({ proteinG: 165, status: "missed" });
  });

  it("넣은 뒤에도 판정 제외인 날(간식이 스킵)은 규칙 2·3을 지키는 것 가운데 풀에서 앞선 것이다", () => {
    const candidate = refill(
      planWith({ wed: ["오징어볶음 + 밥", "skip", "eat_out"] }),
      WED_DINNER,
      { standard: HIGH_PROTEIN },
    );
    expect(nameOf(candidate?.recipeId)).toBe("돼지 목살 구이 + 밥");
    expect(candidate?.staysMissed).toBe(false);
  });
});
