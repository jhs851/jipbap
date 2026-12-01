import { describe, expect, it, vi } from "vitest";
import { getRecipeFormIngredients } from "../../../../../../data/recipes.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../../../data/testing/route-test-database.ts";
import type { ShoppingListSuccess } from "../../../../../../domain/api-responses.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
  withTestSession,
} from "../../../../_shared/testing/route-request.ts";

// B2-06 앱용 API: "집에 있음" 체크. 실제 route.ts의 PUT을 부르고, 결과는 B2-06의 장보기 읽기 route.ts(GET)로 읽는다.
// 앱의 DB만 메모리 DB로 바꿔 끼운다 (docs/api-v2.md 7.1). 오늘은 2026-12-02(수)다.

vi.mock(
  "../../../../../../db/client.ts",
  async () =>
    (await import("../../../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { PUT } = await import("./route.ts");
const { GET } = await import("../../shopping-list/route.ts");

const TODAY = "2026-12-02";
const LAST_WEEK = "2026-11-23";
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";

const SNACK = "셰이크 2스쿱 + 바나나";
const DAY = ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"] as const;

/** 목살이 쓰이는 확정 식단 (v1 B-15 1번). */
const DAYS: WeekDays = {
  mon: ["제육볶음 + 밥", SNACK, "연어 구이 + 밥"],
  tue: ["돼지 목살 구이 + 밥", SNACK, "연어 구이 + 밥"],
  wed: ["두부 김치찌개 + 밥", SNACK, "연어 구이 + 밥"],
  thu: DAY,
  fri: DAY,
  sat: DAY,
  sun: ["cheat", SNACK, "연어 구이 + 밥"],
};

const test = setUpRouteTestDatabase({ today: TODAY });

async function read(weekStart: string): Promise<ShoppingListSuccess> {
  const response = await GET(
    apiRequest("GET", `/api/weeks/${weekStart}/shopping-list`),
    routeParams({ weekStart }),
  );
  return response.json();
}

function haveAtHomeOf(body: ShoppingListSuccess, name: string): boolean {
  const item = body.view.list?.categories
    .flatMap((group) => group.items)
    .find((other) => other.name === name);
  if (item === undefined) throw new Error(`품목이 없다: ${name}`);
  return item.haveAtHome;
}

/** 목록에서 그 품목의 재료 id를 찾는다 (앱도 목록이 준 ingredientId를 그대로 돌려보낸다). */
async function ingredientIdOf(weekStart: string, name: string) {
  const item = (await read(weekStart)).view.list?.categories
    .flatMap((group) => group.items)
    .find((other) => other.name === name);
  if (item === undefined) throw new Error(`품목이 없다: ${name}`);
  return item.ingredientId;
}

function check(
  weekStart: string,
  ingredientId: string | number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  return PUT(
    jsonRequest(
      "PUT",
      `/api/weeks/${weekStart}/shopping-checks/${ingredientId}`,
      body,
      headers,
    ),
    routeParams({ weekStart, ingredientId: String(ingredientId) }),
  );
}

describe('B2-06 3번: 목살 "집에 있음" 체크와 해제', () => {
  it("체크를 부르면 다시 읽을 때 목살이 집에 있음으로 온다. 해제하면 돌아온다", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const pork = await ingredientIdOf(THIS_WEEK, "목살");

    const checked = await check(THIS_WEEK, pork, { haveAtHome: true });

    expect(checked.status).toBe(200);
    expect(checked.headers.get("cache-control")).toBe("no-store");
    expect(await checked.json()).toEqual({ ok: true });
    expect(haveAtHomeOf(await read(THIS_WEEK), "목살")).toBe(true);

    expect(
      await (await check(THIS_WEEK, pork, { haveAtHome: false })).json(),
    ).toEqual({
      ok: true,
    });
    expect(haveAtHomeOf(await read(THIS_WEEK), "목살")).toBe(false);
  });

  it("같은 값을 두 번 보내도 ok이고 결과가 같다 (PUT)", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const pork = await ingredientIdOf(THIS_WEEK, "목살");

    await check(THIS_WEEK, pork, { haveAtHome: true });
    expect(
      await (await check(THIS_WEEK, pork, { haveAtHome: true })).json(),
    ).toEqual({
      ok: true,
    });
    expect(haveAtHomeOf(await read(THIS_WEEK), "목살")).toBe(true);
  });
});

describe("B2-06 4번: 과거 주의 체크 (v1 L4)", () => {
  it("보기 전용 거절 사유 past_week가 오고 체크는 그대로다", async () => {
    await test.insertWeekPlan({
      weekStart: LAST_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const pork = await ingredientIdOf(LAST_WEEK, "목살");

    const response = await check(LAST_WEEK, pork, { haveAtHome: true });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: false, reason: "past_week" });
    expect(haveAtHomeOf(await read(LAST_WEEK), "목살")).toBe(false);
  });

  it("오늘은 앱용 API의 오늘이다: X-E2E-Today가 2026-12-08이면 2026-11-30 주도 past_week다 (B2-01 4번)", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const pork = await ingredientIdOf(THIS_WEEK, "목살");

    const response = await check(
      THIS_WEEK,
      pork,
      { haveAtHome: true },
      { "X-E2E-Today": "2026-12-08" },
    );

    expect(await response.json()).toEqual({ ok: false, reason: "past_week" });
  });
});

