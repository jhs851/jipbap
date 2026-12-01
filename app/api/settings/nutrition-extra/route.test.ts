import { describe, expect, it, vi } from "vitest";
import { getRecipeEditView, updateRecipe } from "../../../../data/recipes.ts";
import { saveSettings } from "../../../../data/settings.ts";
import { setUpRouteTestDatabase } from "../../../../data/testing/route-test-database.ts";
import {
  getWeekPlanView,
  regenerateWeekPlan,
} from "../../../../data/week-plan.ts";
import type { SettingsSuccess } from "../../../../domain/api-responses.ts";
import { RATING_REMINDER_DEFAULTS } from "../../../../domain/rating-reminder.ts";
import {
  apiRequest,
  jsonRequest,
  withTestSession,
} from "../../_shared/testing/route-request.ts";

// B2-10 3·4번: 하루 탄수화물·지방 기준(v2 Q40)과 "보여 주기만"(v2 Q10). 실제 route.ts의 PUT과 GET /api/settings를 부른다.

vi.mock(
  "../../../../db/client.ts",
  async () =>
    (await import("../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { PUT } = await import("./route.ts");
const { GET, PUT: PUT_SETTINGS } = await import("../route.ts");
const { PUT: PUT_DISLIKED } = await import("../disliked-ingredients/route.ts");

const TODAY = "2026-12-02";
const THIS_WEEK = "2026-11-30";
const V1_DEFAULTS = {
  dailyKcal: 1800,
  dailyProteinG: 165,
  cheatWeekday: "sun",
  cheatSlot: "lunch",
} as const;

const test = setUpRouteTestDatabase({ today: TODAY });

async function readView(): Promise<SettingsSuccess["view"]> {
  return (
    (await (
      await GET(apiRequest("GET", "/api/settings"))
    ).json()) as SettingsSuccess
  ).view;
}

function saveStandard(body: unknown) {
  return PUT(jsonRequest("PUT", "/api/settings/nutrition-extra", body));
}

describe("B2-10 3번: 설정의 탄수·지방 기준 (v2 Q40)", () => {
  it("기본값은 150 g, 50 g이다 (SPEC 2장)", async () => {
    expect(await readView()).toMatchObject({ dailyCarbG: 150, dailyFatG: 50 });
  });

  it("앱용 API로 저장하고 읽으면 저장한 값이 온다", async () => {
    const response = await saveStandard({ dailyCarbG: 120, dailyFatG: 45 });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      ok: true,
      dailyCarbG: 120,
      dailyFatG: 45,
    });
    expect(await readView()).toMatchObject({ dailyCarbG: 120, dailyFatG: 45 });
  });

  it("웹 설정 화면의 저장(saveSettings)으로 칼로리를 저장해도 이 값은 지워지지 않는다", async () => {
    await saveStandard({ dailyCarbG: 120, dailyFatG: 45 });

    await saveSettings(
      test.userId,
      { ...V1_DEFAULTS, dailyKcal: 2000 },
      test.db,
    );

    expect(await readView()).toMatchObject({
      dailyKcal: 2000,
      dailyCarbG: 120,
      dailyFatG: 45,
    });
  });

  it("앱용 API의 v1 설정 저장과 싫어하는 재료 문장 저장도 이 값을 지우지 않고, 이 저장도 그 값들을 지우지 않는다", async () => {
    await saveStandard({ dailyCarbG: 120, dailyFatG: 45 });
    await PUT_SETTINGS(
      jsonRequest("PUT", "/api/settings", {
        ...V1_DEFAULTS,
        dailyKcal: 2000,
        dailyCarbG: 999,
      }),
    );
    await PUT_DISLIKED(
      jsonRequest("PUT", "/api/settings/disliked-ingredients", {
        text: "오이",
      }),
    );
    await saveStandard({ dailyCarbG: 130, dailyFatG: 45 });

    expect(await readView()).toEqual({
      ...V1_DEFAULTS,
      dailyKcal: 2000,
      dislikedIngredients: "오이",
      dailyCarbG: 130,
      dailyFatG: 45,
      ratingReminders: RATING_REMINDER_DEFAULTS,
    });
  });

  it.each([
    [
      { dailyCarbG: 29, dailyFatG: 50 },
      [{ field: "dailyCarbG", code: "out_of_range" }],
    ],
    [
      { dailyCarbG: 801, dailyFatG: 50 },
      [{ field: "dailyCarbG", code: "out_of_range" }],
    ],
    [
      { dailyCarbG: 150, dailyFatG: 9 },
      [{ field: "dailyFatG", code: "out_of_range" }],
    ],
    [
      { dailyCarbG: 150, dailyFatG: 301 },
      [{ field: "dailyFatG", code: "out_of_range" }],
    ],
    [
      { dailyCarbG: 150.5, dailyFatG: 50 },
      [{ field: "dailyCarbG", code: "not_integer" }],
    ],
    [{ dailyFatG: 50 }, [{ field: "dailyCarbG", code: "required" }]],
  ])("%j는 저장되지 않고 항목별 거절 사유가 온다", async (body, errors) => {
    const response = await saveStandard(body);

    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
      errors,
    });
    expect(await readView()).toMatchObject({ dailyCarbG: 150, dailyFatG: 50 });
  });

  it.each([
    { dailyCarbG: 30, dailyFatG: 10 },
    { dailyCarbG: 800, dailyFatG: 300 },
  ])("경계값 %j는 저장된다", async (body) => {
    expect(await (await saveStandard(body)).json()).toEqual({
      ok: true,
      ...body,
    });
  });

  it("Content-Type이 JSON이 아니면 415다", async () => {
    const response = await PUT(
      new Request("http://localhost/api/settings/nutrition-extra", {
        method: "PUT",
        body: JSON.stringify({ dailyCarbG: 120, dailyFatG: 45 }),
        headers: withTestSession({ "Content-Type": "text/plain" }),
      }),
    );

    expect(response.status).toBe(415);
  });
});

