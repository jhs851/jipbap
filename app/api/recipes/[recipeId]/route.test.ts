import { describe, expect, it, vi } from "vitest";
import { getRecipeEditView, updateRecipe } from "../../../../data/recipes.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../data/testing/route-test-database.ts";
import type {
  RecipeListSuccess,
  ShoppingListSuccess,
} from "../../../../domain/api-responses.ts";
import type { RecipeEditView } from "../../../../domain/recipe-pool-view.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
  withTestSession,
} from "../../_shared/testing/route-request.ts";

// B2-07 앱용 API: 레시피 수정용 읽기와 수정. 실제 route.ts의 GET·PUT을 부르고, 목록은 GET /api/recipes,
// 장보기 링크는 B2-06의 실제 route.ts로 읽는다. 앱의 DB만 메모리 DB로 바꿔 끼운다 (docs/api-v2.md 7.1).

vi.mock(
  "../../../../db/client.ts",
  async () =>
    (await import("../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { GET, PUT } = await import("./route.ts");
const { GET: GET_LIST, POST } = await import("../route.ts");
const { GET: GET_SHOPPING } = await import(
  "../../weeks/[weekStart]/shopping-list/route.ts"
);

const TODAY = "2026-12-02";
const THIS_WEEK = "2026-11-30";
const ANSIM = "소고기 안심 + 밥";
const SIRLOIN = "소고기 등심 + 밥";

const test = setUpRouteTestDatabase({ today: TODAY });

async function readEdit(recipeId: string | number) {
  const response = await GET(
    apiRequest("GET", `/api/recipes/${recipeId}`),
    routeParams({ recipeId: String(recipeId) }),
  );
  expect(response.status).toBe(200);
  return response.json();
}

function update(recipeId: string | number, body: unknown) {
  return PUT(
    jsonRequest("PUT", `/api/recipes/${recipeId}`, body),
    routeParams({ recipeId: String(recipeId) }),
  );
}

/** 수정 폼이 처음 열렸을 때의 값 그대로 (앱도 GET /api/recipes/{id}의 값으로 폼을 채운다). */
function formOf(view: RecipeEditView) {
  const { recipe } = view;
  return {
    slot: recipe.slot,
    name: recipe.name,
    mainProtein: recipe.mainProtein,
    kcal: recipe.kcal,
    proteinG: recipe.proteinG,
    ingredients: recipe.lines.map((line) => ({
      kind: "existing" as const,
      ingredientId: line.ingredientId,
      amount: line.amount,
    })),
  };
}

async function listItem(slot: string, name: string) {
  const body: RecipeListSuccess = await (
    await GET_LIST(apiRequest("GET", "/api/recipes"))
  ).json();
  return body.view.groups
    .find((group) => group.slot === slot)
    ?.recipes.find((recipe) => recipe.name === name);
}

describe("B2-07 3번: 소고기 안심 + 밥 수정", () => {
  it("칼로리 680으로 수정하면 목록에 680이 온다", async () => {
    const id = await test.recipeId("lunch", ANSIM);
    const { view } = await readEdit(id);

    const response = await update(id, { ...formOf(view), kcal: 680 });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      ok: true,
      recipeId: id,
      warnings: expect.any(Array),
    });
    expect(await listItem("lunch", ANSIM)).toMatchObject({
      kcal: 680,
      proteinG: 53,
    });
  });

  it("수정에서 간식으로 바꾸려 하면(meals, 옛 앱의 slot 모두) 거절 사유 slot_locked가 오고 저장되지 않는다 (v1 L2, B3-23 1번)", async () => {
    const id = await test.recipeId("lunch", ANSIM);
    const { view } = await readEdit(id);

    for (const change of [{ meals: ["snack"] }, { slot: "snack" }]) {
      const response = await update(id, {
        ...formOf(view),
        ...change,
        kcal: 680,
      });
      expect(await response.json()).toEqual({
        ok: false,
        reason: "slot_locked",
      });
    }
    expect(await listItem("lunch", ANSIM)).toMatchObject({ kcal: 650 });
  });

  it("본문의 recipeId는 쓰지 않는다: 주소의 레시피가 바뀐다", async () => {
    const id = await test.recipeId("lunch", ANSIM);
    const other = await test.recipeId("lunch", "제육볶음 + 밥");
    const { view } = await readEdit(id);

    await update(id, { ...formOf(view), recipeId: other, kcal: 680 });

    expect(await listItem("lunch", ANSIM)).toMatchObject({ kcal: 680 });
    expect((await listItem("lunch", "제육볶음 + 밥"))?.kcal).not.toBe(680);
  });
});

describe("B2-07 6번: 기존 재료 '등심'의 검색어를 고치면 장보기 링크가 그 검색어로 만들어진다 (v1 Q10)", () => {
  it("검색어를 '소고기 등심 구이용'으로 고쳐 저장하면 확정 식단의 등심 링크 q 값이 바뀐다", async () => {
    const day = ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", SIRLOIN] as const;
    const days: WeekDays = {
      mon: day,
      tue: day,
      wed: day,
      thu: day,
      fri: day,
      sat: day,
      sun: ["cheat", "셰이크 2스쿱 + 바나나", SIRLOIN],
    };
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days,
    });
    const sirloinLink = async () => {
      const body: ShoppingListSuccess = await (
        await GET_SHOPPING(
          apiRequest("GET", `/api/weeks/${THIS_WEEK}/shopping-list`),
          routeParams({ weekStart: THIS_WEEK }),
        )
      ).json();
      const item = body.view.list?.categories
        .flatMap((group) => group.items)
        .find((other) => other.name === "등심");
      return new URL(item?.coupangUrl ?? "").searchParams.get("q");
    };
    // 앱용 API의 링크라 판매 단계 무게가 붙는다 (B2-25: 등심 7끼 1,400 g → 1kg)
    expect(await sirloinLink()).toBe("등심 1kg");

    const id = await test.recipeId("dinner", SIRLOIN);
    const { view } = await readEdit(id);
    const sirloin = view.ingredients.find(
      (ingredient: { name: string }) => ingredient.name === "등심",
    );
    const form = formOf(view);
    const response = await update(id, {
      ...form,
      ingredients: form.ingredients.map((line) =>
        line.ingredientId === sirloin.id
          ? { ...line, coupangQuery: "소고기 등심 구이용" }
          : line,
      ),
    });

    expect(await response.json()).toEqual({
      ok: true,
      recipeId: id,
      warnings: expect.any(Array),
    });
    expect(await sirloinLink()).toBe("소고기 등심 구이용 1kg");
  });
});

