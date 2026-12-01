import { describe, expect, it, vi } from "vitest";
import {
  getRecipeListView,
  setRecipeActive,
} from "../../../../../../data/recipes.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../../../data/testing/route-test-database.ts";
import type {
  ShoppingListSuccess,
  WeekPlanSuccess,
} from "../../../../../../domain/api-responses.ts";
import type { MealView } from "../../../../../../domain/week-plan-view.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
  withTestSession,
} from "../../../../_shared/testing/route-request.ts";

// B2-05 앱용 API: 외식/스킵 표시와 해제. 실제 route.ts의 PUT·DELETE를 부르고, 식단은 B2-02의 실제 route.ts(GET)로,
// 확정은 B2-03, 장보기는 B2-06의 실제 route.ts로 한다. 앱의 DB만 메모리 DB로 바꿔 끼운다 (docs/api-v2.md 7.1). 오늘은 2026-12-02(수)다.

vi.mock(
  "../../../../../../db/client.ts",
  async () =>
    (await import("../../../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { PUT, DELETE } = await import("./route.ts");
const { GET } = await import("../../../../weeks/[weekStart]/plan/route.ts");
const { POST: CONFIRM } = await import(
  "../../../../weeks/[weekStart]/plan/confirm/route.ts"
);
const { GET: GET_SHOPPING } = await import(
  "../../../../weeks/[weekStart]/shopping-list/route.ts"
);

const TODAY = "2026-12-02";
const LAST_WEEK = "2026-11-23";
const THIS_WEEK = "2026-11-30";
const WED = "2026-12-02";
const SUN = "2026-12-06";

const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";
const SALMON = "연어 구이 + 밥";
const MOKSAL = "돼지 목살 구이 + 밥";

/** 연어는 수요일 저녁 "연어 구이 + 밥"에만 쓰인다. 수요일 점심은 제육볶음(돼지)이다. */
const DAYS: WeekDays = {
  mon: ["소고기 안심 + 밥", BANANA_2, MOKSAL],
  tue: ["두부 김치찌개 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_2, SALMON],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["오징어볶음 + 밥", APPLE_2, "소고기 등심 + 밥"],
  sat: [MOKSAL, BANANA_2, "닭가슴살 스테이크 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "대구 구이 + 밥"],
};

const test = setUpRouteTestDatabase({ today: TODAY });

function markOut(date: string, slot: string, body: unknown) {
  return PUT(
    jsonRequest("PUT", `/api/meals/${date}/${slot}/out`, body),
    routeParams({ date, slot }),
  );
}

function release(date: string, slot: string) {
  return DELETE(
    apiRequest("DELETE", `/api/meals/${date}/${slot}/out`),
    routeParams({ date, slot }),
  );
}

async function readWeek(weekStart = THIS_WEEK): Promise<WeekPlanSuccess> {
  const response = await GET(
    apiRequest("GET", `/api/weeks/${weekStart}/plan`),
    routeParams({ weekStart }),
  );
  return response.json();
}

function mealOf(body: WeekPlanSuccess, date: string, slot: string): MealView {
  const meal = body.view.plan?.days
    .flatMap((day) => day.meals)
    .find((other) => other.date === date && other.slot === slot);
  if (meal === undefined) throw new Error(`없는 칸: ${date} ${slot}`);
  return meal;
}

async function shoppingNames(weekStart = THIS_WEEK): Promise<string[]> {
  const response = await GET_SHOPPING(
    apiRequest("GET", `/api/weeks/${weekStart}/shopping-list`),
    routeParams({ weekStart }),
  );
  const { list } = ((await response.json()) as ShoppingListSuccess).view;
  if (list === null) throw new Error("확정된 식단이 있어야 한다");
  return list.categories.flatMap((category) =>
    category.items.map((item) => item.name),
  );
}

/** 저녁 풀에 "돼지 목살 구이 + 밥"만 남긴다. 수요일 점심 제육볶음과 주 단백질(돼지)이 겹쳐 수요일 저녁에 넣을 메뉴가 없다. */
async function leaveOnlyMoksalDinner() {
  const { groups } = await getRecipeListView(test.userId, test.db);
  for (const recipe of groups.find((group) => group.slot === "dinner")
    ?.recipes ?? []) {
    if (recipe.name !== MOKSAL) {
      await setRecipeActive(
        test.userId,
        { recipeId: recipe.id, isActive: false },
        test.db,
      );
    }
  }
}

describe("B2-05 1번: 외식으로 표시하면 그 칸에만 쓰이던 재료가 장보기에서 빠진다 (SPEC 규칙 7)", () => {
  it("수요일 저녁 연어 구이를 외식으로 표시하고 확정한 뒤 장보기를 읽으면 연어가 없다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const response = await markOut(WED, "dinner", { kind: "eat_out" });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: true });
    expect(mealOf(await readWeek(), WED, "dinner")).toMatchObject({
      kind: "eat_out",
      recipe: null,
    });

    const confirmed = await CONFIRM(
      jsonRequest("POST", `/api/weeks/${THIS_WEEK}/plan/confirm`, {}),
      routeParams({ weekStart: THIS_WEEK }),
    );
    expect(await confirmed.json()).toEqual({ ok: true });
    const names = await shoppingNames();
    expect(names).not.toContain("연어");
    expect(names).toContain("목살");
  });

  it("외식으로 표시하기 전에는 같은 확정 식단의 장보기에 연어가 있다 (위 검사의 대조군)", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: DAYS,
    });

    expect(await shoppingNames()).toContain("연어");
  });

  it("스킵으로도 표시할 수 있다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    expect(
      await (await markOut(WED, "dinner", { kind: "skip" })).json(),
    ).toEqual({ ok: true });
    expect(mealOf(await readWeek(), WED, "dinner").kind).toBe("skip");
  });
});

