import { describe, expect, it, vi } from "vitest";
import {
  getRecipeEditView,
  getRecipeListView,
  setRecipeActive,
  updateRecipe,
} from "../../../../../../data/recipes.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../../../data/testing/route-test-database.ts";
import { regenerateWeekPlan } from "../../../../../../data/week-plan.ts";
import type { WeekPlanSuccess } from "../../../../../../domain/api-responses.ts";
import type { Slot } from "../../../../../../domain/recipe.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../../../../_shared/testing/route-request.ts";

// B2-03 5·6·7번 (구현 뒤 추가된 조건): 레시피가 모자랄 때의 새로 짜기, 확정을 다시 부를 때, 새로 짜기를 거의 동시에 두 번.
// 실제 route.ts의 POST(새로 짜기·확정)와 GET(B2-02)을 부른다. 7번은 시드를 넘겨야 결과를 비교할 수 있어 data/ 함수로 본다.

vi.mock(
  "../../../../../../db/client.ts",
  async () =>
    (await import("../../../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { POST: regenerate } = await import("./route.ts");
const { POST: confirm } = await import("../confirm/route.ts");
const { GET } = await import("../route.ts");

const TODAY = "2026-12-02";
const NEXT_WEEK = "2026-12-07";
const BANANA_2 = "셰이크 2스쿱 + 바나나";

const DRAFT: WeekDays = {
  mon: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
  tue: ["소고기 안심 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
  wed: ["오징어볶음 + 밥", BANANA_2, "eat_out"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["두부 김치찌개 + 밥", BANANA_2, "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", BANANA_2, "닭가슴살 스테이크 + 밥"],
};

const test = setUpRouteTestDatabase({ today: TODAY });

async function callRegenerate(weekStart: string) {
  const response = await regenerate(
    jsonRequest("POST", `/api/weeks/${weekStart}/plan/regenerate`, {}),
    routeParams({ weekStart }),
  );
  return { status: response.status, body: await response.json() };
}

async function callConfirm(weekStart: string) {
  const response = await confirm(
    jsonRequest("POST", `/api/weeks/${weekStart}/plan/confirm`, {}),
    routeParams({ weekStart }),
  );
  return { status: response.status, body: await response.json() };
}

async function readPlan(weekStart: string) {
  const response = await GET(
    apiRequest("GET", `/api/weeks/${weekStart}/plan`),
    routeParams({ weekStart }),
  );
  const body: WeekPlanSuccess = await response.json();
  return body.view.plan;
}

/** 칸마다 (날짜, 끼니, 종류, 레시피 이름). 두 식단이 칸마다 같은지 비교할 때 쓴다. */
async function cellsOf(weekStart: string) {
  const plan = await readPlan(weekStart);
  if (plan === null) return null;
  return plan.days.flatMap((day) =>
    day.meals.map((meal) => [
      day.date,
      meal.slot,
      meal.kind,
      meal.recipe?.name ?? null,
    ]),
  );
}

/** 그 슬롯의 활성 레시피를 keep개만 남기고 비활성화한다. */
async function leaveActive(slot: Slot, keep: number): Promise<void> {
  const { groups } = await getRecipeListView(test.userId, test.db);
  const active = (
    groups.find((group) => group.slot === slot)?.recipes ?? []
  ).filter((recipe) => recipe.isActive);
  for (const recipe of active.slice(keep)) {
    const result = await setRecipeActive(
      test.userId,
      { recipeId: recipe.id, isActive: false },
      test.db,
    );
    expect(result.ok).toBe(true);
  }
}

/** 점심·저녁 둘 다인 레시피를 모두 저녁만으로 바꾼다 (레시피 수정 data 함수로). */
async function narrowBothToDinner(): Promise<void> {
  const { sections } = await getRecipeListView(test.userId, test.db);
  for (const item of sections?.[0]?.recipes ?? []) {
    if (item.meals?.length !== 2) continue;
    const view = await getRecipeEditView(test.userId, item.id, test.db);
    if (view === null) throw new Error("레시피가 없다");
    const { recipe } = view;
    const result = await updateRecipe(
      test.userId,
      {
        recipeId: recipe.id,
        meals: ["dinner"],
        name: recipe.name,
        mainProtein: recipe.mainProtein,
        kcal: recipe.kcal,
        proteinG: recipe.proteinG,
        ingredients: recipe.lines.map((line) => ({
          kind: "existing" as const,
          ingredientId: line.ingredientId,
          amount: line.amount,
        })),
      },
      test.db,
    );
    expect(result.ok).toBe(true);
  }
}

describe("B2-03 5번: 활성 레시피가 모자라면 거절하고 아무것도 저장하지 않는다", () => {
  it("활성 점심 1개: 식단이 없는 주는 lunch_recipes_too_few이고 식단이 생기지 않는다", async () => {
    await leaveActive("lunch", 1);
    expect(await callRegenerate(NEXT_WEEK)).toEqual({
      status: 200,
      body: { ok: false, reason: "lunch_recipes_too_few" },
    });
    expect(await readPlan(NEXT_WEEK)).toBeNull();
  });

  it("활성 점심 1개: 이미 초안이 있으면 그 초안이 칸마다 그대로다", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DRAFT });
    const before = await cellsOf(NEXT_WEEK);
    await leaveActive("lunch", 1);
    expect((await callRegenerate(NEXT_WEEK)).body).toEqual({
      ok: false,
      reason: "lunch_recipes_too_few",
    });
    expect(await cellsOf(NEXT_WEEK)).toEqual(before);
    expect((await readPlan(NEXT_WEEK))?.status).toBe("draft");
  });

  it("활성 저녁 1개는 dinner_recipes_too_few다", async () => {
    await leaveActive("dinner", 1);
    expect((await callRegenerate(NEXT_WEEK)).body).toEqual({
      ok: false,
      reason: "dinner_recipes_too_few",
    });
  });

  it("활성 점심 2개(바로 위 경계)면 거절하지 않는다", async () => {
    // B3-23 뒤 시드의 둘 다 9개는 점심에도 저녁에도 세므로, 저녁 풀을 그대로 두려고 저녁만으로 바꾼 뒤 점심을 줄인다
    await narrowBothToDinner();
    await leaveActive("lunch", 2);
    const result = await callRegenerate(NEXT_WEEK);
    expect(result.status).toBe(200);
    expect(result.body.ok).toBe(true);
    expect(await readPlan(NEXT_WEEK)).not.toBeNull();
  });
});

describe("B2-03 6번: 확정을 다시 부른다", () => {
  it("확정된 주에 확정을 두 번 더 불러도 200 ok이고, 주는 확정 그대로이며 칸도 바뀌지 않는다", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DRAFT });
    expect(await callConfirm(NEXT_WEEK)).toEqual({
      status: 200,
      body: { ok: true },
    });
    const cells = await cellsOf(NEXT_WEEK);
    for (let i = 0; i < 2; i += 1) {
      expect(await callConfirm(NEXT_WEEK)).toEqual({
        status: 200,
        body: { ok: true },
      });
    }
    expect((await readPlan(NEXT_WEEK))?.status).toBe("confirmed");
    expect(await cellsOf(NEXT_WEEK)).toEqual(cells);
  });

  it("식단이 없는 주에 확정을 부르면 200 no_plan이고 식단이 생기지 않는다", async () => {
    expect(await callConfirm(NEXT_WEEK)).toEqual({
      status: 200,
      body: { ok: false, reason: "no_plan" },
    });
    expect(await readPlan(NEXT_WEEK)).toBeNull();
  });
});

