import { describe, expect, it, vi } from "vitest";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../data/testing/route-test-database.ts";
import type {
  ShoppingListSuccess,
  StapleSettingsSuccess,
} from "../../../../domain/api-responses.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
  withTestSession,
} from "../../_shared/testing/route-request.ts";

// B2-08 앱용 API: 상시 재고 추가·해제(PUT /api/staples/{ingredientId}). 재료 id와 결과는 GET /api/staples로 읽는다.
// 실제 route.ts를 부르고, 장보기는 B2-06의 실제 route.ts로 읽는다 (docs/api-v2.md 7.1). 오늘은 2026-12-02(수)다.

vi.mock(
  "../../../../db/client.ts",
  async () =>
    (await import("../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { PUT } = await import("./route.ts");
const { GET } = await import("../route.ts");
const { GET: GET_SHOPPING } = await import(
  "../../weeks/[weekStart]/shopping-list/route.ts"
);

const TODAY = "2026-12-02";
const THIS_WEEK = "2026-11-30";

/** 양파는 저녁 "소고기 등심 + 밥"에 들어간다. */
const SIRLOIN_DAY = [
  "소고기 안심 + 밥",
  "셰이크 2스쿱 + 바나나",
  "소고기 등심 + 밥",
] as const;
const DAYS: WeekDays = {
  mon: SIRLOIN_DAY,
  tue: SIRLOIN_DAY,
  wed: SIRLOIN_DAY,
  thu: SIRLOIN_DAY,
  fri: SIRLOIN_DAY,
  sat: SIRLOIN_DAY,
  sun: ["cheat", "셰이크 2스쿱 + 바나나", "소고기 등심 + 밥"],
};

const FIXED_STAPLES = ["김치", "다진마늘", "고추장", "올리브유", "소금·후추"];

const test = setUpRouteTestDatabase({ today: TODAY });

async function readStaples(): Promise<StapleSettingsSuccess> {
  const response = await GET(apiRequest("GET", "/api/staples"));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  return response.json();
}

/** 상시 재고 품목이나 추가 선택 칸에서 그 재료의 id를 찾는다 (앱도 이 목록의 id를 돌려보낸다). */
async function ingredientId(name: string): Promise<number> {
  const { view } = await readStaples();
  const found = [...view.staples, ...view.options].find(
    (item) => item.name === name,
  );
  if (found === undefined) throw new Error(`재료가 없다: ${name}`);
  return found.id;
}

function setStaple(ingredientId: string | number, body: unknown) {
  return PUT(
    jsonRequest("PUT", `/api/staples/${ingredientId}`, body),
    routeParams({ ingredientId: String(ingredientId) }),
  );
}

async function shoppingItem(name: string) {
  const body: ShoppingListSuccess = await (
    await GET_SHOPPING(
      apiRequest("GET", `/api/weeks/${THIS_WEEK}/shopping-list`),
      routeParams({ weekStart: THIS_WEEK }),
    )
  ).json();
  return body.view.list?.categories
    .flatMap((group) => group.items)
    .find((item) => item.name === name);
}

describe("B2-08 4번: 상시 재고 추가와 해제 (v1 N5)", () => {
  it('양파를 상시 재고에 추가하면, 양파가 든 확정 식단의 장보기에서 양파가 "재고 확인"으로 온다', async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    expect(await shoppingItem("양파")).toMatchObject({ kind: "quantity" });

    const response = await setStaple(await ingredientId("양파"), {
      isStaple: true,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, isStaple: true });
    expect(await shoppingItem("양파")).toMatchObject({ kind: "stock_check" });
    expect(
      (await readStaples()).view.staples.find((item) => item.name === "양파"),
    ).toMatchObject({ removable: true });
  });

  it("추가한 양파는 해제할 수 있고, 해제하면 장보기에서 다시 수량으로 온다", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const onion = await ingredientId("양파");
    await setStaple(onion, { isStaple: true });

    expect(await (await setStaple(onion, { isStaple: false })).json()).toEqual({
      ok: true,
      isStaple: false,
    });
    expect(await shoppingItem("양파")).toMatchObject({ kind: "quantity" });
  });

  it.each(FIXED_STAPLES)(
    "%s의 해제를 부르면 not_removable로 거절되고 상시 재고 그대로다",
    async (name) => {
      const response = await setStaple(await ingredientId(name), {
        isStaple: false,
      });

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        ok: false,
        reason: "not_removable",
      });
      expect(
        (await readStaples()).view.staples.map((item) => item.name),
      ).toContain(name);
    },
  );
});

describe("그 밖의 거절", () => {
  it("없는 재료 id는 unknown_ingredient다", async () => {
    expect(await (await setStaple(99999, { isStaple: true })).json()).toEqual({
      ok: false,
      reason: "unknown_ingredient",
    });
  });

  it("isStaple이 참/거짓이 아니면 data/의 invalid_input이 200으로 온다", async () => {
    const response = await setStaple(await ingredientId("양파"), {
      isStaple: "yes",
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
    });
  });

  it.each([["abc"], ["0"], ["1.5"]])(
    "주소의 재료 id %s는 400 invalid_input이다",
    async (ingredientId) => {
      const response = await setStaple(ingredientId, { isStaple: true });

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        ok: false,
        reason: "invalid_input",
      });
    },
  );

  it("Content-Type이 JSON이 아니면 415다", async () => {
    const response = await PUT(
      new Request("http://localhost/api/staples/1", {
        method: "PUT",
        body: JSON.stringify({ isStaple: true }),
        headers: withTestSession({ "Content-Type": "text/plain" }),
      }),
      routeParams({ ingredientId: "1" }),
    );

    expect(response.status).toBe(415);
  });
});
