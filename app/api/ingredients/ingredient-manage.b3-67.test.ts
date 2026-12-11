import { describe, expect, it, vi } from "vitest";
import { getIngredientDetail } from "../../../data/ingredient-manage.ts";
import { addRecipe, getRecipeEditView } from "../../../data/recipes.ts";
import { setUpRouteTestDatabase } from "../../../data/testing/route-test-database.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../_shared/testing/route-request.ts";

// 묶음 바 재료 관리의 앱용 API (B3-67·B3-68, docs/api-v3.md 13장). 규칙과 계산은 data/ingredient-manage.b3-6x.test.ts가 본다.
// 여기서는 주소·본문·응답 모양, 400·200 거절, 두 사용자(B3-67 8번·B3-68 7번)를 본다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const manageRoute = await import("./manage/route.ts");
const ingredientRoute = await import("./[ingredientId]/route.ts");
const deletePreviewRoute = await import(
  "./[ingredientId]/delete-preview/route.ts"
);
const unitPreviewRoute = await import("./[ingredientId]/unit-preview/route.ts");
const unitRoute = await import("./[ingredientId]/unit/route.ts");

const test = setUpRouteTestDatabase({ today: "2026-12-09" });

async function respond(response: Promise<Response>) {
  const settled = await response;
  return { status: settled.status, body: await settled.json() };
}

/** X(test.userId)의 새 레시피 "간장 목살"과 그 새 재료 간장(g, 100 g당 53 kcal). 간장 id와 레시피 id. */
async function addSoyRecipe() {
  const view = await getRecipeEditView(
    test.userId,
    await test.recipeId("lunch", "제육볶음 + 밥"),
    test.db,
  );
  const pork = view?.ingredients.find((item) => item.name === "목살")?.id;
  const added = await addRecipe(
    test.userId,
    {
      slot: "dinner",
      name: "간장 목살",
      mainProtein: "pork",
      kcal: 500,
      proteinG: 30,
      ingredients: [
        { kind: "existing", ingredientId: pork, amount: 150 },
        {
          kind: "new",
          name: "간장",
          category: "veg_seasoning",
          unit: "g",
          coupangQuery: null,
          amount: 15,
          nutrition: { kcal: 53, proteinG: 7.9, carbG: 6.1, fatG: 0.1 },
        },
      ],
    },
    test.db,
  );
  if (!added.ok) throw new Error("레시피를 만들지 못했다");
  const detail = await getRecipeEditView(test.userId, added.recipeId, test.db);
  const soy = detail?.ingredients.find((item) => item.name === "간장")?.id;
  if (soy === undefined) throw new Error("간장이 없다");
  return { soy, recipeId: added.recipeId };
}

const params = (ingredientId: number | string) =>
  routeParams({ ingredientId: String(ingredientId) });

describe("GET /api/ingredients/manage, GET /api/ingredients/{id}", () => {
  it("목록과 재료 화면 값이 온다", async () => {
    const { soy, recipeId } = await addSoyRecipe();
    const list = await respond(
      manageRoute.GET(apiRequest("GET", "/api/ingredients/manage")),
    );
    expect(list.status).toBe(200);
    expect(list.body.ok).toBe(true);
    expect(list.body.view.ingredients).toContainEqual({
      id: soy,
      name: "간장",
      category: "veg_seasoning",
      unit: "g",
      isStaple: false,
      isFixedStaple: false,
      recipeCount: 1,
      blankRecipeCount: 0,
    });

    expect(
      await respond(
        ingredientRoute.GET(
          apiRequest("GET", `/api/ingredients/${soy}`),
          params(soy),
        ),
      ),
    ).toEqual({
      status: 200,
      body: {
        ok: true,
        view: {
          id: soy,
          name: "간장",
          category: "veg_seasoning",
          unit: "g",
          isStaple: false,
          isFixedStaple: false,
          recipeCount: 1,
          blankRecipeCount: 0,
          nutrition: {
            kcal: 53,
            proteinG: 7.9,
            carbG: 6.1,
            fatG: 0.1,
            basis: { amount: 100, unit: "g" },
          },
          coupangProduct: null,
          packSize: null,
          recipes: [
            {
              id: recipeId,
              name: "간장 목살",
              meals: ["dinner"],
              mainProtein: "pork",
              twoMeals: false,
              isActive: true,
              inTrash: false,
              line: { kind: "amount", amount: 15, unit: "g" },
            },
          ],
        },
      },
    });
  });

  it("숫자가 아닌 id는 400 invalid_input, 없는 재료는 200 not_found", async () => {
    expect(
      await respond(
        ingredientRoute.GET(
          apiRequest("GET", "/api/ingredients/abc"),
          params("abc"),
        ),
      ),
    ).toEqual({
      status: 400,
      body: { ok: false, reason: "invalid_input" },
    });
    expect(
      await respond(
        ingredientRoute.GET(
          apiRequest("GET", "/api/ingredients/999999"),
          params(999999),
        ),
      ),
    ).toEqual({
      status: 200,
      body: { ok: false, reason: "not_found" },
    });
  });
});

