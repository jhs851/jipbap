import { describe, expect, it, vi } from "vitest";
import { setUpRouteTestDatabase } from "../../../../../data/testing/route-test-database.ts";
import type {
  RecipeListSuccess,
  WeekPlanSuccess,
} from "../../../../../domain/api-responses.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
  withTestSession,
} from "../../../_shared/testing/route-request.ts";

// B2-07 앱용 API: 비활성화·다시 활성화. 실제 route.ts의 PUT을 부르고, 새로 짜기는 B2-03의 실제 route.ts로,
// 결과는 B2-02의 실제 route.ts와 GET /api/recipes로 읽는다 (docs/api-v2.md 7.1). 오늘은 2026-12-02(수)다.

vi.mock(
  "../../../../../db/client.ts",
  async () =>
    (await import("../../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { PUT } = await import("./route.ts");
const { GET: GET_LIST } = await import("../../route.ts");
const { POST: REGENERATE } = await import(
  "../../../weeks/[weekStart]/plan/regenerate/route.ts"
);
const { GET: GET_PLAN } = await import(
  "../../../weeks/[weekStart]/plan/route.ts"
);

const TODAY = "2026-12-02";
const WEEKS = ["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21"];
const JEYUK = "제육볶음 + 밥";

const test = setUpRouteTestDatabase({ today: TODAY });

function setActive(recipeId: string | number, body: unknown) {
  return PUT(
    jsonRequest("PUT", `/api/recipes/${recipeId}/active`, body),
    routeParams({ recipeId: String(recipeId) }),
  );
}

async function jeyukInList() {
  const body: RecipeListSuccess = await (
    await GET_LIST(apiRequest("GET", "/api/recipes"))
  ).json();
  return body.view.groups[0].recipes.find((recipe) => recipe.name === JEYUK);
}

async function regenerateAndReadMenus(weekStart: string): Promise<string[]> {
  const result = await REGENERATE(
    jsonRequest("POST", `/api/weeks/${weekStart}/plan/regenerate`, {}),
    routeParams({ weekStart }),
  );
  expect(await result.json()).toMatchObject({ ok: true });
  const body: WeekPlanSuccess = await (
    await GET_PLAN(
      apiRequest("GET", `/api/weeks/${weekStart}/plan`),
      routeParams({ weekStart }),
    )
  ).json();
  return (body.view.plan?.days ?? []).flatMap((day) =>
    day.meals.flatMap((meal) =>
      meal.recipe === null ? [] : [meal.recipe.name],
    ),
  );
}

describe('B2-07 5번: "제육볶음 + 밥" 비활성화와 다시 활성화', () => {
  it("비활성화하면 이후 새로 짜기(B2-03) 결과에 나오지 않는다 (4주를 새로 짜 본다)", async () => {
    const id = await test.recipeId("lunch", JEYUK);

    const response = await setActive(id, { isActive: false });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: true, isActive: false });
    expect(await jeyukInList()).toMatchObject({ isActive: false });
    for (const weekStart of WEEKS) {
      expect(await regenerateAndReadMenus(weekStart), weekStart).not.toContain(
        JEYUK,
      );
    }
  });

  it("다시 활성화하면 일반 상태로 돌아온다", async () => {
    const id = await test.recipeId("lunch", JEYUK);
    await setActive(id, { isActive: false });

    const response = await setActive(id, { isActive: true });

    expect(await response.json()).toEqual({ ok: true, isActive: true });
    expect(await jeyukInList()).toMatchObject({ isActive: true });
  });

  it("같은 값으로 다시 불러도 ok다", async () => {
    const id = await test.recipeId("lunch", JEYUK);

    expect(await (await setActive(id, { isActive: true })).json()).toEqual({
      ok: true,
      isActive: true,
    });
  });
});

describe("그 밖의 거절", () => {
  it.each([["99999"], ["abc"]])(
    "없는 레시피 id %s는 not_found다",
    async (recipeId) => {
      expect(
        await (await setActive(recipeId, { isActive: false })).json(),
      ).toEqual({ ok: false, reason: "not_found" });
    },
  );

  it("isActive가 참/거짓이 아니면 data/의 invalid_input이 200으로 온다", async () => {
    const id = await test.recipeId("lunch", JEYUK);

    const response = await setActive(id, { isActive: "no" });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
    });
  });

  it("Content-Type이 JSON이 아니면 415다", async () => {
    const response = await PUT(
      new Request("http://localhost/api/recipes/1/active", {
        method: "PUT",
        body: JSON.stringify({ isActive: false }),
        headers: withTestSession({ "Content-Type": "text/plain" }),
      }),
      routeParams({ recipeId: "1" }),
    );

    expect(response.status).toBe(415);
  });
});