describe("B2-05 2번: 외식 칸을 해제한다 (v1 Q8)", () => {
  it("규칙을 지키는 메뉴가 들어가 저장되고, 결과에 들어간 레시피와 그 날 판정이 온다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    await markOut(WED, "dinner", { kind: "eat_out" });

    const response = await release(WED, "dinner");

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({
      ok: true,
      recipe: { id: expect.any(Number), name: expect.any(String) },
      verdict: { status: expect.stringMatching(/^(met|missed)$/) },
    });
    const meal = mealOf(await readWeek(), WED, "dinner");
    expect(meal.kind).toBe("recipe");
    expect(meal.recipe).toEqual(body.recipe);
    // 규칙 3: 같은 날 점심(제육볶음, 돼지)과 주 단백질이 겹치지 않는다
    expect(body.recipe.name).not.toBe(MOKSAL);
  });

  it("넣을 메뉴가 없으면 거절 사유 no_recipe_fits가 오고 칸은 외식으로 남는다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    await markOut(WED, "dinner", { kind: "eat_out" });
    await leaveOnlyMoksalDinner();
    const before = await readWeek();

    const response = await release(WED, "dinner");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "no_recipe_fits",
    });
    expect(mealOf(await readWeek(), WED, "dinner").kind).toBe("eat_out");
    expect(await readWeek()).toEqual(before);
  });

  it("외식·스킵이 아닌 칸을 해제하면 not_marked_out이다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    expect(await (await release(WED, "dinner")).json()).toEqual({
      ok: false,
      reason: "not_marked_out",
    });
  });
});

describe("B2-05 3번: 치팅 칸", () => {
  it.each([["eat_out"], ["skip"]])(
    "%s 표시를 부르면 거절 사유 cheat_cell이 오고 식단은 그대로다",
    async (kind) => {
      await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
      const before = await readWeek();

      const response = await markOut(SUN, "lunch", { kind });

      expect(await response.json()).toEqual({
        ok: false,
        reason: "cheat_cell",
      });
      expect(await readWeek()).toEqual(before);
    },
  );

  it("해제를 불러도 cheat_cell이다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    expect(await (await release(SUN, "lunch")).json()).toEqual({
      ok: false,
      reason: "cheat_cell",
    });
  });
});