describe("지우기: GET …/delete-preview, DELETE /api/ingredients/{id}", () => {
  it("미리 보기의 바뀔 값과 지운 뒤 값이 같고, 응답에 다시 계산한 수가 온다", async () => {
    const { soy, recipeId } = await addSoyRecipe();
    const preview = await respond(
      deletePreviewRoute.GET(
        apiRequest("GET", `/api/ingredients/${soy}/delete-preview`),
        params(soy),
      ),
    );
    expect(preview.status).toBe(200);
    expect(preview.body.view.recipes).toEqual([
      expect.objectContaining({
        id: recipeId,
        before: { kcal: 500, proteinG: 30, carbG: null, fatG: null },
        after: { kcal: 341, proteinG: 26, carbG: 0, fatG: 25 },
      }),
    ]);

    expect(
      await respond(
        ingredientRoute.DELETE(
          apiRequest("DELETE", `/api/ingredients/${soy}`),
          params(soy),
        ),
      ),
    ).toEqual({
      status: 200,
      body: { ok: true, recalculatedCount: 1, keptCount: 0 },
    });
    const after = await getRecipeEditView(test.userId, recipeId, test.db);
    expect(after?.recipe).toMatchObject({
      kcal: 341,
      proteinG: 26,
      carbG: 0,
      fatG: 25,
      carbFatEstimated: false,
    });
    expect(
      await respond(
        ingredientRoute.DELETE(
          apiRequest("DELETE", `/api/ingredients/${soy}`),
          params(soy),
        ),
      ),
    ).toEqual({
      status: 200,
      body: { ok: false, reason: "not_found" },
    });
  });
});

