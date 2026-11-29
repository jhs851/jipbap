import { describe, expect, it, vi } from "vitest";
import { getShoppingListView } from "../../../../../data/shopping-list.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../../data/testing/route-test-database.ts";
import type { ShoppingListSuccess } from "../../../../../domain/api-responses.ts";
import type { ShoppingItemView } from "../../../../../domain/shopping-list-view.ts";
import {
  apiRequest,
  routeParams,
} from "../../../_shared/testing/route-request.ts";

// B2-06 앱용 API: 장보기 읽기. 실제 route.ts의 GET을 부른다. 앱의 DB만 메모리 DB로 바꿔 끼운다 (docs/api-v2.md 7.1).
// 식단과 기대값은 v1 B-15 1번·B-16(data/shopping-list.b16.test.ts)에서 옮겨 적었다. 오늘은 2026-12-02(수)다.

vi.mock(
  "../../../../../db/client.ts",
  async () =>
    (await import("../../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { GET } = await import("./route.ts");

const TODAY = "2026-12-02";
const LAST_WEEK = "2026-11-23";
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";

const SNACK = "셰이크 2스쿱 + 바나나";
const DAY = ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"] as const;

/** v1 B-15 1번: 월 점심 제육볶음, 화 점심 돼지 목살 구이, 수 점심 두부 김치찌개. 목살 180 + 200 + 130 = 510 g. */
const B15_DAYS: WeekDays = {
  mon: ["제육볶음 + 밥", SNACK, "연어 구이 + 밥"],
  tue: ["돼지 목살 구이 + 밥", SNACK, "연어 구이 + 밥"],
  wed: ["두부 김치찌개 + 밥", SNACK, "연어 구이 + 밥"],
  thu: DAY,
  fri: DAY,
  sat: DAY,
  sun: ["cheat", SNACK, "연어 구이 + 밥"],
};

const EGG_SNACK = "셰이크 1스쿱 + 삶은 계란";

/**
 * 두부 1.5모: 반 모가 드는 연어 구이 저녁 3끼뿐이다 (나머지 저녁 소고기 등심, 점심 안심·오징어볶음은 두부가 없다).
 * 계란 18개: 점심 6끼(안심·오징어볶음 각 1개) + 저녁 7끼(연어·등심 각 1개) + 1스쿱 삶은 계란 간식 5끼.
 */
const TOFU_EGG_DAYS: WeekDays = {
  mon: ["소고기 안심 + 밥", EGG_SNACK, "연어 구이 + 밥"],
  tue: ["오징어볶음 + 밥", EGG_SNACK, "연어 구이 + 밥"],
  wed: ["소고기 안심 + 밥", EGG_SNACK, "연어 구이 + 밥"],
  thu: ["오징어볶음 + 밥", EGG_SNACK, "소고기 등심 + 밥"],
  fri: ["소고기 안심 + 밥", EGG_SNACK, "소고기 등심 + 밥"],
  sat: ["오징어볶음 + 밥", SNACK, "소고기 등심 + 밥"],
  sun: ["cheat", SNACK, "소고기 등심 + 밥"],
};

const test = setUpRouteTestDatabase({ today: TODAY });

async function read(
  weekStart: string,
  headers: Record<string, string> = {},
): Promise<ShoppingListSuccess> {
  const response = await GET(
    apiRequest("GET", `/api/weeks/${weekStart}/shopping-list`, headers),
    routeParams({ weekStart }),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  return response.json();
}

function itemsOf(body: ShoppingListSuccess): ShoppingItemView[] {
  if (body.view.list === null) throw new Error("목록이 나와야 한다");
  return body.view.list.categories.flatMap((group) => group.items);
}

function itemOf(body: ShoppingListSuccess, name: string): ShoppingItemView {
  const item = itemsOf(body).find((other) => other.name === name);
  if (item === undefined) throw new Error(`품목이 없다: ${name}`);
  return item;
}

describe("B2-06 1번: v1 B-15 1번의 확정 식단", () => {
  it("목살 510 g, 카테고리 3개 묶음, 상시 재고 6개의 재고 확인, 목살 검색어, 합산 내역이 온다", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: B15_DAYS,
    });

    const body = await read(THIS_WEEK);

    expect(body.ok).toBe(true);
    expect(body.view.list?.categories.map((group) => group.category)).toEqual([
      "protein",
      "carb",
      "veg_seasoning",
    ]);
    const pork = itemOf(body, "목살");
    expect(pork).toMatchObject({
      kind: "quantity",
      unit: "g",
      neededAmount: 510,
      purchase: { amount: 510, packs: null },
      haveAtHome: false,
    });
    expect(new URL(pork.coupangUrl).searchParams.get("q")).toBe(
      "돼지 목살 구이용",
    );
    expect(
      pork.usages.map((usage) => [
        usage.date,
        usage.slot,
        usage.recipeName,
        usage.amount,
      ]),
    ).toEqual([
      ["2026-11-30", "lunch", "제육볶음 + 밥", 180],
      ["2026-12-01", "lunch", "돼지 목살 구이 + 밥", 200],
      ["2026-12-02", "lunch", "두부 김치찌개 + 밥", 130],
    ]);
    const stockChecks = itemsOf(body).filter(
      (item) => item.kind === "stock_check",
    );
    expect(stockChecks.map((item) => item.name).sort()).toEqual(
      [
        "김치",
        "다진마늘",
        "단백질 파우더",
        "고추장",
        "올리브유",
        "소금·후추",
      ].sort(),
    );
    // 모든 품목에 쿠팡 검색 주소가 있다
    expect(itemsOf(body).every((item) => item.coupangUrl.length > 0)).toBe(
      true,
    );
  });

  it("view 전체가 웹 장보기 화면이 같은 주에 받는 값(getShoppingListView)과 같다", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: B15_DAYS,
    });

    const body = await read(THIS_WEEK);
    const web = await getShoppingListView(THIS_WEEK, test.db, {
      today: TODAY,
    });

    expect(body).toEqual({ ok: true, view: JSON.parse(JSON.stringify(web)) });
  });
});

