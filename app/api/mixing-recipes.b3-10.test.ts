import { beforeEach, describe, expect, it, vi } from "vitest";
import { setIngredientCoupangQuery } from "../../data/ingredient-query.ts";
import {
  getRecipeEditView,
  getRecipeFormIngredients,
  getRecipeListView,
} from "../../data/recipes.ts";
import { getStapleSettingsView } from "../../data/staples.ts";
import {
  readCoupangProductRows,
  readIdempotencyKeyOwners,
  readIngredientRow,
} from "../../data/testing/mixing-rows.ts";
import {
  type RouteTestUser,
  setUpRouteTestDatabase,
} from "../../data/testing/route-test-database.ts";
import type { UserId } from "../../domain/account.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "./_shared/testing/route-request.ts";

// B3-10 레시피·재료·쿠팡 상품 영역 두 사용자 섞임 검사 (docs/tickets-v3.md B3-10 1~5번, 설계 1.7·2장).
// X는 setUpRouteTestDatabase의 계정(test.userId, 요청에 저절로 실리는 세션)이고 시드는 X의 것이다.
// Y는 둘째 승인된 계정이다. X의 레시피·재료를 같은 이름 그대로 복사해 Y의 것으로 준다(C 뒤 재료 이름은 사람마다 고유, B3-10 2번).
// 주소마다: Y가 X의 레시피·재료 번호로 불러도 없는 번호와 같은 응답이고, X의 데이터는 그대로다.

vi.mock(
  "../../db/client.ts",
  async () => (await import("../../data/testing/app-db-mock.ts")).appDbMock,
);

const recipesRoute = await import("./recipes/route.ts");
const recipeRoute = await import("./recipes/[recipeId]/route.ts");
const activeRoute = await import("./recipes/[recipeId]/active/route.ts");
const estimateRoute = await import("./recipes/nutrition-estimate/route.ts");
const ingredientsRoute = await import("./ingredients/route.ts");
const staplesRoute = await import("./staples/route.ts");
const stapleRoute = await import("./staples/[ingredientId]/route.ts");
const productRoute = await import(
  "./ingredients/[ingredientId]/coupang-product/route.ts"
);

/** 어느 사용자에게도 없는 번호. "없음" 응답이 이 번호와 같은지 본다. */
const MISSING_ID = 999_999;
const MOKSAL = "돼지 목살 구이 + 밥";
const PRODUCT_URL =
  "https://www.coupang.com/vp/products/1234567?itemId=222&vendorItemId=333";

const test = setUpRouteTestDatabase({ today: "2026-12-02" });

let y: RouteTestUser;
let yCount = 0;
/** X의 레시피 id → Y의 복사본 id */
let yRecipeOf: Map<number, number>;

beforeEach(async () => {
  // 시드 되돌리기가 레시피·재료를 모두 지우므로 Y의 데이터도 테스트마다 다시 만든다
  yCount += 1;
  y = await test.signUpApprovedUser(`recipes-y${yCount}@example.com`);
  yRecipeOf = await test.copyRecipesTo(y.userId, "");
});

function asY(): Record<string, string> {
  return { cookie: y.cookie };
}

async function respond(response: Promise<Response>) {
  const settled = await response;
  return { status: settled.status, body: await settled.json() };
}

async function ingredientIdOf(userId: UserId, name: string): Promise<number> {
  const found = (await getRecipeFormIngredients(userId, test.db)).find(
    (ingredient) => ingredient.name === name,
  );
  if (found === undefined) throw new Error(`없는 재료: ${name}`);
  return found.id;
}

/** 재료 한 줄의 저장된 값 (비교용). */
function ingredientRow(id: number) {
  return readIngredientRow(test.db, id);
}

async function moksalOfX(): Promise<number> {
  return test.recipeId("dinner", MOKSAL);
}

function recipeBody(ingredientId: number, name = "섞임 확인 닭") {
  return {
    slot: "dinner",
    name,
    mainProtein: "chicken",
    kcal: 700,
    proteinG: 60,
    ingredients: [{ kind: "existing", ingredientId, amount: 200 }],
  };
}

