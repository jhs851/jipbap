import { describe, expect, it, vi } from "vitest";
import { setUpRouteTestDatabase } from "../../../../data/testing/route-test-database.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../../_shared/testing/route-request.ts";

// B2-01 7번 (구현 뒤 추가된 조건): 주를 받는 API에 월요일이 아닌 날짜, 없는 날짜, 자리수가 다른 값을 넣으면
// 서버 오류가 아니라 400 invalid_input이 온다 (docs/api-v2.md 2.3). 끼니 주소의 날짜도 같은 값으로 본다.
// 실제 route.ts를 부른다. DB는 메모리 DB이고, 거절된 요청은 DB를 바꾸지 않는다.

vi.mock(
  "../../../../db/client.ts",
  async () =>
    (await import("../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { GET: getPlan } = await import("./plan/route.ts");
const { POST: regenerate } = await import("./plan/regenerate/route.ts");
const { POST: confirm } = await import("./plan/confirm/route.ts");
const { GET: getShopping } = await import("./shopping-list/route.ts");
const { PUT: putCheck } = await import(
  "./shopping-checks/[ingredientId]/route.ts"
);
const { GET: getRemembered } = await import("./remembered-meals/route.ts");
const { GET: weekToShow } = await import("../../week-to-show/route.ts");
const { PUT: putRecipe } = await import(
  "../../meals/[date]/[slot]/recipe/route.ts"
);
const { PUT: putOut, DELETE: deleteOut } = await import(
  "../../meals/[date]/[slot]/out/route.ts"
);
const { PUT: putRating, DELETE: deleteRating } = await import(
  "../../meals/[date]/[slot]/rating/route.ts"
);
const { DELETE: forgetRemembered } = await import(
  "../../remembered-meals/[date]/[slot]/route.ts"
);

const TODAY = "2026-12-02";
setUpRouteTestDatabase({ today: TODAY });

/** 화요일, 없는 날짜(2월 30일), 자리수가 다른 값. */
const BAD_WEEKS = ["2026-12-08", "2026-02-30", "2026-1-5"] as const;
/** 끼니 주소에 넣을 틀린 날짜. 화요일은 끼니 날짜로는 맞는 값이라 뺀다. */
const BAD_DATES = ["2026-02-30", "2026-1-5", "2026-13-01", "20261202"] as const;

type Call = (value: string) => Promise<Response>;

const WEEK_CALLS: Record<string, Call> = {
  "GET /api/weeks/{w}/plan": (w) =>
    getPlan(
      apiRequest("GET", `/api/weeks/${w}/plan`),
      routeParams({ weekStart: w }),
    ),
  "POST /api/weeks/{w}/plan/regenerate": (w) =>
    regenerate(
      jsonRequest("POST", `/api/weeks/${w}/plan/regenerate`, {}),
      routeParams({ weekStart: w }),
    ),
  "POST /api/weeks/{w}/plan/confirm": (w) =>
    confirm(
      jsonRequest("POST", `/api/weeks/${w}/plan/confirm`, {}),
      routeParams({ weekStart: w }),
    ),
  "GET /api/weeks/{w}/shopping-list": (w) =>
    getShopping(
      apiRequest("GET", `/api/weeks/${w}/shopping-list`),
      routeParams({ weekStart: w }),
    ),
  "PUT /api/weeks/{w}/shopping-checks/1": (w) =>
    putCheck(
      jsonRequest("PUT", `/api/weeks/${w}/shopping-checks/1`, {
        haveAtHome: true,
      }),
      routeParams({ weekStart: w, ingredientId: "1" }),
    ),
  "GET /api/weeks/{w}/remembered-meals": (w) =>
    getRemembered(
      apiRequest("GET", `/api/weeks/${w}/remembered-meals`),
      routeParams({ weekStart: w }),
    ),
};

const MEAL_CALLS: Record<string, Call> = {
  "PUT /api/meals/{d}/lunch/recipe": (d) =>
    putRecipe(
      jsonRequest("PUT", `/api/meals/${d}/lunch/recipe`, { recipeId: 1 }),
      routeParams({ date: d, slot: "lunch" }),
    ),
  "PUT /api/meals/{d}/lunch/out": (d) =>
    putOut(
      jsonRequest("PUT", `/api/meals/${d}/lunch/out`, { kind: "eat_out" }),
      routeParams({ date: d, slot: "lunch" }),
    ),
  "DELETE /api/meals/{d}/lunch/out": (d) =>
    deleteOut(
      apiRequest("DELETE", `/api/meals/${d}/lunch/out`),
      routeParams({ date: d, slot: "lunch" }),
    ),
  "PUT /api/meals/{d}/lunch/rating": (d) =>
    putRating(
      jsonRequest("PUT", `/api/meals/${d}/lunch/rating`, { rating: "good" }),
      routeParams({ date: d, slot: "lunch" }),
    ),
  "DELETE /api/meals/{d}/lunch/rating": (d) =>
    deleteRating(
      apiRequest("DELETE", `/api/meals/${d}/lunch/rating`),
      routeParams({ date: d, slot: "lunch" }),
    ),
  "DELETE /api/remembered-meals/{d}/lunch": (d) =>
    forgetRemembered(
      apiRequest("DELETE", `/api/remembered-meals/${d}/lunch`),
      routeParams({ date: d, slot: "lunch" }),
    ),
};

describe("B2-01 7번: 주 값이 틀리면 400 invalid_input이고 서버 오류가 아니다", () => {
  for (const [name, call] of Object.entries(WEEK_CALLS)) {
    it.each(BAD_WEEKS)(`${name} (%s)`, async (week) => {
      const response = await call(week);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        ok: false,
        reason: "invalid_input",
      });
    });
  }

  it("거절된 쓰기는 아무것도 저장하지 않는다 (2026-12-08 화요일에 새로 짜기 → 그 주와 화요일이 속한 주 모두 식단 없음)", async () => {
    await WEEK_CALLS["POST /api/weeks/{w}/plan/regenerate"]("2026-12-08");
    const response = await WEEK_CALLS["GET /api/weeks/{w}/plan"]("2026-12-07");
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.view.plan).toBeNull();
  });
});