describe("B2-07 7번: 숫자인데 없는 레시피 id", () => {
  it('수정용 읽기를 부르면 "레시피 없음" 거절 사유 not_found가 200으로 온다', async () => {
    expect(await readEdit(99999)).toEqual({ ok: false, reason: "not_found" });
  });

  it("숫자가 아닌 id도 not_found다 (v1과 같다, docs/api-v2.md 5.3)", async () => {
    expect(await readEdit("abc")).toEqual({ ok: false, reason: "not_found" });
  });

  it("없는 레시피를 수정하면 not_found다", async () => {
    const id = await test.recipeId("lunch", ANSIM);
    const { view } = await readEdit(id);

    const response = await update(99999, formOf(view));

    expect(await response.json()).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("수정용 읽기", () => {
  it("있는 레시피는 웹 수정 폼이 받는 값(getRecipeEditView)과 같다", async () => {
    const id = await test.recipeId("lunch", ANSIM);

    expect(await readEdit(id)).toEqual({
      ok: true,
      view: JSON.parse(
        JSON.stringify(await getRecipeEditView(test.userId, id, test.db)),
      ),
    });
  });

  it("칼로리를 비우면 저장되지 않고 칼로리 항목을 가리키는 거절 사유가 온다 (B2-07 4번의 수정 쪽)", async () => {
    const id = await test.recipeId("lunch", ANSIM);
    const { view } = await readEdit(id);

    const body = await (await update(id, { ...formOf(view), kcal: "" })).json();

    expect(body).toMatchObject({ ok: false, reason: "invalid_input" });
    expect(body.errors).toContainEqual({ field: "kcal", code: "required" });
    expect(await listItem("lunch", ANSIM)).toMatchObject({ kcal: 650 });
  });

  it("수정의 Content-Type이 JSON이 아니면 415다", async () => {
    const response = await PUT(
      new Request("http://localhost/api/recipes/1", {
        method: "PUT",
        body: "{}",
        headers: withTestSession({ "Content-Type": "text/plain" }),
      }),
      routeParams({ recipeId: "1" }),
    );

    expect(response.status).toBe(415);
  });
});

describe("B2-10: 수정에서의 탄수화물·지방 (v2 A4)", () => {
  it("1번: 앱용 API로 40 g / 20 g을 넣어 저장하면 수정용 읽기와 목록에 40과 20이 오고, 비워 저장하면 값 없음(null)이 온다", async () => {
    const id = await test.recipeId("lunch", ANSIM);
    const { view } = await readEdit(id);

    await update(id, { ...formOf(view), carbG: 40, fatG: 20 });
    expect((await readEdit(id)).view.recipe).toMatchObject({
      carbG: 40,
      fatG: 20,
    });
    expect(await listItem("lunch", ANSIM)).toMatchObject({
      carbG: 40,
      fatG: 20,
    });

    await update(id, { ...formOf(view), carbG: null, fatG: "" });
    expect(await listItem("lunch", ANSIM)).toMatchObject({
      carbG: null,
      fatG: null,
    });
  });

  it("2번: 웹 레시피 폼(updateRecipe에 v1 항목만 보냄)으로 칼로리만 고쳐 저장해도 탄수·지방 값이 지워지지 않는다", async () => {
    const id = await test.recipeId("lunch", ANSIM);
    const { view } = await readEdit(id);
    await update(id, { ...formOf(view), carbG: 40, fatG: 20 });

    // 웹 서버 액션(app/recipes/actions.ts)이 넘기는 모양 그대로: RecipeFormInput + recipeId, carbG·fatG 없음
    const web = await updateRecipe(
      test.userId,
      { ...formOf(view), recipeId: id, kcal: 700 },
      test.db,
    );

    expect(web).toEqual({
      ok: true,
      recipeId: id,
      warnings: expect.any(Array),
    });
    expect(await listItem("lunch", ANSIM)).toMatchObject({
      kcal: 700,
      carbG: 40,
      fatG: 20,
    });
  });

  it("앱용 API 수정에서도 한 항목만 보내면 다른 항목은 그대로다", async () => {
    const id = await test.recipeId("lunch", ANSIM);
    const { view } = await readEdit(id);
    await update(id, { ...formOf(view), carbG: 40, fatG: 20 });

    await update(id, { ...formOf(view), carbG: 45 });

    expect(await listItem("lunch", ANSIM)).toMatchObject({
      carbG: 45,
      fatG: 20,
    });
  });

  it("지방이 음수면 저장되지 않고 carbFatErrors에 out_of_range가 온다", async () => {
    const id = await test.recipeId("lunch", ANSIM);
    const { view } = await readEdit(id);

    const body = await (
      await update(id, { ...formOf(view), carbG: 40, fatG: -5 })
    ).json();

    expect(body).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [],
      lineErrors: [],
      carbFatErrors: [{ field: "fatG", code: "out_of_range" }],
      lineNutritionErrors: [],
      stepsErrors: [],
      mealsErrors: [],
    });
    expect(await listItem("lunch", ANSIM)).toMatchObject({
      carbG: 39,
      fatG: 33,
      carbFatEstimated: true,
    });
  });
});

describe("B2-11: 탄수·지방 추정 표시 (2026-11-29 심바 결정)", () => {
  it("시드 레시피는 추정으로 표시된다", async () => {
    const id = await test.recipeId("lunch", ANSIM);

    expect((await readEdit(id)).view.recipe).toMatchObject({
      carbG: 39,
      fatG: 33,
      carbFatEstimated: true,
    });
  });

  it("앱에서 탄수·지방을 고쳐 저장하면 추정이 아닌 값이 된다", async () => {
    const id = await test.recipeId("lunch", ANSIM);
    const { view } = await readEdit(id);

    await update(id, { ...formOf(view), carbG: 45, fatG: 33 });

    expect(await listItem("lunch", ANSIM)).toMatchObject({
      carbG: 45,
      fatG: 33,
      carbFatEstimated: false,
    });
  });

  it("같은 값을 그대로 보내 저장하면(폼을 열고 칼로리만 고침) 추정 표시가 그대로다", async () => {
    const id = await test.recipeId("lunch", ANSIM);
    const { view } = await readEdit(id);

    await update(id, { ...formOf(view), carbG: 39, fatG: 33, kcal: 660 });

    expect(await listItem("lunch", ANSIM)).toMatchObject({
      kcal: 660,
      carbFatEstimated: true,
    });
  });

  it("v1 웹 레시피 폼(탄수·지방을 보내지 않음)으로 고쳐도 추정 표시가 그대로다", async () => {
    const id = await test.recipeId("lunch", ANSIM);
    const { view } = await readEdit(id);

    await updateRecipe(
      test.userId,
      { ...formOf(view), recipeId: id, kcal: 660 },
      test.db,
    );

    expect(await listItem("lunch", ANSIM)).toMatchObject({
      carbG: 39,
      fatG: 33,
      carbFatEstimated: true,
    });
  });

  it("값을 비워도 추정이 아니게 된다 (값 없음)", async () => {
    const id = await test.recipeId("lunch", ANSIM);
    const { view } = await readEdit(id);

    await update(id, { ...formOf(view), carbG: null, fatG: null });

    expect(await listItem("lunch", ANSIM)).toMatchObject({
      carbG: null,
      fatG: null,
      carbFatEstimated: false,
    });
  });

  it("앱에서 새로 추가한 레시피는 추정이 아니다", async () => {
    const { view } = await readEdit(await test.recipeId("lunch", ANSIM));
    const added = await (
      await POST(
        jsonRequest("POST", "/api/recipes", {
          ...formOf(view),
          name: "테스트 점심",
          carbG: 50,
          fatG: 20,
        }),
      )
    ).json();

    expect((await readEdit(added.recipeId)).view.recipe).toMatchObject({
      carbG: 50,
      fatG: 20,
      carbFatEstimated: false,
    });
  });
});
