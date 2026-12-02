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

// B3-22 완전 삭제와 기준 조합 수의 앱용 API (docs/api-v3.md 5.2). X는 setUpRouteTestDatabase의 계정, Y는 둘째 승인된 계정.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const recipeRoute = await import("./[recipeId]/route.ts");
const hiddenRoute = await import("./[recipeId]/hidden/route.ts");
const previewRoute = await import("./[recipeId]/hide-preview/route.ts");

const MISSING_ID = 999_999;
const SQUID = "오징어볶음 + 밥";

const test = setUpRouteTestDatabase({ today: "2026-12-02" });

let y: RouteTestUser;
let yCount = 0;

beforeEach(async () => {
  yCount += 1;
  y = await test.signUpApprovedUser(`purge-y${yCount}@example.com`);
  await test.copyRecipesTo(y.userId, "");
});

async function respond(response: Promise<Response>) {
  const settled = await response;
  return { status: settled.status, body: await settled.json() };
}

function purge(id: number | string, headers: Record<string, string> = {}) {
  return respond(
    recipeRoute.DELETE(
      apiRequest("DELETE", `/api/recipes/${id}`, headers),
      routeParams({ recipeId: String(id) }),
    ),
  );
}

function preview(id: number | string, headers: Record<string, string> = {}) {
  return respond(
    previewRoute.GET(
      apiRequest("GET", `/api/recipes/${id}/hide-preview`, headers),
      routeParams({ recipeId: String(id) }),
    ),
  );
}

async function hide(id: number): Promise<void> {
  await hiddenRoute.PUT(
    jsonRequest("PUT", `/api/recipes/${id}/hidden`, { hidden: true }),
    routeParams({ recipeId: String(id) }),
  );
}

describe("DELETE /api/recipes/{recipeId} (완전 삭제)", () => {
  it("숨기지 않은 레시피는 not_in_trash, 숨긴 뒤에는 지워지고, 다시 지우면 not_found", async () => {
    const squid = await test.recipeId("lunch", SQUID);

    expect(await purge(squid)).toEqual({
      status: 200,
      body: { ok: false, reason: "not_in_trash" },
    });
    await hide(squid);
    expect(await purge(squid)).toEqual({ status: 200, body: { ok: true } });
    expect(await getRecipeEditView(test.userId, squid, test.db)).toBeNull();
    expect((await purge(squid)).body).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect((await purge("abc")).body).toEqual({
      ok: false,
      reason: "not_found",
    });
  });
});

describe("GET /api/recipes/{recipeId}/hide-preview (기준 조합 수)", () => {
  it("시드 19개·기본 설정에서 오징어볶음은 141 → 121, 없는 번호는 not_found", async () => {
    const squid = await test.recipeId("lunch", SQUID);

    expect(await preview(squid)).toEqual({
      status: 200,
      body: { ok: true, view: { current: 141, afterHide: 121 } },
    });
    expect((await preview(MISSING_ID)).body).toEqual({
      ok: false,
      reason: "not_found",
    });
  });
});

describe("Y의 세션으로 X의 레시피 번호", () => {
  it("완전 삭제·기준 조합 수는 없는 번호와 같은 응답이고 X의 레시피는 그대로다", async () => {
    const asY = { cookie: y.cookie };
    const xSquid = await test.recipeId("lunch", SQUID);
    await hide(xSquid);

    const purgeOnX = await purge(xSquid, asY);
    expect(purgeOnX).toEqual(await purge(MISSING_ID, asY));
    expect(purgeOnX.body).toEqual({ ok: false, reason: "not_found" });
    const previewOnX = await preview(xSquid, asY);
    expect(previewOnX).toEqual(await preview(MISSING_ID, asY));
    expect(previewOnX.body).toEqual({ ok: false, reason: "not_found" });

    expect(
      (await getRecipeEditView(test.userId, xSquid, test.db))?.recipe.hiddenAt,
    ).toEqual(expect.any(String));
  });
});
