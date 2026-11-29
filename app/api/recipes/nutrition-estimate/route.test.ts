import { describe, expect, it, vi } from "vitest";
import { getRecipeListView } from "../../../../data/recipes.ts";
import { setUpRouteTestDatabase } from "../../../../data/testing/route-test-database.ts";
import type { RecipeFormIngredientsSuccess } from "../../../../domain/api-responses.ts";
import {
  apiRequest,
  jsonRequest,
} from "../../_shared/testing/route-request.ts";

// B2-27 재료로 계산 API. 실제 route.ts의 POST를 부른다 (docs/api-v2.md 7.1). 재료 id는 GET /api/ingredients로 찾는다.

vi.mock(
  "../../../../db/client.ts",
  async () =>
    (await import("../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { POST } = await import("./route.ts");
const { GET: GET_INGREDIENTS } = await import("../../ingredients/route.ts");

const test = setUpRouteTestDatabase({ today: "2026-12-02" });

async function ingredientId(name: string): Promise<number> {
  const body: RecipeFormIngredientsSuccess = await (
    await GET_INGREDIENTS(apiRequest("GET", "/api/ingredients"))
  ).json();
  const found = body.view.find((ingredient) => ingredient.name === name);
  if (found === undefined) throw new Error(`재료가 없다: ${name}`);
  return found.id;
}

function estimate(ingredients: unknown) {
  return POST(
    jsonRequest("POST", "/api/recipes/nutrition-estimate", { ingredients }),
  );
}

describe("POST /api/recipes/nutrition-estimate (B2-27)", () => {
  it("4번: 아직 저장하지 않은 새 재료의 값으로 계산한다. 김치(분량 없음)와 값 없는 재료는 목록으로 온다", async () => {
    const response = await estimate([
      {
        kind: "existing",
        ingredientId: await ingredientId("김치"),
        amount: null,
      },
      {
        kind: "new",
        name: "테스트 닭다리",
        category: "protein",
        unit: "g",
        coupangQuery: null,
        amount: 150,
        nutrition: { kcal: 180, proteinG: 18, carbG: 0, fatG: 12 },
        nutritionSource: "직접 입력",
      },
      { kind: "new", name: "테스트 소스", unit: "g", amount: 20 },
    ]);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      ok: true,
      estimate: {
        kcal: 270,
        proteinG: 27,
        carbG: 0,
        fatG: 18,
        noAmountIngredients: ["김치"],
        noNutritionIngredients: ["테스트 소스"],
      },
    });
  });

  it("5번: 계산을 불러도 레시피와 재료가 바뀌지 않는다", async () => {
    const recipes = await getRecipeListView(test.db);
    const ingredients = await (
      await GET_INGREDIENTS(apiRequest("GET", "/api/ingredients"))
    ).json();

    await estimate([
      {
        kind: "new",
        name: "테스트 닭다리",
        unit: "g",
        amount: 150,
        nutrition: { kcal: 180, proteinG: 18, carbG: 0, fatG: 12 },
      },
    ]);

    expect(await getRecipeListView(test.db)).toEqual(recipes);
    expect(
      await (
        await GET_INGREDIENTS(apiRequest("GET", "/api/ingredients"))
      ).json(),
    ).toEqual(ingredients);
  });

  it("줄이 잘못되면 200 invalid_input과 줄 번호가 붙은 오류가 온다", async () => {
    const response = await estimate([
      { kind: "existing", ingredientId: 99999, amount: 1 },
    ]);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
      lineErrors: [
        { line: 0, field: "ingredient", code: "unknown_ingredient" },
      ],
      lineNutritionErrors: [],
    });
  });

  it("6번: AI 잠금과 상관없이 부를 수 있다 (코드가 설정돼 있어도 값 없이 된다)", async () => {
    vi.stubEnv("AI_LOCK_CODE", "test-code-abcdefghijklmnopqrstuvwx");

    expect((await estimate([])).status).toBe(200);
  });

  it("Content-Type이 JSON이 아니면 415다", async () => {
    const response = await POST(
      new Request("http://localhost/api/recipes/nutrition-estimate", {
        method: "POST",
        body: "{}",
        headers: { "Content-Type": "text/plain" },
      }),
    );

    expect(response.status).toBe(415);
  });
});

describe("B2-28 2번: 반영한 재료 값으로 계산한다", () => {
  it('"소고기 안심 + 밥"의 재료(안심 150 g, 현미밥 1개, 김치, 계란 1개)로 계산하면 9장 값 × 분량의 합이고, 분량 없는 재료에 김치가 온다', async () => {
    const response = await estimate([
      {
        kind: "existing",
        ingredientId: await ingredientId("안심"),
        amount: 150,
      },
      {
        kind: "existing",
        ingredientId: await ingredientId("현미밥"),
        amount: 1,
      },
      {
        kind: "existing",
        ingredientId: await ingredientId("김치"),
        amount: null,
      },
      { kind: "existing", ingredientId: await ingredientId("계란"), amount: 1 },
    ]);

    // 안심 100 g당 205 / 19.17 / 0 / 13.14 × 1.5 + 현미밥 175 / 3 / 39 / 1 + 계란 1개 68 / 6.46 / 0.40 / 4.13
    expect(await response.json()).toEqual({
      ok: true,
      estimate: {
        kcal: Math.round(205 * 1.5 + 175 + 68),
        proteinG: Math.round(19.17 * 1.5 + 3 + 6.46),
        carbG: Math.round(0 + 39 + 0.4),
        fatG: Math.round(13.14 * 1.5 + 1 + 4.13),
        noAmountIngredients: ["김치"],
        noNutritionIngredients: [],
      },
    });
  });
});
