import { beforeEach, describe, expect, it, vi } from "vitest";
import { getMenuRatingHistory } from "../../data/meal-rating.ts";
import { rememberMealOut } from "../../data/remembered-meals.ts";
import {
  createSundayDraft,
  findSundayDraftUsers,
} from "../../data/sunday-draft.ts";
import {
  type RouteTestUser,
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../data/testing/route-test-database.ts";
import { getWeekPlanView } from "../../data/week-plan.ts";
import { loadWeekBoundary } from "../../data/week-store.ts";
import type {
  ShoppingListSuccess,
  WeekPlanSuccess,
} from "../../domain/api-responses.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "./_shared/testing/route-request.ts";

// B3-09 식단 영역 두 사용자 섞임 검사 (docs/tickets-v3.md B3-09 1~3번, 설계 1.7·2장).
// X는 setUpRouteTestDatabase의 계정(test.userId, 요청에 저절로 실리는 세션)이고 시드는 X의 것이다.
// Y는 둘째 승인된 계정이다. X의 레시피·재료를 복사해 Y의 것으로 준다(재료 이름은 C 전이라 끝에 " (Y)").
// 식단·칸·교체·외식/스킵·확정·평가·장보기·기억해 둔 일정 API마다: Y가 X의 날짜·칸·재료 번호로 불러도
// "없음"과 같은 거절이고(식단이 아예 없는 주와 같은 응답), X의 데이터는 그대로다.

vi.mock(
  "../../db/client.ts",
  async () => (await import("../../data/testing/app-db-mock.ts")).appDbMock,
);

const planRoute = await import("./weeks/[weekStart]/plan/route.ts");
const regenerateRoute = await import(
  "./weeks/[weekStart]/plan/regenerate/route.ts"
);
const confirmRoute = await import("./weeks/[weekStart]/plan/confirm/route.ts");
const swapRoute = await import("./meals/[date]/[slot]/recipe/route.ts");
const outRoute = await import("./meals/[date]/[slot]/out/route.ts");
const ratingRoute = await import("./meals/[date]/[slot]/rating/route.ts");
const shoppingListRoute = await import(
  "./weeks/[weekStart]/shopping-list/route.ts"
);
const shoppingCheckRoute = await import(
  "./weeks/[weekStart]/shopping-checks/[ingredientId]/route.ts"
);
const weekRememberedRoute = await import(
  "./weeks/[weekStart]/remembered-meals/route.ts"
);
const upcomingRememberedRoute = await import("./remembered-meals/route.ts");
const forgetRememberedRoute = await import(
  "./remembered-meals/[date]/[slot]/route.ts"
);

const TODAY = "2026-12-02"; // 수
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";
/** 아무도 식단이 없는 주. "없음" 응답이 이 주와 같은지 본다. */
const EMPTY_WEEK = "2026-12-21";
const WED = "2026-12-02";
const TUE = "2026-12-01";

const MOKSAL = "돼지 목살 구이 + 밥";
const SALMON = "연어 구이 + 밥";
const BANANA_2 = "셰이크 2스쿱 + 바나나";

/** 화 점심 외식, 수 점심 목살(오늘, 평가할 수 있는 칸). 규칙 검사 없이 넣는다. */
const DAYS: WeekDays = {
  mon: [MOKSAL, BANANA_2, SALMON],
  tue: ["eat_out", "셰이크 2스쿱 + 사과", SALMON],
  wed: [MOKSAL, BANANA_2, "대구 구이 + 밥"],
  thu: ["제육볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["두부 김치찌개 + 밥", BANANA_2, "소고기 등심 + 밥"],
  sat: ["오징어볶음 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
};

const test = setUpRouteTestDatabase({ today: TODAY });

let y: RouteTestUser;
let yCount = 0;
/** X의 레시피 id → Y의 복사본 id */
let yRecipeOf: Map<number, number>;

beforeEach(async () => {
  // 시드 되돌리기(resetToSeed)가 레시피·식단을 모두 지우므로 Y의 데이터도 테스트마다 다시 만든다
  yCount += 1;
  y = await test.signUpApprovedUser(`y${yCount}@example.com`);
  yRecipeOf = await test.copyRecipesTo(y.userId, " (Y)");
});

/** Y로 부를 때의 머리글 */
function asY(): Record<string, string> {
  return { cookie: y.cookie };
}

async function readPlan(weekStart: string, headers: Record<string, string>) {
  const response = await planRoute.GET(
    apiRequest("GET", `/api/weeks/${weekStart}/plan`, headers),
    routeParams({ weekStart }),
  );
  expect(response.status).toBe(200);
  return ((await response.json()) as WeekPlanSuccess).view;
}

async function readShopping(
  weekStart: string,
  headers: Record<string, string>,
) {
  const response = await shoppingListRoute.GET(
    apiRequest("GET", `/api/weeks/${weekStart}/shopping-list`, headers),
    routeParams({ weekStart }),
  );
  expect(response.status).toBe(200);
  return ((await response.json()) as ShoppingListSuccess).view;
}

function recipeIdsOf(view: Awaited<ReturnType<typeof readPlan>>): number[] {
  return (view.plan?.days ?? []).flatMap((day) =>
    day.meals.flatMap((meal) =>
      meal.kind === "recipe" ? [meal.recipe.id] : [],
    ),
  );
}

/** X의 이번 주 식단 전체 (비교용). */
function xWeek() {
  return getWeekPlanView(test.userId, THIS_WEEK, test.db, { today: TODAY });
}

async function respond(response: Promise<Response>) {
  const settled = await response;
  return { status: settled.status, body: await settled.json() };
}

describe("B3-09 2번: X와 Y가 같은 주에 식단을 가진다", () => {
  it("각자 새로 짜면 각자의 식단이 따로 있고(각자의 레시피로), X가 확정해도 Y는 초안이다", async () => {
    for (const headers of [{}, asY()]) {
      const response = await regenerateRoute.POST(
        jsonRequest(
          "POST",
          `/api/weeks/${NEXT_WEEK}/plan/regenerate`,
          {},
          headers,
        ),
        routeParams({ weekStart: NEXT_WEEK }),
      );
      expect(response.status).toBe(200);
      expect((await response.json()).ok).toBe(true);
    }
    const xIds = new Set(yRecipeOf.keys());
    const yIds = new Set(yRecipeOf.values());
    const xView = await readPlan(NEXT_WEEK, {});
    const yView = await readPlan(NEXT_WEEK, asY());
    expect(recipeIdsOf(xView).length).toBeGreaterThan(0);
    expect(recipeIdsOf(xView).every((id) => xIds.has(id))).toBe(true);
    expect(recipeIdsOf(yView).length).toBeGreaterThan(0);
    expect(recipeIdsOf(yView).every((id) => yIds.has(id))).toBe(true);

    const confirmed = await confirmRoute.POST(
      jsonRequest("POST", `/api/weeks/${NEXT_WEEK}/plan/confirm`, {}),
      routeParams({ weekStart: NEXT_WEEK }),
    );
    expect(confirmed.status).toBe(200);
    expect((await readPlan(NEXT_WEEK, {})).plan?.status).toBe("confirmed");
    expect((await readPlan(NEXT_WEEK, asY())).plan?.status).toBe("draft");
  });
});

describe("B3-09 1·3번: Y가 X의 식단을 부르면 식단이 없는 주와 같은 응답이고 X의 데이터는 그대로다", () => {
  beforeEach(async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
  });

  it("GET 식단: Y에게는 식단 없음이다", async () => {
    const yView = await readPlan(THIS_WEEK, asY());
    expect(yView.plan).toBeNull();
    expect((await readPlan(THIS_WEEK, {})).plan).not.toBeNull();
  });

  it("POST 확정: Y는 no_plan이고 X의 초안은 그대로다", async () => {
    const call = (weekStart: string) =>
      respond(
        confirmRoute.POST(
          jsonRequest(
            "POST",
            `/api/weeks/${weekStart}/plan/confirm`,
            {},
            asY(),
          ),
          routeParams({ weekStart }),
        ),
      );
    const onX = await call(THIS_WEEK);
    expect(onX).toEqual(await call(EMPTY_WEEK));
    expect(onX.body).toEqual({ ok: false, reason: "no_plan" });
    expect((await xWeek()).plan?.status).toBe("draft");
  });

  it("POST 새로 짜기: Y는 자기 식단을 새로 만들 뿐 X의 칸은 그대로다", async () => {
    const before = await xWeek();
    const response = await regenerateRoute.POST(
      jsonRequest("POST", `/api/weeks/${THIS_WEEK}/plan/regenerate`, {}, asY()),
      routeParams({ weekStart: THIS_WEEK }),
    );
    expect(response.status).toBe(200);
    expect(await xWeek()).toEqual(before);
    expect((await readPlan(THIS_WEEK, asY())).plan).not.toBeNull();
  });

  it("PUT 교체·외식 표시, DELETE 외식 해제: Y는 no_plan이고 X의 칸은 그대로다", async () => {
    const before = await xWeek();
    const xMeal = before.plan?.days[2]?.meals[0];
    if (xMeal?.kind !== "recipe") throw new Error("수 점심이 레시피가 아니다");
    const xCandidate = xMeal.swapCandidates[0]?.recipe.id;
    if (xCandidate === undefined) throw new Error("교체 후보가 없다");

    const calls = [
      (date: string) =>
        swapRoute.PUT(
          jsonRequest(
            "PUT",
            `/api/meals/${date}/lunch/recipe`,
            { recipeId: xCandidate },
            asY(),
          ),
          routeParams({ date, slot: "lunch" }),
        ),
      (date: string) =>
        outRoute.PUT(
          jsonRequest(
            "PUT",
            `/api/meals/${date}/lunch/out`,
            { kind: "skip" },
            asY(),
          ),
          routeParams({ date, slot: "lunch" }),
        ),
      (date: string) =>
        outRoute.DELETE(
          apiRequest("DELETE", `/api/meals/${date}/lunch/out`, asY()),
          routeParams({ date, slot: "lunch" }),
        ),
    ];
    for (const call of calls) {
      for (const date of [WED, TUE]) {
        const onX = await respond(call(date));
        expect(onX).toEqual(await respond(call("2026-12-23")));
        expect(onX.body).toEqual({ ok: false, reason: "no_plan" });
      }
    }
    expect(await xWeek()).toEqual(before);
  });

  it("PUT 교체: Y가 자기 식단에 X의 레시피 번호를 넣으려 하면 not_a_candidate이고 Y의 칸도 그대로다", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      days: DAYS,
      userId: y.userId,
    });
    const yBefore = await readPlan(THIS_WEEK, asY());
    const yMeal = yBefore.plan?.days[2]?.meals[0];
    if (yMeal?.kind !== "recipe")
      throw new Error("Y의 수 점심이 레시피가 아니다");
    // X의 레시피 가운데 Y의 그 칸 첫 후보와 같은 메뉴의 원본
    const yCandidate = yMeal.swapCandidates[0]?.recipe.id;
    const xOriginal = [...yRecipeOf.entries()].find(
      ([, copy]) => copy === yCandidate,
    )?.[0];
    if (xOriginal === undefined) throw new Error("원본 레시피가 없다");

    const response = await swapRoute.PUT(
      jsonRequest(
        "PUT",
        `/api/meals/${WED}/lunch/recipe`,
        { recipeId: xOriginal },
        asY(),
      ),
      routeParams({ date: WED, slot: "lunch" }),
    );
    expect(await response.json()).toEqual({
      ok: false,
      reason: "not_a_candidate",
    });
    expect(await readPlan(THIS_WEEK, asY())).toEqual(yBefore);
  });

  it("PUT·DELETE 평가: Y는 no_plan이고 X의 평가와 메뉴 이력은 그대로다", async () => {
    const saved = await ratingRoute.PUT(
      jsonRequest("PUT", `/api/meals/${WED}/lunch/rating`, { rating: "again" }),
      routeParams({ date: WED, slot: "lunch" }),
    );
    expect(await saved.json()).toEqual({ ok: true, rating: "again" });
    const xHistory = await getMenuRatingHistory(test.userId, test.db);
    expect(xHistory).toEqual([{ name: MOKSAL, again: 1, meh: 0 }]);

    const put = (date: string) =>
      respond(
        ratingRoute.PUT(
          jsonRequest(
            "PUT",
            `/api/meals/${date}/lunch/rating`,
            { rating: "meh" },
            asY(),
          ),
          routeParams({ date, slot: "lunch" }),
        ),
      );
    const del = (date: string) =>
      respond(
        ratingRoute.DELETE(
          apiRequest("DELETE", `/api/meals/${date}/lunch/rating`, asY()),
          routeParams({ date, slot: "lunch" }),
        ),
      );
    // 평가는 날짜 잠금(이번 주의 오늘·지난 끼니)이 먼저라 다른 주와 비교하지 않는다. Y는 이번 주 식단이 없으므로 식단 없는 날과 같은 no_plan이다
    const onXPut = await put(WED);
    const onXDel = await del(WED);
    expect(onXPut.body).toEqual({ ok: false, reason: "no_plan" });
    expect(onXDel.body).toEqual({ ok: false, reason: "no_plan" });

    expect(await getMenuRatingHistory(test.userId, test.db)).toEqual(xHistory);
    expect(await getMenuRatingHistory(y.userId, test.db)).toEqual([]);
    const wedLunch = (await xWeek()).plan?.days[2]?.meals[0];
    expect(wedLunch?.rating).toBe("again");
  });

  it("GET 장보기·PUT 집에 있음: Y에게는 목록이 없고, X의 재료 번호로 체크하면 거절되며 X의 체크는 그대로다", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      days: DAYS,
      status: "confirmed",
    });
    const xList = await readShopping(THIS_WEEK, {});
    const xItem = xList.list?.categories.flatMap((group) => group.items)[0];
    if (xItem === undefined) throw new Error("X의 장보기 품목이 없다");
    expect((await readShopping(THIS_WEEK, asY())).list).toBeNull();

    const check = (weekStart: string, headers: Record<string, string>) =>
      respond(
        shoppingCheckRoute.PUT(
          jsonRequest(
            "PUT",
            `/api/weeks/${weekStart}/shopping-checks/${xItem.ingredientId}`,
            { haveAtHome: true },
            headers,
          ),
          routeParams({ weekStart, ingredientId: String(xItem.ingredientId) }),
        ),
      );
    // Y는 그 주에 확정된 식단이 없다: 식단이 없는 주와 같은 응답
    const onX = await check(THIS_WEEK, asY());
    expect(onX).toEqual(await check(EMPTY_WEEK, asY()));
    expect(onX.body).toEqual({ ok: false, reason: "no_confirmed_plan" });

    // Y도 확정된 식단이 있을 때: X의 재료 번호는 없는 재료와 같다
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      days: DAYS,
      status: "confirmed",
      userId: y.userId,
    });
    const withPlan = await check(THIS_WEEK, asY());
    expect(withPlan.body).toEqual({ ok: false, reason: "unknown_ingredient" });
    const unknown = await respond(
      shoppingCheckRoute.PUT(
        jsonRequest(
          "PUT",
          `/api/weeks/${THIS_WEEK}/shopping-checks/999999`,
          { haveAtHome: true },
          asY(),
        ),
        routeParams({ weekStart: THIS_WEEK, ingredientId: "999999" }),
      ),
    );
    expect(withPlan).toEqual(unknown);

    expect(await readShopping(THIS_WEEK, {})).toEqual(xList);
    // Y의 목록에는 Y의 재료만 있다 (이름 끝 " (Y)")
    const yNames = (await readShopping(THIS_WEEK, asY())).list?.categories
      .flatMap((group) => group.items)
      .map((item) => item.name);
    expect(yNames?.length).toBeGreaterThan(0);
    expect(yNames?.every((name) => name.endsWith(" (Y)"))).toBe(true);
  });
});