describe("B2-01 7번 (끼니 주소): 날짜가 틀리면 400 invalid_input이다", () => {
  for (const [name, call] of Object.entries(MEAL_CALLS)) {
    it.each(BAD_DATES)(`${name} (%s)`, async (date) => {
      const response = await call(date);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        ok: false,
        reason: "invalid_input",
      });
    });
  }
});

describe("B2-01 7번 (보여줄 주): week-to-show는 거절하지 않고 오늘 주로 돌아간다 (docs/api-v2.md 3장)", () => {
  async function show(week: string) {
    const response = await weekToShow(
      apiRequest("GET", `/api/week-to-show?week=${week}&pickedOn=${TODAY}`),
    );
    expect(response.status).toBe(200);
    return response.json();
  }

  it("화요일 2026-12-08은 그 날짜가 속한 주(2026-12-07)로 맞춘다", async () => {
    expect((await show("2026-12-08")).weekStart).toBe("2026-12-07");
  });

  it.each(["2026-02-30", "2026-1-5"])(
    "없는 날짜·자리수가 다른 값(%s)은 오늘 주(2026-11-30)다",
    async (week) => {
      expect(await show(week)).toEqual({
        ok: true,
        today: TODAY,
        weekStart: "2026-11-30",
        day: TODAY,
      });
    },
  );
});

// BUG2-04: 아주 먼 주(9999-12-27)는 다음 주가 10000년이라 DB가 날짜를 받지 못해 500이 났다.
// 그 주와 앞뒤 주(다음 주 일요일까지)가 네 자리 연도 안에 드는 주만 받는다. 받는 마지막 주는 9999-12-13이다.
describe("BUG2-04: 아주 먼 주·날짜는 500이 아니라 400 invalid_input이다", () => {
  for (const [name, call] of Object.entries(WEEK_CALLS)) {
    it(`${name} (9999-12-27)`, async () => {
      const response = await call("9999-12-27");
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        ok: false,
        reason: "invalid_input",
      });
    });
  }

  for (const [name, call] of Object.entries(MEAL_CALLS)) {
    it(`${name} (9999-12-31)`, async () => {
      const response = await call("9999-12-31");
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        ok: false,
        reason: "invalid_input",
      });
    });
  }

  it("경계: 9999-12-20 주는 400, 그 앞 주 9999-12-13은 받는다 (식단 없음 200)", async () => {
    expect(
      (await WEEK_CALLS["GET /api/weeks/{w}/plan"]("9999-12-20")).status,
    ).toBe(400);
    const response = await WEEK_CALLS["GET /api/weeks/{w}/plan"]("9999-12-13");
    expect(response.status).toBe(200);
    expect((await response.json()).view.plan).toBeNull();
  });

  it("week-to-show에 9999-12-27을 넣으면 거절하지 않고 오늘 주로 돌아간다", async () => {
    const response = await weekToShow(
      apiRequest("GET", `/api/week-to-show?week=9999-12-27&pickedOn=${TODAY}`),
    );
    expect(await response.json()).toMatchObject({ weekStart: "2026-11-30" });
  });
});
