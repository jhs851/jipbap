import { describe, expect, it, vi } from "vitest";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../../../data/testing/route-test-database.ts";
import type { WeekPlanSuccess } from "../../../../../../domain/api-responses.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
  withTestSession,
} from "../../../../_shared/testing/route-request.ts";

// B2-03 앱용 API: 확정. 실제 route.ts의 POST를 부르고, 주 상태는 B2-02의 실제 route.ts(GET)로 읽는다.
// 오늘은 2026-12-02(수)다.

vi.mock(
  "../../../../../../db/client.ts",
  async () =>
    (await import("../../../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { POST } = await import("./route.ts");
const { POST: REGENERATE } = await import("../regenerate/route.ts");
const { GET } = await import("../route.ts");

const TODAY = "2026-12-02";
const LAST_WEEK = "2026-11-23";
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";

const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";

const DAYS: WeekDays = {
  mon: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
  tue: ["소고기 안심 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
  wed: ["오징어볶음 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["두부 김치찌개 + 밥", APPLE_2, "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
};

const test = setUpRouteTestDatabase({ today: TODAY });

function confirm(weekStart: string) {
  return POST(
    jsonRequest("POST", `/api/weeks/${weekStart}/plan/confirm`, {}),
    routeParams({ weekStart }),
  );
}

async function readWeek(weekStart: string): Promise<WeekPlanSuccess> {
  const response = await GET(
    apiRequest("GET", `/api/weeks/${weekStart}/plan`),
    routeParams({ weekStart }),
  );
  return response.json();
}

describe("B2-03 3번: 초안을 확정한다", () => {
  it("200 ok이고, B2-02로 읽으면 주 상태가 확정(confirmed)이다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const response = await confirm(THIS_WEEK);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: true });
    expect((await readWeek(THIS_WEEK)).view.plan?.status).toBe("confirmed");
  });

  it('확정된 주에 새로 짜기를 부르면 "확정된 주" 거절 사유 confirmed_week가 온다 (v1 Q6)', async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    await confirm(NEXT_WEEK);

    const response = await REGENERATE(
      jsonRequest("POST", `/api/weeks/${NEXT_WEEK}/plan/regenerate`, {}),
      routeParams({ weekStart: NEXT_WEEK }),
    );

    expect(await response.json()).toEqual({
      ok: false,
      reason: "confirmed_week",
    });
  });

  it("두 번 불러도 ok다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    await confirm(THIS_WEEK);

    expect(await (await confirm(THIS_WEEK)).json()).toEqual({ ok: true });
  });

  it("식단이 없는 주는 no_plan이다", async () => {
    expect(await (await confirm(NEXT_WEEK)).json()).toEqual({
      ok: false,
      reason: "no_plan",
    });
  });
});

describe("B2-03 4번: 과거 주를 확정 (v1 N1)", () => {
  it("보기 전용 거절 사유 past_week가 오고 초안 그대로다", async () => {
    await test.insertWeekPlan({ weekStart: LAST_WEEK, days: DAYS });

    const response = await confirm(LAST_WEEK);

    expect(await response.json()).toEqual({ ok: false, reason: "past_week" });
    expect((await readWeek(LAST_WEEK)).view.plan?.status).toBe("draft");
  });
});

describe("요청 모양이 틀림 (docs/api-v2.md 2.3·2.4)", () => {
  it("주 값 abc는 400 invalid_input이다", async () => {
    const response = await confirm("abc");

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
    });
  });

  it("Content-Type이 JSON이 아니면 415이고 확정하지 않는다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const response = await POST(
      new Request(`http://localhost/api/weeks/${THIS_WEEK}/plan/confirm`, {
        method: "POST",
        body: "{}",
        headers: withTestSession({
          "Content-Type": "application/x-www-form-urlencoded",
        }),
      }),
      routeParams({ weekStart: THIS_WEEK }),
    );

    expect(response.status).toBe(415);
    expect((await readWeek(THIS_WEEK)).view.plan?.status).toBe("draft");
  });
});
