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

// B2-03 앱용 API: 새로 짜기. 실제 route.ts의 POST를 부르고, 결과는 B2-02의 실제 route.ts(GET)로 읽어 확인한다.
// 앱의 DB만 메모리 DB로 바꿔 끼운다 (docs/api-v2.md 7.1). 오늘은 2026-12-02(수)다.

vi.mock(
  "../../../../../../db/client.ts",
  async () =>
    (await import("../../../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { POST } = await import("./route.ts");
const { GET } = await import("../route.ts");

const TODAY = "2026-12-02";
const LAST_WEEK = "2026-11-23";
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";

const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";

/** 수요일 저녁이 외식인 초안. */
const DAYS: WeekDays = {
  mon: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
  tue: ["소고기 안심 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
  wed: ["오징어볶음 + 밥", BANANA_2, "eat_out"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["두부 김치찌개 + 밥", APPLE_2, "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
};

const test = setUpRouteTestDatabase({ today: TODAY });

async function regenerate(weekStart: string, headers = {}) {
  return POST(
    jsonRequest("POST", `/api/weeks/${weekStart}/plan/regenerate`, {}, headers),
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

describe("B2-03 1번: 식단이 없는 주를 새로 짜면 초안이 저장된다", () => {
  it.each([
    ["이번 주", THIS_WEEK],
    ["미래 주", NEXT_WEEK],
  ])(
    "%s: 200 ok, 이어서 B2-02로 읽으면 초안이고 7일 모두 세 끼가 채워져 있다 (치팅 칸은 치팅)",
    async (_label, weekStart) => {
      const response = await regenerate(weekStart);

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toEqual({
        ok: true,
        missedDayCount: expect.any(Number),
      });

      const { view } = await readWeek(weekStart);
      expect(view.plan?.status).toBe("draft");
      expect(view.plan?.days).toHaveLength(7);
      for (const day of view.plan?.days ?? []) {
        const kinds = day.meals.map((meal) => meal.kind);
        const isCheatDay = day.weekday === "sun";
        expect(kinds, day.date).toEqual(
          isCheatDay
            ? ["cheat", "recipe", "recipe"]
            : ["recipe", "recipe", "recipe"],
        );
      }
    },
  );
});

describe("B2-03 2번: 외식 칸이 있는 초안을 다시 짜도 외식 칸은 그대로다 (v1 Q8)", () => {
  it("수요일 저녁 외식이 남고, 나머지 칸은 다시 채워진다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const response = await regenerate(THIS_WEEK);
    expect(await response.json()).toMatchObject({ ok: true });

    const days = (await readWeek(THIS_WEEK)).view.plan?.days ?? [];
    expect(days[2].meals[2]).toMatchObject({
      date: "2026-12-02",
      slot: "dinner",
      kind: "eat_out",
      recipe: null,
    });
    const otherKinds = days
      .flatMap((day) => day.meals)
      .filter((meal) => !(meal.date === "2026-12-02" && meal.slot === "dinner"))
      .map((meal) => meal.kind);
    expect(otherKinds.filter((kind) => kind === "recipe")).toHaveLength(19);
    expect(otherKinds.filter((kind) => kind === "cheat")).toHaveLength(1);
  });
});

describe("B2-03 3번: 확정된 주에 새로 짜기", () => {
  it('"확정된 주" 거절 사유 confirmed_week가 200으로 오고 식단은 그대로다', async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const before = await readWeek(THIS_WEEK);

    const response = await regenerate(THIS_WEEK);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "confirmed_week",
    });
    expect(await readWeek(THIS_WEEK)).toEqual(before);
  });
});

describe("B2-03 4번: 과거 주에 새로 짜기 (v1 N1)", () => {
  it("보기 전용 거절 사유 past_week가 오고 식단은 그대로다", async () => {
    await test.insertWeekPlan({ weekStart: LAST_WEEK, days: DAYS });
    const before = await readWeek(LAST_WEEK);

    const response = await regenerate(LAST_WEEK);

    expect(await response.json()).toEqual({ ok: false, reason: "past_week" });
    expect(await readWeek(LAST_WEEK)).toEqual(before);
  });

  it("오늘은 앱용 API의 오늘이다: X-E2E-Today가 2026-12-08이면 2026-11-30 주가 과거 주다 (B2-01 4번)", async () => {
    const response = await regenerate(THIS_WEEK, {
      "X-E2E-Today": "2026-12-08",
    });

    expect(await response.json()).toEqual({ ok: false, reason: "past_week" });
  });
});

describe("요청 모양이 틀림 (docs/api-v2.md 2.3·2.4)", () => {
  it.each([["abc"], ["2026-12-01"]])(
    "주 값 %s는 400 invalid_input이다",
    async (weekStart) => {
      const response = await regenerate(weekStart);

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        ok: false,
        reason: "invalid_input",
      });
    },
  );

  it("Content-Type이 JSON이 아니면 415이고 식단을 만들지 않는다", async () => {
    const response = await POST(
      new Request(`http://localhost/api/weeks/${THIS_WEEK}/plan/regenerate`, {
        method: "POST",
        body: "{}",
        headers: withTestSession({ "Content-Type": "text/plain" }),
      }),
      routeParams({ weekStart: THIS_WEEK }),
    );

    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "unsupported_media_type",
    });
    expect((await readWeek(THIS_WEEK)).view.plan).toBeNull();
  });

  it("본문이 JSON 객체가 아니면(빈 본문) 400 invalid_input이다", async () => {
    const response = await POST(
      new Request(`http://localhost/api/weeks/${THIS_WEEK}/plan/regenerate`, {
        method: "POST",
        headers: withTestSession({ "Content-Type": "application/json" }),
      }),
      routeParams({ weekStart: THIS_WEEK }),
    );

    expect(response.status).toBe(400);
    expect((await readWeek(THIS_WEEK)).view.plan).toBeNull();
  });

  it("DB에 닿지 못하면 500 unexpected다", async () => {
    test.disconnect();
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await regenerate(THIS_WEEK);

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ ok: false, reason: "unexpected" });
  });
});