describe("그 밖의 거절", () => {
  it("확정된 식단이 없는 주는 no_confirmed_plan이다", async () => {
    // 초안뿐인 주
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    const pork = (await getRecipeFormIngredients(test.userId, test.db)).find(
      (ingredient) => ingredient.name === "목살",
    );

    expect(
      await (
        await check(NEXT_WEEK, pork?.id ?? 0, { haveAtHome: true })
      ).json(),
    ).toEqual({
      ok: false,
      reason: "no_confirmed_plan",
    });
  });

  it("없는 재료 id는 unknown_ingredient다", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: DAYS,
    });

    expect(
      await (await check(THIS_WEEK, 99999, { haveAtHome: true })).json(),
    ).toEqual({
      ok: false,
      reason: "unknown_ingredient",
    });
  });

  it("본문의 haveAtHome이 참/거짓이 아니면 data/의 invalid_input이 200으로 온다", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: DAYS,
    });

    const response = await check(THIS_WEEK, 1, { haveAtHome: "yes" });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
    });
  });

  it.each([
    ["abc", "1"],
    ["2026-12-01", "1"],
    [THIS_WEEK, "abc"],
    [THIS_WEEK, "0"],
    [THIS_WEEK, "1.5"],
  ])(
    "주소의 주 %s, 재료 id %s는 400 invalid_input이다",
    async (weekStart, ingredientId) => {
      const response = await check(weekStart, ingredientId, {
        haveAtHome: true,
      });

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        ok: false,
        reason: "invalid_input",
      });
    },
  );

  it("Content-Type이 JSON이 아니면 415다", async () => {
    const response = await PUT(
      new Request(`http://localhost/api/weeks/${THIS_WEEK}/shopping-checks/1`, {
        method: "PUT",
        body: JSON.stringify({ haveAtHome: true }),
        headers: withTestSession({ "Content-Type": "text/plain" }),
      }),
      routeParams({ weekStart: THIS_WEEK, ingredientId: "1" }),
    );

    expect(response.status).toBe(415);
  });
});

describe("B2-06 6번 (구현 뒤 추가된 조건, 심바 결정 A: v1 B-17 5번 그대로)", () => {
  it("그 주 장보기 목록에 없는 재료도 체크하면 저장되고 ok다. 목록에는 보이지 않다가, 그 재료가 식단에 들어오면 체크된 채로 보인다", async () => {
    // 목살이 드는 점심 세 끼를 외식으로 둔 확정 주: 목살은 목록에 없다
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: {
        ...DAYS,
        mon: ["eat_out", SNACK, "연어 구이 + 밥"],
        tue: ["eat_out", SNACK, "연어 구이 + 밥"],
        wed: ["eat_out", SNACK, "연어 구이 + 밥"],
      },
    });
    const names = (await read(THIS_WEEK)).view.list?.categories
      .flatMap((group) => group.items)
      .map((item) => item.name);
    expect(names).not.toContain("목살");
    const pork = (await getRecipeFormIngredients(test.userId, test.db)).find(
      (ingredient) => ingredient.name === "목살",
    );
    if (pork === undefined) throw new Error("목살이 없다");

    const response = await check(THIS_WEEK, pork.id, { haveAtHome: true });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    // 같은 체크를 두 번 보내도 같다
    expect(
      await (await check(THIS_WEEK, pork.id, { haveAtHome: true })).json(),
    ).toEqual({ ok: true });

    // 화요일 점심 외식을 풀어 목살이 든 메뉴가 들어오면 목살이 체크된 채로 보인다
    const { DELETE: RELEASE } = await import(
      "../../../../meals/[date]/[slot]/out/route.ts"
    );
    const { setRecipeActive, getRecipeListView } = await import(
      "../../../../../../data/recipes.ts"
    );
    // 해제할 때 들어갈 점심을 "돼지 목살 구이 + 밥"만 남겨 목살이 들어오게 한다
    const { groups } = await getRecipeListView(test.userId, test.db);
    for (const recipe of groups.find((group) => group.slot === "lunch")
      ?.recipes ?? []) {
      if (recipe.name !== "돼지 목살 구이 + 밥") {
        await setRecipeActive(
          test.userId,
          { recipeId: recipe.id, isActive: false },
          test.db,
        );
      }
    }
    const released = await RELEASE(
      apiRequest("DELETE", "/api/meals/2026-12-01/lunch/out"),
      routeParams({ date: "2026-12-01", slot: "lunch" }),
    );
    expect((await released.json()).ok).toBe(true);
    expect(haveAtHomeOf(await read(THIS_WEEK), "목살")).toBe(true);
  });
});