describe("B2-03 7번: 같은 주에 새로 짜기를 거의 동시에 두 번", () => {
  const SEED_A = 11;
  const SEED_B = 22;

  async function runWith(seed: number) {
    const result = await regenerateWeekPlan(test.userId, NEXT_WEEK, test.db, {
      today: TODAY,
      seed,
    });
    expect(result.ok).toBe(true);
    return cellsOf(NEXT_WEEK);
  }

  it("주의 식단은 하나이고, 칸마다 두 결과 중 하나와 같다 (반쯤 섞이지 않는다)", async () => {
    // 각 시드가 홀로 만드는 식단 (외식·스킵·기억이 없어 처음 짜기와 다시 짜기가 같다)
    const planA = await runWith(SEED_A);
    const planB = await runWith(SEED_B);
    expect(planA).not.toEqual(planB);
    expect(await runWith(SEED_A)).toEqual(planA);

    const [first, second] = await Promise.all([
      regenerateWeekPlan(test.userId, NEXT_WEEK, test.db, {
        today: TODAY,
        seed: SEED_A,
      }),
      regenerateWeekPlan(test.userId, NEXT_WEEK, test.db, {
        today: TODAY,
        seed: SEED_B,
      }),
    ]);
    expect(first.ok && second.ok).toBe(true);

    const cells = await cellsOf(NEXT_WEEK);
    expect(cells).toHaveLength(21);
    expect([planA, planB]).toContainEqual(cells);
  });
});