describe("B3-09 1·3번: 기억해 둔 일정", () => {
  const FAR_WEEK = "2026-12-14";
  const FAR_WED = "2026-12-16";

  beforeEach(async () => {
    const saved = await rememberMealOut(
      test.userId,
      { date: FAR_WED, slot: "dinner", kind: "eat_out" },
      test.db,
      { today: TODAY },
    );
    expect(saved).toEqual({ ok: true });
  });

  it("GET 그 주·다가오는 기억: Y에게는 없다", async () => {
    const week = await weekRememberedRoute.GET(
      apiRequest("GET", `/api/weeks/${FAR_WEEK}/remembered-meals`, asY()),
      routeParams({ weekStart: FAR_WEEK }),
    );
    expect(await week.json()).toEqual({ ok: true, view: [] });
    const upcoming = await upcomingRememberedRoute.GET(
      apiRequest("GET", "/api/remembered-meals", asY()),
    );
    expect(await upcoming.json()).toEqual({ ok: true, view: [] });
    // X에게는 있다
    const xUpcoming = await upcomingRememberedRoute.GET(
      apiRequest("GET", "/api/remembered-meals"),
    );
    expect((await xUpcoming.json()).view).toHaveLength(1);
  });

  it("DELETE: Y가 X의 끼니를 지워도 ok(없던 끼니와 같음)이고 X의 기억은 남는다", async () => {
    const response = await forgetRememberedRoute.DELETE(
      apiRequest("DELETE", `/api/remembered-meals/${FAR_WED}/dinner`, asY()),
      routeParams({ date: FAR_WED, slot: "dinner" }),
    );
    expect(await response.json()).toEqual({ ok: true });
    const xWeekRemembered = await weekRememberedRoute.GET(
      apiRequest("GET", `/api/weeks/${FAR_WEEK}/remembered-meals`),
      routeParams({ weekStart: FAR_WEEK }),
    );
    expect((await xWeekRemembered.json()).view).toHaveLength(1);
  });

  it("Y가 그 주를 새로 짜도 X의 기억은 Y의 식단에 쓰이지 않고, X의 기억은 그대로 남는다", async () => {
    const response = await regenerateRoute.POST(
      jsonRequest("POST", `/api/weeks/${FAR_WEEK}/plan/regenerate`, {}, asY()),
      routeParams({ weekStart: FAR_WEEK }),
    );
    expect((await response.json()).ok).toBe(true);
    const yMeal = (await readPlan(FAR_WEEK, asY())).plan?.days[2]?.meals[2];
    expect(yMeal?.kind).toBe("recipe");
    const xWeekRemembered = await weekRememberedRoute.GET(
      apiRequest("GET", `/api/weeks/${FAR_WEEK}/remembered-meals`),
      routeParams({ weekStart: FAR_WEEK }),
    );
    expect((await xWeekRemembered.json()).view).toEqual([
      { date: FAR_WED, slot: "dinner", kind: "eat_out", unappliedReason: null },
    ]);
  });
});