describe("B3-10 1번: 목록은 그 사람의 것만", () => {
  it("GET 레시피 목록: X와 Y는 각자의 레시피 id만 본다", async () => {
    const ids = async (headers: Record<string, string>) => {
      const { body } = await respond(
        recipesRoute.GET(apiRequest("GET", "/api/recipes", headers)),
      );
      return (body.view.groups as { recipes: { id: number }[] }[]).flatMap(
        (group) => group.recipes.map((recipe) => recipe.id),
      );
    };
    expect(new Set(await ids({}))).toEqual(new Set(yRecipeOf.keys()));
    expect(new Set(await ids(asY()))).toEqual(new Set(yRecipeOf.values()));
  });

  it("GET 재료·상시 재고: Y에게는 Y의 재료만 온다", async () => {
    const yIngredientIds = new Set(
      (await getRecipeFormIngredients(y.userId, test.db)).map(
        (item) => item.id,
      ),
    );
    const xIngredientIds = new Set(
      (await getRecipeFormIngredients(test.userId, test.db)).map(
        (item) => item.id,
      ),
    );
    expect(yIngredientIds.size).toBe(xIngredientIds.size);

    const formView = await respond(
      ingredientsRoute.GET(apiRequest("GET", "/api/ingredients", asY())),
    );
    const formIds = (formView.body.view as { id: number }[]).map(
      (item) => item.id,
    );
    expect(new Set(formIds)).toEqual(yIngredientIds);

    const staples = await respond(
      staplesRoute.GET(apiRequest("GET", "/api/staples", asY())),
    );
    const view = staples.body.view as {
      staples: { ingredientId?: number; id?: number }[];
      options: { ingredientId?: number; id?: number }[];
    };
    const stapleIds = [...view.staples, ...view.options].map(
      (item) => item.ingredientId ?? item.id,
    );
    expect(new Set(stapleIds)).toEqual(yIngredientIds);
  });
});

describe("B3-10 1번: Y가 X의 레시피 번호를 부르면 없는 레시피와 같다", () => {
  it("GET 수정 보기: not_found", async () => {
    const xId = await moksalOfX();
    const call = (id: number) =>
      respond(
        recipeRoute.GET(
          apiRequest("GET", `/api/recipes/${id}`, asY()),
          routeParams({ recipeId: String(id) }),
        ),
      );
    const onX = await call(xId);
    expect(onX).toEqual(await call(MISSING_ID));
    expect(onX.body).toEqual({ ok: false, reason: "not_found" });
  });

  it("PUT 수정: not_found이고 X의 레시피는 그대로다", async () => {
    const xId = await moksalOfX();
    const before = await getRecipeEditView(test.userId, xId, test.db);
    const yIngredient = await ingredientIdOf(y.userId, "닭가슴살");
    const call = (id: number) =>
      respond(
        recipeRoute.PUT(
          jsonRequest(
            "PUT",
            `/api/recipes/${id}`,
            recipeBody(yIngredient, "Y가 바꾼 이름"),
            asY(),
          ),
          routeParams({ recipeId: String(id) }),
        ),
      );
    const onX = await call(xId);
    expect(onX).toEqual(await call(MISSING_ID));
    expect(onX.body).toEqual({ ok: false, reason: "not_found" });
    expect(await getRecipeEditView(test.userId, xId, test.db)).toEqual(before);
  });

  it("PUT 비활성화: not_found이고 X의 레시피는 활성 그대로다", async () => {
    const xId = await moksalOfX();
    const call = (id: number) =>
      respond(
        activeRoute.PUT(
          jsonRequest(
            "PUT",
            `/api/recipes/${id}/active`,
            { isActive: false },
            asY(),
          ),
          routeParams({ recipeId: String(id) }),
        ),
      );
    const onX = await call(xId);
    expect(onX).toEqual(await call(MISSING_ID));
    expect(onX.body).toEqual({ ok: false, reason: "not_found" });
    const view = await getRecipeEditView(test.userId, xId, test.db);
    expect(view?.recipe.isActive).toBe(true);
  });
});

