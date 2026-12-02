import { beforeEach, describe, expect, it, vi } from "vitest";
import { getStapleSettingsView } from "../../../data/staples.ts";
import {
  type RouteTestUser,
  setUpRouteTestDatabase,
} from "../../../data/testing/route-test-database.ts";
import { jsonRequest, routeParams } from "../_shared/testing/route-request.ts";

// B3-29 새 재료 만들기 주소 (docs/api-v3.md 6.4). X는 setUpRouteTestDatabase의 계정, Y는 둘째 승인된 계정.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const staplesRoute = await import("./route.ts");
const stapleRoute = await import("./[ingredientId]/route.ts");

const test = setUpRouteTestDatabase({ today: "2026-12-02" });

let y: RouteTestUser;
let yCount = 0;

beforeEach(async () => {
  yCount += 1;
  y = await test.signUpApprovedUser(`staple-y${yCount}@example.com`);
  await test.copyRecipesTo(y.userId, "");
});

async function respond(response: Promise<Response>) {
  const settled = await response;
  return { status: settled.status, body: await settled.json() };
}

function create(body: unknown, headers: Record<string, string> = {}) {
  return respond(
    staplesRoute.POST(jsonRequest("POST", "/api/staples", body, headers)),
  );
}

describe("POST /api/staples", () => {
  it("간장을 만들면 상시 재고 품목으로 오고, 같은 이름은 name_taken, 이름이 비면 invalid_input", async () => {
    const made = await create({ name: " 간장 ", category: "veg_seasoning" });
    expect(made).toEqual({
      status: 200,
      body: {
        ok: true,
        ingredient: {
          id: expect.any(Number),
          name: "간장",
          removable: true,
          noAmount: true,
        },
      },
    });
    expect(
      (await create({ name: "간장", category: "veg_seasoning" })).body,
    ).toEqual({ ok: false, reason: "name_taken" });
    expect((await create({ name: "", category: "protein" })).body).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "name", code: "required" }],
    });
  });

  it("Y는 X와 같은 이름을 따로 만들 수 있고, X의 재료 번호로 넣고 빼면 unknown_ingredient다", async () => {
    const asY = { cookie: y.cookie };
    const xSoy = (await create({ name: "간장", category: "veg_seasoning" }))
      .body.ingredient.id as number;

    expect(
      (await create({ name: "간장", category: "veg_seasoning" }, asY)).body,
    ).toMatchObject({ ok: true });
    const unstage = await respond(
      stapleRoute.PUT(
        jsonRequest("PUT", `/api/staples/${xSoy}`, { isStaple: false }, asY),
        routeParams({ ingredientId: String(xSoy) }),
      ),
    );
    expect(unstage.body).toEqual({ ok: false, reason: "unknown_ingredient" });
    expect(
      (await getStapleSettingsView(test.userId, test.db)).staples.map(
        (item) => item.id,
      ),
    ).toContain(xSoy);
  });
});