describe("B2-10 4번: 탄수·지방은 식단 생성과 하루 판정에 쓰이지 않는다 (v2 Q10)", () => {
  async function generate() {
    await regenerateWeekPlan(test.userId, THIS_WEEK, test.db, {
      today: TODAY,
      seed: 42,
    });
    return getWeekPlanView(test.userId, THIS_WEEK, test.db, { today: TODAY });
  }

  it("레시피에 탄수·지방을 넣고 기준을 바꿔도, 같은 입력·같은 난수 시드로 만든 식단과 하루 판정이 전과 같다", async () => {
    const before = await generate();

    // 모든 레시피에 큰 탄수·지방 값을 넣고 기준을 가장 낮게 바꾼다 (쓰인다면 결과가 달라질 값)
    const ids = (await test.db.query.recipes.findMany()).map(
      (recipe) => recipe.id,
    );
    for (const id of ids) {
      const edit = await getRecipeEditView(test.userId, id, test.db);
      if (edit === null) throw new Error("레시피가 있어야 한다");
      const saved = await updateRecipe(
        test.userId,
        {
          recipeId: id,
          name: edit.recipe.name,
          mainProtein: edit.recipe.mainProtein,
          kcal: edit.recipe.kcal,
          proteinG: edit.recipe.proteinG,
          carbG: 300,
          fatG: 200,
          ingredients: edit.recipe.lines.map((line) => ({
            kind: "existing" as const,
            ingredientId: line.ingredientId,
            amount: line.amount,
          })),
        },
        test.db,
      );
      expect(saved.ok).toBe(true);
    }
    await saveStandard({ dailyCarbG: 30, dailyFatG: 10 });

    const after = await generate();

    expect(
      after.plan?.days.map((day) => [
        day.verdict,
        day.meals.map((meal) => meal.recipe?.id ?? meal.kind),
      ]),
    ).toEqual(
      before.plan?.days.map((day) => [
        day.verdict,
        day.meals.map((meal) => meal.recipe?.id ?? meal.kind),
      ]),
    );
  });
});