describe("B3-10 3번: Y는 레시피에 X의 재료를 넣지 못한다", () => {
  it("POST 추가: X의 재료 번호는 없는 재료와 같은 거절(unknown_ingredient)이고 아무것도 저장되지 않는다", async () => {
    const xChicken = await ingredientIdOf(test.userId, "닭가슴살");
    const before = await getRecipeListView(y.userId, test.db);
    const call = (id: number) =>
      respond(
        recipesRoute.POST(
          jsonRequest("POST", "/api/recipes", recipeBody(id), asY()),
        ),
      );
    const onX = await call(xChicken);
    expect(onX).toEqual(await call(MISSING_ID));
    expect(onX.body.ok).toBe(false);
    expect(onX.body.lineErrors).toEqual([
      { line: 0, field: "ingredient", code: "unknown_ingredient" },
    ]);
    expect(await getRecipeListView(y.userId, test.db)).toEqual(before);
  });

  it("PUT 수정: 자기 레시피에 X의 재료를 넣어도 같은 거절이고 Y의 레시피는 그대로다", async () => {
    const yMoksal = yRecipeOf.get(await moksalOfX());
    if (yMoksal === undefined) throw new Error("Y의 목살이 없다");
    const before = await getRecipeEditView(y.userId, yMoksal, test.db);
    const xChicken = await ingredientIdOf(test.userId, "닭가슴살");
    const call = (id: number) =>
      respond(
        recipeRoute.PUT(
          jsonRequest(
            "PUT",
            `/api/recipes/${yMoksal}`,
            { ...recipeBody(id), name: MOKSAL, mainProtein: "pork" },
            asY(),
          ),
          routeParams({ recipeId: String(yMoksal) }),
        ),
      );
    const onX = await call(xChicken);
    expect(onX).toEqual(await call(MISSING_ID));
    expect(onX.body.lineErrors).toEqual([
      { line: 0, field: "ingredient", code: "unknown_ingredient" },
    ]);
    expect(await getRecipeEditView(y.userId, yMoksal, test.db)).toEqual(before);
  });

  it("POST 재료로 계산: X의 재료 번호는 없는 재료와 같다", async () => {
    const xChicken = await ingredientIdOf(test.userId, "닭가슴살");
    const call = (id: number) =>
      respond(
        estimateRoute.POST(
          jsonRequest(
            "POST",
            "/api/recipes/nutrition-estimate",
            {
              ingredients: [
                { kind: "existing", ingredientId: id, amount: 200 },
              ],
            },
            asY(),
          ),
        ),
      );
    const onX = await call(xChicken);
    expect(onX).toEqual(await call(MISSING_ID));
    expect(onX.body.ok).toBe(false);
  });
});