describe("B2-06 2번: 두부 1.5모·계란 18개 (SPEC 5장 4)", () => {
  it("두부는 2모, 계란은 10구 2판을 산다", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: TOFU_EGG_DAYS,
    });

    const body = await read(THIS_WEEK);

    expect(itemOf(body, "두부")).toMatchObject({
      kind: "quantity",
      neededAmount: 1.5,
      purchase: { amount: 2, packs: null },
    });
    expect(itemOf(body, "계란")).toMatchObject({
      kind: "quantity",
      neededAmount: 18,
      purchase: { amount: 20, packs: [{ size: 10, count: 2 }] },
    });
  });
});

describe('B2-06 5번: 확정된 식단이 없는 주는 오류가 아니라 "확정된 식단 없음"(list: null)이다', () => {
  it("식단이 없는 주", async () => {
    expect((await read(NEXT_WEEK)).view).toEqual({
      weekStart: NEXT_WEEK,
      today: TODAY,
      period: "future",
      weeksFromToday: 1,
      list: null,
    });
  });

  it("초안뿐인 주", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: B15_DAYS });

    expect((await read(NEXT_WEEK)).view.list).toBeNull();
  });
});

describe("과거 주와 오늘", () => {
  it("과거 주도 읽힌다(보기 전용). period가 past다", async () => {
    await test.insertWeekPlan({
      weekStart: LAST_WEEK,
      status: "confirmed",
      days: B15_DAYS,
    });

    const body = await read(LAST_WEEK);

    expect(body.view.period).toBe("past");
    expect(itemOf(body, "목살")).toMatchObject({ neededAmount: 510 });
  });

  it("오늘은 앱용 API의 오늘이다: X-E2E-Today가 2026-12-08이면 2026-11-30 주가 과거 주다 (B2-01 4번)", async () => {
    const body = await read(THIS_WEEK, { "X-E2E-Today": "2026-12-08" });

    expect(body.view).toMatchObject({ today: "2026-12-08", period: "past" });
  });
});

describe("요청 모양이 틀림", () => {
  it.each([["abc"], ["2026-12-02"]])(
    "주 값 %s는 400 invalid_input이다",
    async (weekStart) => {
      const response = await GET(
        apiRequest("GET", `/api/weeks/${weekStart}/shopping-list`),
        routeParams({ weekStart }),
      );

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        ok: false,
        reason: "invalid_input",
      });
    },
  );

  it("DB에 닿지 못하면 500 unexpected다", async () => {
    test.disconnect();
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await GET(
      apiRequest("GET", `/api/weeks/${THIS_WEEK}/shopping-list`),
      routeParams({ weekStart: THIS_WEEK }),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ ok: false, reason: "unexpected" });
  });
});
