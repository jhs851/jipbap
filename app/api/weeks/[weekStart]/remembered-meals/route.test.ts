import { describe, expect, it, vi } from "vitest";
import { rememberMealOut } from "../../../../../data/remembered-meals.ts";
import { setUpRouteTestDatabase } from "../../../../../data/testing/route-test-database.ts";
import type {
  RememberedMealsSuccess,
  WeekPlanSuccess,
} from "../../../../../domain/api-responses.ts";
import {
  apiRequest,
  routeParams,
} from "../../../_shared/testing/route-request.ts";

// B2-31 기억해 둔 일정 읽기·지우기 API. 실제 route.ts의 GET과 지우기 route.ts의 DELETE를 부른다.
// 기억해 두기는 대화 입력의 적용(B2-21)이 부르는 data/ 함수라 준비로 직접 부른다. 오늘은 2026-12-06(일)이다.

vi.mock(
  "../../../../../db/client.ts",
  async () =>
    (await import("../../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { GET } = await import("./route.ts");
const { DELETE } = await import(
  "../../../remembered-meals/[date]/[slot]/route.ts"
);
const { GET: GET_PLAN } = await import("../plan/route.ts");

const SUNDAY = "2026-12-06";
const NEXT_WEEK = "2026-12-07";

const test = setUpRouteTestDatabase({ today: SUNDAY });

async function read(weekStart = NEXT_WEEK): Promise<RememberedMealsSuccess> {
  const response = await GET(
    apiRequest("GET", `/api/weeks/${weekStart}/remembered-meals`),
    routeParams({ weekStart }),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  return response.json();
}

function forget(date: string, slot: string) {
  return DELETE(
    apiRequest("DELETE", `/api/remembered-meals/${date}/${slot}`),
    routeParams({ date, slot }),
  );
}

async function rememberTwo() {
  for (const [date, slot, kind] of [
    ["2026-12-09", "dinner", "eat_out"],
    ["2026-12-11", "lunch", "skip"],
  ] as const) {
    expect(
      await rememberMealOut(test.userId, { date, slot, kind }, test.db, {
        today: SUNDAY,
      }),
    ).toEqual({ ok: true });
  }
}

describe("B2-31 1번: 앱용 API로 다음 주의 기억해 둔 일정을 읽는다", () => {
  it("두 끼니가 날짜·끼니·외식/스킵과 함께 오고, 그 주의 식단 읽기(4.1)는 여전히 식단 없음이다", async () => {
    await rememberTwo();

    expect(await read()).toEqual({
      ok: true,
      view: [
        {
          date: "2026-12-09",
          slot: "dinner",
          kind: "eat_out",
          unappliedReason: null,
        },
        {
          date: "2026-12-11",
          slot: "lunch",
          kind: "skip",
          unappliedReason: null,
        },
      ],
    });
    const plan: WeekPlanSuccess = await (
      await GET_PLAN(
        apiRequest("GET", `/api/weeks/${NEXT_WEEK}/plan`),
        routeParams({ weekStart: NEXT_WEEK }),
      )
    ).json();
    expect(plan.view.plan).toBeNull();
  });

  it("기억이 없는 주는 빈 목록이다", async () => {
    expect(await read()).toEqual({ ok: true, view: [] });
  });

  it("주 값이 월요일이 아니면 400 invalid_input이다", async () => {
    const response = await GET(
      apiRequest("GET", "/api/weeks/2026-12-08/remembered-meals"),
      routeParams({ weekStart: "2026-12-08" }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
    });
  });
});

describe("B2-31 3번: 앱에서 지운다", () => {
  it("2026-12-11 점심을 지우면 다시 읽을 때 2026-12-09 저녁만 온다", async () => {
    await rememberTwo();

    const response = await forget("2026-12-11", "lunch");

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: true });
    expect((await read()).view).toEqual([
      {
        date: "2026-12-09",
        slot: "dinner",
        kind: "eat_out",
        unappliedReason: null,
      },
    ]);
  });

  it("기억이 없던 끼니를 지워도 ok다", async () => {
    expect(await (await forget("2026-12-12", "dinner")).json()).toEqual({
      ok: true,
    });
  });

  it.each([
    ["abc", "dinner"],
    ["2026-12-11", "brunch"],
  ])("주소의 칸 %s %s는 400 invalid_input이다", async (date, slot) => {
    const response = await forget(date, slot);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
    });
  });
});
