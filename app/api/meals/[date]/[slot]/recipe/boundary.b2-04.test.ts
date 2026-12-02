import { describe, expect, it, vi } from "vitest";
import { setRecipeActive } from "../../../../../../data/recipes.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../../../data/testing/route-test-database.ts";
import type { WeekPlanSuccess } from "../../../../../../domain/api-responses.ts";
import type { MealView } from "../../../../../../domain/week-plan-view.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../../../../_shared/testing/route-request.ts";

// B2-04 5번 (구현 뒤 추가된 조건): 교체의 경계와 실패. 실제 route.ts의 PUT과 B2-02의 GET을 부른다.
// 오늘은 2026-12-02(수)다. 이번 주 월·화는 지난 날이지만 과거 주가 아니라 교체된다 (v1 N1).

vi.mock(
  "../../../../../../db/client.ts",
  async () =>
    (await import("../../../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { PUT } = await import("./route.ts");
const { GET } = await import("../../../../weeks/[weekStart]/plan/route.ts");

const TODAY = "2026-12-02";
const LAST_WEEK = "2026-11-23";
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";
const MON = "2026-11-30";
const TUE = "2026-12-01";
const WED = "2026-12-02";
const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";

/** 수요일 저녁 외식, 목요일 점심 스킵. */
const DAYS: WeekDays = {
  mon: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
  tue: ["두부 김치찌개 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
  wed: ["소고기 안심 + 밥", BANANA_2, "eat_out"],
  thu: ["skip", BANANA_2, "대구 구이 + 밥"],
  fri: ["오징어볶음 + 밥", APPLE_2, "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
};

const test = setUpRouteTestDatabase({ today: TODAY });

async function swap(date: string, slot: string, body: unknown) {
  const response = await PUT(
    jsonRequest("PUT", `/api/meals/${date}/${slot}/recipe`, body),
    routeParams({ date, slot }),
  );
  return { status: response.status, body: await response.json() };
}

async function readWeek(weekStart = THIS_WEEK): Promise<WeekPlanSuccess> {
  const response = await GET(
    apiRequest("GET", `/api/weeks/${weekStart}/plan`),
    routeParams({ weekStart }),
  );
  return response.json();
}

function mealOf(body: WeekPlanSuccess, date: string, slot: string): MealView {
  const meal = body.view.plan?.days
    .flatMap((day) => day.meals)
    .find((other) => other.date === date && other.slot === slot);
  if (meal === undefined) throw new Error(`없는 칸: ${date} ${slot}`);
  return meal;
}

function firstCandidate(body: WeekPlanSuccess, date: string, slot: string) {
  const meal = mealOf(body, date, slot);
  if (meal.kind !== "recipe") throw new Error("레시피 칸이어야 한다");
  const [candidate] = meal.swapCandidates;
  if (candidate === undefined) throw new Error("후보가 있어야 한다");
  return candidate.recipe;
}

async function recipeIdOf(slot: "lunch" | "dinner", name: string) {
  return test.recipeId(slot, name);
}

describe("B2-04 5번: 거절되면 칸은 그대로다", () => {
  it("과거 주의 칸은 past_week", async () => {
    await test.insertWeekPlan({ weekStart: LAST_WEEK, days: DAYS });
    const before = mealOf(await readWeek(LAST_WEEK), "2026-11-24", "lunch");
    const recipeId = await recipeIdOf("lunch", "오징어볶음 + 밥");
    expect(await swap("2026-11-24", "lunch", { recipeId })).toEqual({
      status: 200,
      body: { ok: false, reason: "past_week" },
    });
    expect(mealOf(await readWeek(LAST_WEEK), "2026-11-24", "lunch")).toEqual(
      before,
    );
  });

  it("식단이 없는 주의 칸은 no_plan이고 식단이 생기지 않는다", async () => {
    const recipeId = await recipeIdOf("lunch", "오징어볶음 + 밥");
    expect(await swap("2026-12-08", "lunch", { recipeId })).toEqual({
      status: 200,
      body: { ok: false, reason: "no_plan" },
    });
    expect((await readWeek(NEXT_WEEK)).view.plan).toBeNull();
  });

  it("없는 끼니 값 breakfast는 400 invalid_input이다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    const recipeId = await recipeIdOf("lunch", "오징어볶음 + 밥");
    expect(await swap(TUE, "breakfast", { recipeId })).toEqual({
      status: 400,
      body: { ok: false, reason: "invalid_input" },
    });
  });

  it("점심 칸에 저녁 레시피는 not_a_candidate", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    const before = mealOf(await readWeek(), TUE, "lunch");
    // 저녁만인 레시피 (B3-23 뒤 시드의 대구 구이는 점심·저녁 둘 다다)
    const recipeId = await recipeIdOf("dinner", "차돌박이 숙주볶음 + 밥");
    expect(await swap(TUE, "lunch", { recipeId })).toEqual({
      status: 200,
      body: { ok: false, reason: "not_a_candidate" },
    });
    expect(mealOf(await readWeek(), TUE, "lunch")).toEqual(before);
  });

  it("비활성 레시피는 후보에서 빠지고, 보내면 not_a_candidate", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    const candidate = firstCandidate(await readWeek(), TUE, "lunch");
    await setRecipeActive(
      test.userId,
      { recipeId: candidate.id, isActive: false },
      test.db,
    );
    const meal = mealOf(await readWeek(), TUE, "lunch");
    if (meal.kind !== "recipe") throw new Error("레시피 칸이어야 한다");
    expect(meal.swapCandidates.map((other) => other.recipe.id)).not.toContain(
      candidate.id,
    );
    expect(await swap(TUE, "lunch", { recipeId: candidate.id })).toEqual({
      status: 200,
      body: { ok: false, reason: "not_a_candidate" },
    });
    expect(mealOf(await readWeek(), TUE, "lunch")).toEqual(meal);
  });

  it("외식·스킵 칸에 교체를 부르면 not_recipe_cell이고 표시는 그대로다 (v1 함수 그대로)", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    const lunchId = await recipeIdOf("lunch", "오징어볶음 + 밥");
    const dinnerId = await recipeIdOf("dinner", "대구 구이 + 밥");
    expect(await swap(WED, "dinner", { recipeId: dinnerId })).toEqual({
      status: 200,
      body: { ok: false, reason: "not_recipe_cell" },
    });
    expect(await swap("2026-12-03", "lunch", { recipeId: lunchId })).toEqual({
      status: 200,
      body: { ok: false, reason: "not_recipe_cell" },
    });
    const after = await readWeek();
    expect(mealOf(after, WED, "dinner").kind).toBe("eat_out");
    expect(mealOf(after, "2026-12-03", "lunch").kind).toBe("skip");
  });
});

describe("B2-04 5번: 이번 주 안의 지난 날 칸은 교체된다 (v1 N1)", () => {
  it("오늘(수) 전인 월요일 점심을 후보로 바꾸면 저장된다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    const candidate = firstCandidate(await readWeek(), MON, "lunch");
    const result = await swap(MON, "lunch", { recipeId: candidate.id });
    expect(result.status).toBe(200);
    expect(result.body.ok).toBe(true);
    expect(mealOf(await readWeek(), MON, "lunch").recipe?.id).toBe(
      candidate.id,
    );
  });
});
