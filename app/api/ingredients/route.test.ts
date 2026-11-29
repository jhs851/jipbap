import { describe, expect, it, vi } from "vitest";
import { getRecipeFormIngredients } from "../../../data/recipes.ts";
import { setUpRouteTestDatabase } from "../../../data/testing/route-test-database.ts";
import type { RecipeFormIngredientsSuccess } from "../../../domain/api-responses.ts";
import { apiRequest } from "../_shared/testing/route-request.ts";

// B2-07 앱용 API: 레시피 폼용 재료 목록. 실제 route.ts의 GET을 부른다 (docs/api-v2.md 7.1).

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { GET } = await import("./route.ts");

const test = setUpRouteTestDatabase({ today: "2026-12-02" });

describe("GET /api/ingredients (B2-07 6번이 쓰는 폼용 재료 목록)", () => {
  it("웹 레시피 폼이 받는 값(getRecipeFormIngredients)과 같고, 목살의 검색어가 '돼지 목살 구이용'이다", async () => {
    const response = await GET(apiRequest("GET", "/api/ingredients"));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body: RecipeFormIngredientsSuccess = await response.json();
    expect(body).toEqual({
      ok: true,
      view: JSON.parse(JSON.stringify(await getRecipeFormIngredients(test.db))),
    });
    expect(
      body.view.find((ingredient) => ingredient.name === "목살"),
    ).toMatchObject({
      category: "protein",
      unit: "g",
      noAmount: false,
      coupangQuery: "돼지 목살 구이용",
    });
    expect(
      body.view.find((ingredient) => ingredient.name === "김치")?.noAmount,
    ).toBe(true);
  });
});