describe("그 밖의 거절", () => {
  it("과거 주의 칸은 표시도 해제도 past_week다 (v1 N1)", async () => {
    await test.insertWeekPlan({ weekStart: LAST_WEEK, days: DAYS });

    expect(
      await (await markOut("2026-11-25", "dinner", { kind: "eat_out" })).json(),
    ).toEqual({ ok: false, reason: "past_week" });
    expect(await (await release("2026-11-25", "dinner")).json()).toEqual({
      ok: false,
      reason: "past_week",
    });
  });

  it("오늘은 앱용 API의 오늘이다: X-E2E-Today가 2026-12-08이면 이번 주 칸도 past_week다 (B2-01 4번)", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    const late = { "X-E2E-Today": "2026-12-08" };

    const marked = await PUT(
      jsonRequest(
        "PUT",
        `/api/meals/${WED}/dinner/out`,
        { kind: "eat_out" },
        late,
      ),
      routeParams({ date: WED, slot: "dinner" }),
    );
    const released = await DELETE(
      apiRequest("DELETE", `/api/meals/${WED}/dinner/out`, late),
      routeParams({ date: WED, slot: "dinner" }),
    );

    expect(await marked.json()).toEqual({ ok: false, reason: "past_week" });
    expect(await released.json()).toEqual({ ok: false, reason: "past_week" });
  });

  it("본문의 kind가 eat_out·skip이 아니면 data/의 invalid_input이 200으로 온다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const response = await markOut(WED, "dinner", { kind: "cheat" });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
    });
  });

  it.each([
    ["abc", "dinner"],
    [WED, "brunch"],
  ])(
    "주소의 칸 %s %s는 표시도 해제도 400 invalid_input이다",
    async (date, slot) => {
      const marked = await markOut(date, slot, { kind: "eat_out" });
      const released = await release(date, slot);

      for (const response of [marked, released]) {
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({
          ok: false,
          reason: "invalid_input",
        });
      }
    },
  );

  it("표시의 Content-Type이 JSON이 아니면 415다", async () => {
    const response = await PUT(
      new Request(`http://localhost/api/meals/${WED}/dinner/out`, {
        method: "PUT",
        body: JSON.stringify({ kind: "eat_out" }),
        headers: withTestSession({ "Content-Type": "text/plain" }),
      }),
      routeParams({ date: WED, slot: "dinner" }),
    );

    expect(response.status).toBe(415);
  });
});

describe("B2-05 4번 (구현 뒤 추가된 조건): 표시를 바꾸기, 확정된 주", () => {
  it("이미 외식인 칸에 스킵 표시를 부르면 스킵으로 바뀐다. 다시 외식으로도 바뀐다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    await markOut(WED, "dinner", { kind: "eat_out" });

    expect(
      await (await markOut(WED, "dinner", { kind: "skip" })).json(),
    ).toEqual({ ok: true });
    expect(mealOf(await readWeek(), WED, "dinner").kind).toBe("skip");
    expect(
      await (await markOut(WED, "dinner", { kind: "eat_out" })).json(),
    ).toEqual({ ok: true });
    expect(mealOf(await readWeek(), WED, "dinner").kind).toBe("eat_out");
  });

  it("같은 표시를 두 번 불러도 ok이고 한 번 부른 것과 같다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    await markOut(WED, "dinner", { kind: "skip" });
    const once = await readWeek();
    expect(
      await (await markOut(WED, "dinner", { kind: "skip" })).json(),
    ).toEqual({ ok: true });
    expect(await readWeek()).toEqual(once);
  });

  it("확정된 주의 칸도 표시하면 장보기에 바로 반영되고(연어가 빠짐), 해제하면 레시피 칸으로 돌아온다. 주는 확정 그대로다", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    expect(await shoppingNames()).toContain("연어");

    expect(
      await (await markOut(WED, "dinner", { kind: "eat_out" })).json(),
    ).toEqual({ ok: true });
    expect(await shoppingNames()).not.toContain("연어");

    const released = await (await release(WED, "dinner")).json();
    expect(released.ok).toBe(true);
    const after = await readWeek();
    expect(after.view.plan?.status).toBe("confirmed");
    const meal = mealOf(after, WED, "dinner");
    expect(meal.kind).toBe("recipe");
    expect(meal.recipe?.name).toBe(released.recipe.name);
  });
});