describe("B3-10 1·2번: 재료 쓰기는 그 사람의 것만", () => {
  it("PUT 상시 재고: Y가 X의 재료 번호를 부르면 unknown_ingredient이고 X의 재료는 그대로다", async () => {
    const xChicken = await ingredientIdOf(test.userId, "닭가슴살");
    const before = await ingredientRow(xChicken);
    const call = (id: number) =>
      respond(
        stapleRoute.PUT(
          jsonRequest(
            "PUT",
            `/api/staples/${id}`,
            { isStaple: !before?.isStaple },
            asY(),
          ),
          routeParams({ ingredientId: String(id) }),
        ),
      );
    const onX = await call(xChicken);
    expect(onX).toEqual(await call(MISSING_ID));
    expect(onX.body).toEqual({ ok: false, reason: "unknown_ingredient" });
    expect(await ingredientRow(xChicken)).toEqual(before);
  });

  it("PUT·DELETE 쿠팡 상품: Y가 X의 재료 번호를 부르면 unknown_ingredient이고 X의 상품은 그대로다", async () => {
    const xChicken = await ingredientIdOf(test.userId, "닭가슴살");
    const saved = await respond(
      productRoute.PUT(
        jsonRequest("PUT", `/api/ingredients/${xChicken}/coupang-product`, {
          url: PRODUCT_URL,
          unitAmount: 500,
        }),
        routeParams({ ingredientId: String(xChicken) }),
      ),
    );
    expect(saved.body.ok).toBe(true);
    const products = () => readCoupangProductRows(test.db, xChicken);
    const before = await products();
    expect(before).toHaveLength(1);

    const put = (id: number) =>
      respond(
        productRoute.PUT(
          jsonRequest(
            "PUT",
            `/api/ingredients/${id}/coupang-product`,
            {
              url: "https://www.coupang.com/vp/products/111",
              unitAmount: 100,
            },
            asY(),
          ),
          routeParams({ ingredientId: String(id) }),
        ),
      );
    const remove = (id: number) =>
      respond(
        productRoute.DELETE(
          apiRequest("DELETE", `/api/ingredients/${id}/coupang-product`, asY()),
          routeParams({ ingredientId: String(id) }),
        ),
      );
    const putOnX = await put(xChicken);
    expect(putOnX).toEqual(await put(MISSING_ID));
    expect(putOnX.body).toEqual({ ok: false, reason: "unknown_ingredient" });
    const removeOnX = await remove(xChicken);
    expect(removeOnX).toEqual(await remove(MISSING_ID));
    expect(removeOnX.body).toEqual({ ok: false, reason: "unknown_ingredient" });
    expect(await products()).toEqual(before);
  });

  it("쿠팡 검색어 고치기(AI 설정 줄이 쓰는 함수): Y는 X의 재료를 고치지 못한다", async () => {
    const xChicken = await ingredientIdOf(test.userId, "닭가슴살");
    const before = await ingredientRow(xChicken);
    const onX = await setIngredientCoupangQuery(
      y.userId,
      { ingredientId: xChicken, coupangQuery: "Y의 검색어" },
      test.db,
    );
    expect(onX).toEqual(
      await setIngredientCoupangQuery(
        y.userId,
        { ingredientId: MISSING_ID, coupangQuery: "Y의 검색어" },
        test.db,
      ),
    );
    expect(onX).toEqual({ ok: false, reason: "unknown_ingredient" });
    expect(await ingredientRow(xChicken)).toEqual(before);
  });

  it("2번: X가 자기 닭가슴살의 상시 재고·쿠팡 검색어·상품을 바꿔도 Y의 닭가슴살은 그대로다", async () => {
    const xChicken = await ingredientIdOf(test.userId, "닭가슴살");
    const yChicken = await ingredientIdOf(y.userId, "닭가슴살");
    const yBefore = await ingredientRow(yChicken);

    const staple = await respond(
      stapleRoute.PUT(
        jsonRequest("PUT", `/api/staples/${xChicken}`, { isStaple: true }),
        routeParams({ ingredientId: String(xChicken) }),
      ),
    );
    expect(staple.body).toEqual({ ok: true, isStaple: true });
    expect(
      await setIngredientCoupangQuery(
        test.userId,
        { ingredientId: xChicken, coupangQuery: "X의 닭가슴살" },
        test.db,
      ),
    ).toEqual({ ok: true, coupangQuery: "X의 닭가슴살" });
    const product = await respond(
      productRoute.PUT(
        jsonRequest("PUT", `/api/ingredients/${xChicken}/coupang-product`, {
          url: PRODUCT_URL,
          unitAmount: 500,
        }),
        routeParams({ ingredientId: String(xChicken) }),
      ),
    );
    expect(product.body.ok).toBe(true);

    expect((await ingredientRow(xChicken))?.isStaple).toBe(true);
    expect(await ingredientRow(yChicken)).toEqual(yBefore);
    expect(await readCoupangProductRows(test.db, yChicken)).toEqual([]);
    const yStaples = await getStapleSettingsView(y.userId, test.db);
    expect(yStaples.staples.some((item) => item.name === "닭가슴살")).toBe(
      yBefore?.isStaple,
    );
    // 레시피 폼 재료 목록의 상시 재고 여부(isStaple)도 그 사람의 것이다
    const formIsStaple = async (userId: typeof y.userId) =>
      (await getRecipeFormIngredients(userId, test.db)).find(
        (item) => item.name === "닭가슴살",
      )?.isStaple;
    expect(await formIsStaple(test.userId)).toBe(true);
    expect(await formIsStaple(y.userId)).toBe(yBefore?.isStaple);
  });
});

