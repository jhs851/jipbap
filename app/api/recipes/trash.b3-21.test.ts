import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRecipeEditView } from "../../../data/recipes.ts";
import {
  type RouteTestUser,
  setUpRouteTestDatabase,
} from "../../../data/testing/route-test-database.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../_shared/testing/route-request.ts";

// B3-21 숨기기·되살리기와 휴지통의 앱용 API (docs/api-v3.md 6장). X는 setUpRouteTestDatabase의 계정(세션이 저절로 실림),
// Y는 둘째 승인된 계정이고 X의 레시피를 같은 이름으로 복사받았다. 9번: Y의 세션으로 X의 번호를 부르면 없는 번호와 같고 아무것도 바뀌지 않는다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const hiddenRoute = await import("./[recipeId]/hidden/route.ts");
const trashRoute = await import("./trash/route.ts");
const recipeRoute = await import("./[recipeId]/route.ts");
const recipesRoute = await import("./route.ts");

const MISSING_ID = 999_999;
const SQUID = "오징어볶음 + 밥";

const test = setUpRouteTestDatabase({ today: "2026-12-02" });

let y: RouteTestUser;
let yCount = 0;

beforeEach(async () => {
  yCount += 1;
  y = await test.signUpApprovedUser(`trash-y${yCount}@example.com`);
  await test.copyRecipesTo(y.userId, "");
});

async function respond(response: Promise<Response>) {
  const settled = await response;
  return { status: settled.status, body: await settled.json() };
}

function setHidden(
  id: number | string,
  body: unknown,
  headers: Record<string, string> = {},
) {
  return respond(
    hiddenRoute.PUT(
      jsonRequest("PUT", `/api/recipes/${id}/hidden`, body, headers),
      routeParams({ recipeId: String(id) }),
    ),
  );
}

function readTrash(headers: Record<string, string> = {}) {
  return respond(
    trashRoute.GET(apiRequest("GET", "/api/recipes/trash", headers)),
  );
}

describe("PUT /api/recipes/{recipeId}/hidden, GET /api/recipes/trash", () => {
  it("숨기면 목록에서 빠지고 휴지통에 오고, 되살리면 돌아온다", async () => {
    const squid = await test.recipeId("lunch", SQUID);

    expect(await setHidden(squid, { hidden: true })).toEqual({
      status: 200,
      body: { ok: true, hidden: true },
    });
    const trash = await readTrash();
    expect(trash.status).toBe(200);
    expect(trash.body).toEqual({
      ok: true,
      view: {
        recipes: [
          {
            id: squid,
            name: SQUID,
            meals: ["lunch", "dinner"],
            mainProtein: "seafood",
            isActive: true,
            twoMeals: false,
            hiddenAt: expect.any(String),
            canPurge: true,
          },
        ],
      },
    });
    const list = await respond(
      recipesRoute.GET(apiRequest("GET", "/api/recipes")),
    );
    expect(JSON.stringify(list.body)).not.toContain(SQUID);

    // 한 개 읽기는 숨긴 레시피도 된다 (레시피 보기 화면)
    const one = await respond(
      recipeRoute.GET(
        apiRequest("GET", `/api/recipes/${squid}`),
        routeParams({ recipeId: String(squid) }),
      ),
    );
    expect(one.body.view.recipe).toMatchObject({
      id: squid,
      hiddenAt: expect.any(String),
    });

    expect((await setHidden(squid, { hidden: false })).body).toEqual({
      ok: true,
      hidden: false,
    });
    expect((await readTrash()).body).toEqual({
      ok: true,
      view: { recipes: [] },
    });
  });

  it("휴지통의 레시피 수정은 in_trash다", async () => {
    const squid = await test.recipeId("lunch", SQUID);
    const view = await getRecipeEditView(test.userId, squid, test.db);
    await setHidden(squid, { hidden: true });

    const put = await respond(
      recipeRoute.PUT(
        jsonRequest("PUT", `/api/recipes/${squid}`, {
          ...view?.recipe,
          kcal: 999,
        }),
        routeParams({ recipeId: String(squid) }),
      ),
    );
    expect(put.body).toEqual({ ok: false, reason: "in_trash" });
  });

  it("본문이 틀리면 invalid_input, 없는 번호·숫자가 아닌 번호는 not_found", async () => {
    const squid = await test.recipeId("lunch", SQUID);
    expect((await setHidden(squid, { hidden: 1 })).body).toEqual({
      ok: false,
      reason: "invalid_input",
    });
    expect((await setHidden(squid, {})).body).toEqual({
      ok: false,
      reason: "invalid_input",
    });
    expect((await setHidden(MISSING_ID, { hidden: true })).body).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect((await setHidden("abc", { hidden: true })).body).toEqual({
      ok: false,
      reason: "not_found",
    });
  });
});

describe("B3-21 9번: Y의 세션으로 X의 레시피 번호", () => {
  it("숨기기·되살리기·한 개 읽기는 없는 번호와 같은 응답이고 X의 레시피는 그대로다. 휴지통에 X의 것이 오지 않는다", async () => {
    const asY = { cookie: y.cookie };
    const xSquid = await test.recipeId("lunch", SQUID);
    const xSalmon = await test.recipeId("dinner", "연어 구이 + 밥");
    await setHidden(xSalmon, { hidden: true });

    const hideOnX = await setHidden(xSquid, { hidden: true }, asY);
    expect(hideOnX).toEqual(await setHidden(MISSING_ID, { hidden: true }, asY));
    expect(hideOnX.body).toEqual({ ok: false, reason: "not_found" });
    expect((await setHidden(xSalmon, { hidden: false }, asY)).body).toEqual({
      ok: false,
      reason: "not_found",
    });
    const readOnX = await respond(
      recipeRoute.GET(
        apiRequest("GET", `/api/recipes/${xSalmon}`, asY),
        routeParams({ recipeId: String(xSalmon) }),
      ),
    );
    expect(readOnX.body).toEqual({ ok: false, reason: "not_found" });
    expect((await readTrash(asY)).body).toEqual({
      ok: true,
      view: { recipes: [] },
    });

    // X 쪽은 그대로: 오징어볶음은 숨기지 않았고 연어 구이는 휴지통에 있다
    expect(
      (await getRecipeEditView(test.userId, xSquid, test.db))?.recipe.hiddenAt,
    ).toBeNull();
    const xTrash = (await readTrash()).body.view.recipes as { id: number }[];
    expect(xTrash.map((recipe) => recipe.id)).toEqual([xSalmon]);
  });
});
