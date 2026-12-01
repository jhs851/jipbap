import { describe, expect, it, vi } from "vitest";
import { rememberMealOut } from "../../../data/remembered-meals.ts";
import { setUpRouteTestDatabase } from "../../../data/testing/route-test-database.ts";
import type { UpcomingRememberedMealsSuccess } from "../../../domain/api-responses.ts";
import { apiRequest } from "../_shared/testing/route-request.ts";

// B-7: 기억은 4주 뒤의 주까지 생긴다. GET /api/remembered-meals는 오늘이 든 주부터 뒤의 기억을 주마다 준다. 오늘은 2026-12-06(일).

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { GET } = await import("./route.ts");

const SUNDAY = "2026-12-06";
const test = setUpRouteTestDatabase({ today: SUNDAY });

async function read(): Promise<UpcomingRememberedMealsSuccess> {
  const response = await GET(apiRequest("GET", "/api/remembered-meals"));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  return response.json();
}

describe("GET /api/remembered-meals (B-7)", () => {
  it("기억이 없으면 빈 배열", async () => {
    expect(await read()).toEqual({ ok: true, view: [] });
  });

  it("여러 주의 기억이 주 순서로 묶여 온다. 주 안은 날짜·끼니 순서이고 기억이 없는 주는 없다", async () => {
    for (const [date, slot, kind] of [
      ["2027-01-03", "dinner", "skip"],
      ["2026-12-16", "dinner", "eat_out"],
      ["2026-12-14", "lunch", "eat_out"],
      ["2026-12-09", "dinner", "skip"],
    ] as const) {
      expect(
        await rememberMealOut(test.userId, { date, slot, kind }, test.db, {
          today: SUNDAY,
        }),
      ).toEqual({ ok: true });
    }

    expect(await read()).toEqual({
      ok: true,
      view: [
        {
          weekStart: "2026-12-07",
          meals: [
            {
              date: "2026-12-09",
              slot: "dinner",
              kind: "skip",
              unappliedReason: null,
            },
          ],
        },
        {
          weekStart: "2026-12-14",
          meals: [
            {
              date: "2026-12-14",
              slot: "lunch",
              kind: "eat_out",
              unappliedReason: null,
            },
            {
              date: "2026-12-16",
              slot: "dinner",
              kind: "eat_out",
              unappliedReason: null,
            },
          ],
        },
        {
          weekStart: "2026-12-28",
          meals: [
            {
              date: "2027-01-03",
              slot: "dinner",
              kind: "skip",
              unappliedReason: null,
            },
          ],
        },
      ],
    });
  });
});