describe("B3-10 2번: 새 재료 이름은 사람마다 고유하다 (C)", () => {
  it("X가 만든 새 재료 이름을 Y도 만들 수 있고, 같은 사람 안에서는 겹칠 수 없다(name_taken)", async () => {
    const xChicken = await ingredientIdOf(test.userId, "닭가슴살");
    const yChicken = await ingredientIdOf(y.userId, "닭가슴살");
    const withNew = (chicken: number, name: string) => ({
      ...recipeBody(chicken, name),
      ingredients: [
        { kind: "existing", ingredientId: chicken, amount: 200 },
        {
          kind: "new",
          name: "섞임 고수",
          category: "veg_seasoning",
          unit: "g",
          amount: 5,
          coupangQuery: "",
        },
      ],
    });
    const add = (body: unknown, headers: Record<string, string>) =>
      respond(
        recipesRoute.POST(jsonRequest("POST", "/api/recipes", body, headers)),
      );
    expect((await add(withNew(xChicken, "X 고수 닭"), {})).body.ok).toBe(true);
    expect((await add(withNew(yChicken, "Y 고수 닭"), asY())).body.ok).toBe(
      true,
    );
    const again = await add(withNew(yChicken, "Y 고수 닭 2"), asY());
    expect(again.body.lineErrors).toEqual([
      { line: 1, field: "newName", code: "name_taken" },
    ]);
    const named = async (userId: UserId) =>
      (await getRecipeFormIngredients(userId, test.db)).filter(
        (item) => item.name === "섞임 고수",
      );
    expect(await named(test.userId)).toHaveLength(1);
    expect(await named(y.userId)).toHaveLength(1);
  });
});

describe("B3-10 4번: X가 비활성화해도 Y의 후보는 그대로다", () => {
  it("X의 목살을 비활성화하면 X의 목록에서만 비활성이고 Y의 목살 복사본은 활성이다", async () => {
    const xId = await moksalOfX();
    const yId = yRecipeOf.get(xId);
    const off = await respond(
      activeRoute.PUT(
        jsonRequest("PUT", `/api/recipes/${xId}/active`, { isActive: false }),
        routeParams({ recipeId: String(xId) }),
      ),
    );
    expect(off.body).toEqual({ ok: true, isActive: false });
    expect(
      (await getRecipeEditView(test.userId, xId, test.db))?.recipe.isActive,
    ).toBe(false);
    if (yId === undefined) throw new Error("Y의 목살이 없다");
    expect(
      (await getRecipeEditView(y.userId, yId, test.db))?.recipe.isActive,
    ).toBe(true);
  });
});

describe("B3-10 5번: 같은 중복 방지 키를 X와 Y가 따로 보낸다", () => {
  it("서로의 요청을 이미 처리함으로 보지 않고 각자 레시피가 하나씩 생긴다 (기본 키 (user_id, key), 0021)", async () => {
    const key = "form-3c2a7d2f-9b5e-4e2f-8b62-1a3d4f5e6b7c";
    const add = (body: unknown, headers: Record<string, string>) =>
      respond(
        recipesRoute.POST(
          jsonRequest("POST", "/api/recipes", body, {
            "Idempotency-Key": key,
            ...headers,
          }),
        ),
      );
    const xBody = recipeBody(await ingredientIdOf(test.userId, "닭가슴살"));
    const yBody = recipeBody(await ingredientIdOf(y.userId, "닭가슴살"));
    const xFirst = await add(xBody, {});
    const yFirst = await add(yBody, asY());
    expect(xFirst.body.ok).toBe(true);
    expect(yFirst.body.ok).toBe(true);
    expect(yFirst.body.recipeId).not.toBe(xFirst.body.recipeId);
    // 각자 다시 보내면 각자의 처음 결과다
    expect(await add(xBody, {})).toEqual(xFirst);
    expect(await add(yBody, asY())).toEqual(yFirst);

    const named = async (userId: UserId) =>
      (await getRecipeListView(userId, test.db)).groups
        .flatMap((group) => group.recipes)
        .filter((recipe) => recipe.name === "섞임 확인 닭")
        .map((recipe) => recipe.id);
    expect(await named(test.userId)).toEqual([xFirst.body.recipeId]);
    expect(await named(y.userId)).toEqual([yFirst.body.recipeId]);
    expect(new Set(await readIdempotencyKeyOwners(test.db, key))).toEqual(
      new Set([test.userId, y.userId]),
    );
  });
});