describe("단위 바꾸기: GET …/unit-preview?unit=, PUT …/unit", () => {
  it("미리 보기와 바꾸기, 같은 단위, 틀린 단위", async () => {
    const { soy, recipeId } = await addSoyRecipe();
    const preview = await respond(
      unitPreviewRoute.GET(
        apiRequest("GET", `/api/ingredients/${soy}/unit-preview?unit=ml`),
        params(soy),
      ),
    );
    expect(preview.body).toMatchObject({
      ok: true,
      view: { from: "g", to: "ml", same: false },
    });
    expect(
      (
        await respond(
          unitPreviewRoute.GET(
            apiRequest("GET", `/api/ingredients/${soy}/unit-preview?unit=none`),
            params(soy),
          ),
        )
      ).body.view.to,
    ).toBeNull();
    expect(
      await respond(
        unitPreviewRoute.GET(
          apiRequest("GET", `/api/ingredients/${soy}/unit-preview?unit=kg`),
          params(soy),
        ),
      ),
    ).toEqual({ status: 200, body: { ok: false, reason: "invalid_input" } });
    expect(
      await respond(
        unitPreviewRoute.GET(
          apiRequest("GET", `/api/ingredients/${soy}/unit-preview`),
          params(soy),
        ),
      ),
    ).toEqual({ status: 200, body: { ok: false, reason: "invalid_input" } });

    expect(
      await respond(
        unitRoute.PUT(
          jsonRequest("PUT", `/api/ingredients/${soy}/unit`, { unit: "ml" }),
          params(soy),
        ),
      ),
    ).toEqual({
      status: 200,
      body: {
        ok: true,
        changed: true,
        unit: "ml",
        recipeCount: 1,
        recalculatedCount: 1,
        keptCount: 0,
      },
    });
    const line = (
      await getRecipeEditView(test.userId, recipeId, test.db)
    )?.recipe.lines.find((item) => item.ingredientId === soy);
    expect(line).toEqual({
      ingredientId: soy,
      amount: null,
      amountBlank: true,
      previousAmount: { amount: 15, unit: "g" },
    });
    expect(
      await respond(
        unitRoute.PUT(
          jsonRequest("PUT", `/api/ingredients/${soy}/unit`, { unit: "ml" }),
          params(soy),
        ),
      ),
    ).toEqual({
      status: 200,
      body: {
        ok: true,
        changed: false,
        unit: "ml",
        recipeCount: 0,
        recalculatedCount: 0,
        keptCount: 0,
      },
    });
    expect(
      await respond(
        unitRoute.PUT(
          jsonRequest("PUT", `/api/ingredients/${soy}/unit`, { unit: "kg" }),
          params(soy),
        ),
      ),
    ).toEqual({ status: 200, body: { ok: false, reason: "invalid_input" } });
    expect(
      await respond(
        unitRoute.PUT(
          jsonRequest("PUT", "/api/ingredients/abc/unit", { unit: "ml" }),
          params("abc"),
        ),
      ),
    ).toEqual({ status: 400, body: { ok: false, reason: "invalid_input" } });
  });
});

describe("두 사용자 (B3-67 8번, B3-68 7번)", () => {
  it("Y의 세션으로 X의 재료 번호를 부르면 모두 없는 재료와 같고 X의 재료·레시피 줄이 남는다. Y의 목록에 X의 재료가 없다", async () => {
    const { soy, recipeId } = await addSoyRecipe();
    const y = await test.signUpApprovedUser("ingredient-manage-y@example.com");
    const asY = { cookie: y.cookie };
    const notFound = { status: 200, body: { ok: false, reason: "not_found" } };

    expect(
      await respond(
        ingredientRoute.GET(
          apiRequest("GET", `/api/ingredients/${soy}`, asY),
          params(soy),
        ),
      ),
    ).toEqual(notFound);
    expect(
      await respond(
        deletePreviewRoute.GET(
          apiRequest("GET", `/api/ingredients/${soy}/delete-preview`, asY),
          params(soy),
        ),
      ),
    ).toEqual(notFound);
    expect(
      await respond(
        unitPreviewRoute.GET(
          apiRequest(
            "GET",
            `/api/ingredients/${soy}/unit-preview?unit=ml`,
            asY,
          ),
          params(soy),
        ),
      ),
    ).toEqual(notFound);
    expect(
      await respond(
        unitRoute.PUT(
          jsonRequest(
            "PUT",
            `/api/ingredients/${soy}/unit`,
            { unit: "ml" },
            asY,
          ),
          params(soy),
        ),
      ),
    ).toEqual(notFound);
    expect(
      await respond(
        ingredientRoute.DELETE(
          apiRequest("DELETE", `/api/ingredients/${soy}`, asY),
          params(soy),
        ),
      ),
    ).toEqual(notFound);
    const yList = await respond(
      manageRoute.GET(apiRequest("GET", "/api/ingredients/manage", asY)),
    );
    expect(yList.body).toEqual({ ok: true, view: { ingredients: [] } });

    expect(await getIngredientDetail(test.userId, soy, test.db)).toMatchObject({
      unit: "g",
      recipeCount: 1,
    });
    expect(
      (
        await getRecipeEditView(test.userId, recipeId, test.db)
      )?.recipe.lines.find((line) => line.ingredientId === soy),
    ).toEqual({ ingredientId: soy, amount: 15 });
  });
});