describe("B3-09: 주 경계와 일요일 초안도 사용자마다다", () => {
  it("X의 앞뒤 주 식단은 Y의 주 경계(규칙 2)에 들어가지 않는다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    const boundary = await test.db.transaction((tx) =>
      loadWeekBoundary(tx, y.userId, NEXT_WEEK),
    );
    expect(boundary).toEqual({
      previousSundayMenuNames: [],
      nextMondayMenuNames: [],
    });
    const xBoundary = await test.db.transaction((tx) =>
      loadWeekBoundary(tx, test.userId, NEXT_WEEK),
    );
    expect(xBoundary.previousSundayMenuNames).toEqual([
      "닭가슴살 스테이크 + 밥",
    ]);
  });

  it("X에게 다음 주 식단이 있어도 Y의 일요일 초안은 Y의 레시피로 만들어지고, X의 식단은 그대로다", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    const xBefore = await getWeekPlanView(test.userId, NEXT_WEEK, test.db, {
      today: "2026-12-06",
    });
    const result = await createSundayDraft(y.userId, {}, test.db, {
      today: "2026-12-06",
      seed: 1,
    });
    expect(result).toMatchObject({
      ok: true,
      created: true,
      weekStart: NEXT_WEEK,
    });
    const yIds = new Set(yRecipeOf.values());
    const yView = await getWeekPlanView(y.userId, NEXT_WEEK, test.db, {
      today: "2026-12-06",
    });
    expect(recipeIdsOf(yView).every((id) => yIds.has(id))).toBe(true);
    expect(
      await getWeekPlanView(test.userId, NEXT_WEEK, test.db, {
        today: "2026-12-06",
      }),
    ).toEqual(xBefore);
  });

  it("B3-17 1~3번: 일요일 예약 작업의 사용자는 승인된 사용자 전원(만든 순서)이고, AI 판정은 AI 켜짐·동의(지금은 관리자)일 때만이다", async () => {
    // X(관리자 아님, AI 꺼짐), Y(AI 꺼짐): 둘 다 초안은 만들고 판정은 없다
    expect(await findSundayDraftUsers(test.db)).toEqual([
      { userId: test.userId, aiJudgeAllowed: false },
      { userId: y.userId, aiJudgeAllowed: false },
    ]);
    // Y가 AI 켜짐이어도 동의 전(관리자가 아님)이면 판정하지 않는다
    await test.db.execute(
      `update "user" set ai_enabled = true where id = '${y.userId}'`,
    );
    // X가 관리자·AI 켜짐이면(심바 계정) 판정한다
    await test.db.execute(
      `update "user" set role = 'admin', ai_enabled = true where id = '${test.userId}'`,
    );
    // 신청자는 빠진다
    await test.db.execute(
      `insert into "user" (id, name, email, status, applied_at, age14_confirmed_at, terms_agreed_version, terms_agreed_at)
       values ('pending-${yCount}', 'p', 'pending-${yCount}@example.com', 'pending', now(), now(), 'v', now())`,
    );
    expect(await findSundayDraftUsers(test.db)).toEqual([
      { userId: test.userId, aiJudgeAllowed: true },
      { userId: y.userId, aiJudgeAllowed: false },
    ]);
  });
});
