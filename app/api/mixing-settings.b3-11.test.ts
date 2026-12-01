import { beforeEach, describe, expect, it, vi } from "vitest";
import { rememberMealOut } from "../../data/remembered-meals.ts";
import {
  type RouteTestUser,
  setUpRouteTestDatabase,
} from "../../data/testing/route-test-database.ts";
import type { WeekPlanSuccess } from "../../domain/api-responses.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "./_shared/testing/route-request.ts";

// B3-11 설정·기억해 둔 일정 두 사용자 섞임 검사 (docs/tickets-v3.md B3-11 1·3번).
// X는 setUpRouteTestDatabase의 계정(test.userId), Y는 둘째 승인된 계정이다. Y의 설정은 시드 기본값으로 따로 있다(B3-12 전에는 테스트 준비물이 넣음).

vi.mock(
  "../../db/client.ts",
  async () => (await import("../../data/testing/app-db-mock.ts")).appDbMock,
);

const settingsRoute = await import("./settings/route.ts");
const carbFatRoute = await import("./settings/nutrition-extra/route.ts");
const dislikedRoute = await import("./settings/disliked-ingredients/route.ts");
const remindersRoute = await import("./settings/rating-reminders/route.ts");
const regenerateRoute = await import(
  "./weeks/[weekStart]/plan/regenerate/route.ts"
);
const planRoute = await import("./weeks/[weekStart]/plan/route.ts");
const upcomingRoute = await import("./remembered-meals/route.ts");

const TODAY = "2026-12-02"; // 수
const NEXT_WEEK = "2026-12-07";
const NEXT_FRIDAY = "2026-12-11";

const test = setUpRouteTestDatabase({ today: TODAY });

let y: RouteTestUser;
let yCount = 0;

beforeEach(async () => {
  yCount += 1;
  y = await test.signUpApprovedUser(`settings-y${yCount}@example.com`);
  await test.copyRecipesTo(y.userId, " (Y)");
});

function asY(): Record<string, string> {
  return { cookie: y.cookie };
}

async function readSettings(headers: Record<string, string>) {
  const response = await settingsRoute.GET(
    apiRequest("GET", "/api/settings", headers),
  );
  expect(response.status).toBe(200);
  return (await response.json()).view;
}

describe("B3-11 1번: 설정은 사람마다 한 줄이다", () => {
  it("GET: X와 Y는 각자의 설정을 읽는다", async () => {
    const changed = await settingsRoute.PUT(
      jsonRequest("PUT", "/api/settings", {
        dailyKcal: 2100,
        dailyProteinG: 170,
        cheatWeekday: "sat",
        cheatSlot: "dinner",
      }),
    );
    expect((await changed.json()).ok).toBe(true);
    expect((await readSettings({})).dailyKcal).toBe(2100);
    const yView = await readSettings(asY());
    expect(yView.dailyKcal).toBe(1800);
    expect(yView.cheatWeekday).toBe("sun");
  });

  it("PUT 네 항목·탄수지방·싫어하는 재료·평가 알림: Y가 바꿔도 X의 설정은 그대로다", async () => {
    const xBefore = await readSettings({});
    const calls = [
      settingsRoute.PUT(
        jsonRequest(
          "PUT",
          "/api/settings",
          {
            dailyKcal: 1900,
            dailyProteinG: 150,
            cheatWeekday: "fri",
            cheatSlot: "lunch",
          },
          asY(),
        ),
      ),
      carbFatRoute.PUT(
        jsonRequest(
          "PUT",
          "/api/settings/nutrition-extra",
          { dailyCarbG: 120, dailyFatG: 40 },
          asY(),
        ),
      ),
      dislikedRoute.PUT(
        jsonRequest(
          "PUT",
          "/api/settings/disliked-ingredients",
          { text: "Y는 오이를 싫어함" },
          asY(),
        ),
      ),
      remindersRoute.PUT(
        jsonRequest(
          "PUT",
          "/api/settings/rating-reminders",
          {
            lunch: { enabled: false, time: "13:00" },
            dinner: { enabled: false, time: "20:00" },
          },
          asY(),
        ),
      ),
    ];
    for (const call of calls) {
      const response = await call;
      expect(response.status).toBe(200);
      expect((await response.json()).ok).toBe(true);
    }
    const yView = await readSettings(asY());
    expect(yView).toMatchObject({
      dailyKcal: 1900,
      dailyCarbG: 120,
      dislikedIngredients: "Y는 오이를 싫어함",
    });
    expect(await readSettings({})).toEqual(xBefore);
  });
});

describe("B3-11 3번: X가 기억해 둔 일정은 Y의 식단에 쓰이지 않는다", () => {
  it("같은 끼니를 X와 Y가 각자 기억할 수 있고, Y의 다음 주 식단은 X의 기억을 쓰지 않는다", async () => {
    const meal = { date: NEXT_FRIDAY, slot: "dinner", kind: "eat_out" };
    expect(
      await rememberMealOut(test.userId, meal, test.db, { today: TODAY }),
    ).toEqual({ ok: true });

    // Y는 기억이 없다
    const upcoming = await upcomingRoute.GET(
      apiRequest("GET", "/api/remembered-meals", asY()),
    );
    expect(JSON.stringify(await upcoming.json())).not.toContain(NEXT_FRIDAY);

    const regenerated = await regenerateRoute.POST(
      jsonRequest("POST", `/api/weeks/${NEXT_WEEK}/plan/regenerate`, {}, asY()),
      routeParams({ weekStart: NEXT_WEEK }),
    );
    expect((await regenerated.json()).ok).toBe(true);
    const plan = await planRoute.GET(
      apiRequest("GET", `/api/weeks/${NEXT_WEEK}/plan`, asY()),
      routeParams({ weekStart: NEXT_WEEK }),
    );
    const view = ((await plan.json()) as WeekPlanSuccess).view;
    const friday = view.plan?.days.find((day) => day.date === NEXT_FRIDAY);
    expect(friday?.meals.find((m) => m.slot === "dinner")?.kind).toBe("recipe");

    // Y가 같은 끼니를 기억해도 X의 기억과 겹치지 않는다 (기본 키 (user_id, date, slot))
    const later = { date: "2026-12-18", slot: "dinner", kind: "skip" };
    expect(
      await rememberMealOut(test.userId, later, test.db, { today: TODAY }),
    ).toEqual({ ok: true });
    expect(
      await rememberMealOut(y.userId, { ...later, kind: "eat_out" }, test.db, {
        today: TODAY,
      }),
    ).toEqual({ ok: true });
    const xUpcoming = await upcomingRoute.GET(
      apiRequest("GET", "/api/remembered-meals"),
    );
    const xBody = JSON.stringify(await xUpcoming.json());
    expect(xBody).toContain(NEXT_FRIDAY);
    expect(xBody).toContain('"kind":"skip"');
  });
});
