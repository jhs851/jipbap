import { describe, expect, it, vi } from "vitest";
import { getRecipeFormIngredients } from "../../../../../data/recipes.ts";
import { saveShoppingCheck } from "../../../../../data/shopping-list.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../../data/testing/route-test-database.ts";
import type {
  RemoveCoupangProductResponse,
  SaveCoupangProductResponse,
  ShoppingListSuccess,
} from "../../../../../domain/api-responses.ts";
import type { ShoppingItemView } from "../../../../../domain/shopping-list-view.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
  withTestSession,
} from "../../../_shared/testing/route-request.ts";

// B2-23 재료별 쿠팡 상품 저장, B2-34 확장이 채울 수량. 실제 route.ts의 PUT·DELETE와 장보기 GET을 부른다 (docs/api-v2.md 5.1·5.5).
// 식단은 v1 B-15 1번(목살 510 g)과 두부·계란 주(두부 1.5모, 계란 18개)다. 오늘은 2026-12-02(수)다.

vi.mock(
  "../../../../../db/client.ts",
  async () =>
    (await import("../../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { PUT, DELETE } = await import("./route.ts");
const { GET: GET_SHOPPING } = await import(
  "../../../weeks/[weekStart]/shopping-list/route.ts"
);

const TODAY = "2026-12-02";
const THIS_WEEK = "2026-11-30";

const SNACK = "셰이크 2스쿱 + 바나나";
const DAY = ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"] as const;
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
const TOFU_EGG_DAYS: WeekDays = {
  mon: ["소고기 안심 + 밥", EGG_SNACK, "연어 구이 + 밥"],
  tue: ["오징어볶음 + 밥", EGG_SNACK, "연어 구이 + 밥"],
  wed: ["소고기 안심 + 밥", EGG_SNACK, "연어 구이 + 밥"],
  thu: ["오징어볶음 + 밥", EGG_SNACK, "소고기 등심 + 밥"],
  fri: ["소고기 안심 + 밥", EGG_SNACK, "소고기 등심 + 밥"],
  sat: ["오징어볶음 + 밥", SNACK, "소고기 등심 + 밥"],
  sun: ["cheat", SNACK, "소고기 등심 + 밥"],
};

const PORK_URL =
  "https://www.coupang.com/vp/products/7335597976?itemId=18803396809&vendorItemId=85944620455";
const OTHER_PORK_URL =
  "https://www.coupang.com/vp/products/1234567?itemId=222&vendorItemId=333";

const test = setUpRouteTestDatabase({ today: TODAY });

async function ingredientId(name: string): Promise<number> {
  const found = (await getRecipeFormIngredients(test.userId, test.db)).find(
    (ingredient) => ingredient.name === name,
  );
  if (found === undefined) throw new Error(`없는 재료: ${name}`);
  return found.id;
}

function path(id: number | string): string {
  return `/api/ingredients/${id}/coupang-product`;
}

async function save(
  id: number | string,
  body: unknown,
): Promise<{ status: number; body: SaveCoupangProductResponse }> {
  const response = await PUT(
    jsonRequest("PUT", path(id), body),
    routeParams({ ingredientId: String(id) }),
  );
  expect(response.headers.get("cache-control")).toBe("no-store");
  return { status: response.status, body: await response.json() };
}

async function remove(
  id: number | string,
): Promise<{ status: number; body: RemoveCoupangProductResponse }> {
  const response = await DELETE(
    apiRequest("DELETE", path(id)),
    routeParams({ ingredientId: String(id) }),
  );
  return { status: response.status, body: await response.json() };
}

async function shoppingItems(): Promise<ShoppingItemView[]> {
  const response = await GET_SHOPPING(
    apiRequest("GET", `/api/weeks/${THIS_WEEK}/shopping-list`),
    routeParams({ weekStart: THIS_WEEK }),
  );
  expect(response.status).toBe(200);
  const body: ShoppingListSuccess = await response.json();
  if (body.view.list === null) throw new Error("목록이 없다");
  return body.view.list.categories.flatMap((group) => [...group.items]);
}

async function item(name: string): Promise<ShoppingItemView> {
  const found = (await shoppingItems()).find((entry) => entry.name === name);
  if (found === undefined) throw new Error(`목록에 없는 품목: ${name}`);
  return found;
}

async function confirmWeek(days: WeekDays): Promise<void> {
  await test.insertWeekPlan({
    weekStart: THIS_WEEK,
    status: "confirmed",
    days,
  });
}

describe("B2-23 1번: 저장한 상품이 장보기 품목에 온다", () => {
  it("목살에 상품과 500 g을 저장하면 목살 품목에 주소·1개의 양·채울 수량이 오고, 검색 주소도 그대로다", async () => {
    await confirmWeek(B15_DAYS);
    const before = await item("목살");
    expect(before.coupangProduct).toBeNull();

    const pork = await ingredientId("목살");
    expect(await save(pork, { url: PORK_URL, unitAmount: 500 })).toEqual({
      status: 200,
      body: {
        ok: true,
        product: { url: PORK_URL, unitAmount: 500, productName: null },
      },
    });

    const after = await item("목살");
    expect(after.coupangProduct).toEqual({
      url: PORK_URL,
      unitAmount: 500,
      productName: null,
      fillQuantity: 1, // B2-34 1번
    });
    expect(after.coupangUrl).toBe(before.coupangUrl);
    expect(decodeURIComponent(after.coupangUrl)).toContain(
      "돼지 목살 구이용 500g",
    );
  });

  it("저장하지 않은 재료는 지금처럼 검색 주소만 온다 (coupangProduct: null)", async () => {
    await confirmWeek(B15_DAYS);
    await save(await ingredientId("목살"), { url: PORK_URL, unitAmount: 500 });
    for (const entry of await shoppingItems()) {
      if (entry.name === "목살") continue;
      expect(entry.coupangProduct, entry.name).toBeNull();
      expect(entry.coupangUrl, entry.name).toMatch(
        /^https:\/\/www\.coupang\.com\/np\/search\?q=/,
      );
    }
  });

  it("식단이 없는 주에도 저장할 수 있다 (상품은 주와 관계없이 재료에 붙는다)", async () => {
    const pork = await ingredientId("목살");
    expect((await save(pork, { url: PORK_URL, unitAmount: 500 })).body.ok).toBe(
      true,
    );
    await confirmWeek(B15_DAYS);
    expect((await item("목살")).coupangProduct?.url).toBe(PORK_URL);
  });
});

describe("B2-23 2번: 쿠팡 상품 주소가 아니면 거절한다", () => {
  it.each([
    [
      "쿠팡 검색 주소",
      "https://www.coupang.com/np/search?q=%EB%AA%A9%EC%82%B4",
    ],
    ["다른 사이트 주소", "https://www.example.com/vp/products/1"],
    ["빈 값", ""],
    ["짧은 주소", "https://link.coupang.com/a/bCdEf"],
    ["문자열이 아님", 7335597976],
    ["빠짐", undefined],
  ])("%s → invalid_product_url, 저장되지 않는다", async (_label, url) => {
    await confirmWeek(B15_DAYS);
    const pork = await ingredientId("목살");
    expect(await save(pork, { url, unitAmount: 500 })).toEqual({
      status: 200,
      body: { ok: false, reason: "invalid_product_url" },
    });
    expect((await item("목살")).coupangProduct).toBeNull();
  });

  it("이미 저장한 상품이 있을 때 틀린 주소로 바꾸려 하면 거절하고 원래 상품이 남는다", async () => {
    await confirmWeek(B15_DAYS);
    const pork = await ingredientId("목살");
    await save(pork, { url: PORK_URL, unitAmount: 500 });
    expect(
      (await save(pork, { url: "https://www.coupang.com/", unitAmount: 300 }))
        .body,
    ).toEqual({ ok: false, reason: "invalid_product_url" });
    expect((await item("목살")).coupangProduct).toEqual({
      url: PORK_URL,
      unitAmount: 500,
      productName: null,
      fillQuantity: 1,
    });
  });
});

describe("B2-23 3번: 1개의 양이 0 이하이거나 숫자가 아니면 거절한다", () => {
  it.each([
    ["0", 0],
    ["음수", -500],
    ["숫자 글자", "500"],
    ["null", null],
    ["빠짐", undefined],
    ["소수 세 자리", 0.125],
    ["상한 초과", 100000],
  ])("%s → invalid_unit_amount", async (_label, unitAmount) => {
    await confirmWeek(B15_DAYS);
    const pork = await ingredientId("목살");
    expect(await save(pork, { url: PORK_URL, unitAmount })).toEqual({
      status: 200,
      body: { ok: false, reason: "invalid_unit_amount" },
    });
    expect((await item("목살")).coupangProduct).toBeNull();
  });

  it("주소와 1개의 양이 둘 다 틀리면 주소 거절이 먼저다", async () => {
    const pork = await ingredientId("목살");
    expect((await save(pork, { url: "", unitAmount: 0 })).body).toEqual({
      ok: false,
      reason: "invalid_product_url",
    });
  });
});

describe("B2-23 4번: 바꾸기와 지우기", () => {
  it("다른 상품으로 바꾸면 다시 읽을 때 바뀐 값이 온다", async () => {
    await confirmWeek(B15_DAYS);
    const pork = await ingredientId("목살");
    await save(pork, { url: PORK_URL, unitAmount: 500 });
    expect(
      (await save(pork, { url: OTHER_PORK_URL, unitAmount: 300 })).body,
    ).toEqual({
      ok: true,
      product: { url: OTHER_PORK_URL, unitAmount: 300, productName: null },
    });
    // 510 g, 300 g 상품: 300 g × 2 = 600 g ≥ 459 g, 300 g × 1 = 300 g < 459 g
    expect((await item("목살")).coupangProduct).toEqual({
      url: OTHER_PORK_URL,
      unitAmount: 300,
      productName: null,
      fillQuantity: 2,
    });
  });

  it("지우면 상품 값 없이 검색 주소만 온다. 한 번 더 지워도 ok다", async () => {
    await confirmWeek(B15_DAYS);
    const pork = await ingredientId("목살");
    await save(pork, { url: PORK_URL, unitAmount: 500 });
    const before = await item("목살");
    expect(await remove(pork)).toEqual({ status: 200, body: { ok: true } });
    const after = await item("목살");
    expect(after.coupangProduct).toBeNull();
    expect(after.coupangUrl).toBe(before.coupangUrl);
    expect(await remove(pork)).toEqual({ status: 200, body: { ok: true } });
  });

  it("한 재료의 상품을 지워도 다른 재료의 상품은 그대로다", async () => {
    await confirmWeek(TOFU_EGG_DAYS);
    const egg = await ingredientId("계란");
    const tofu = await ingredientId("두부");
    await save(egg, {
      url: "https://www.coupang.com/vp/products/111",
      unitAmount: 15,
    });
    await save(tofu, {
      url: "https://www.coupang.com/vp/products/222",
      unitAmount: 1,
    });
    await remove(tofu);
    expect((await item("두부")).coupangProduct).toBeNull();
    expect((await item("계란")).coupangProduct?.url).toBe(
      "https://www.coupang.com/vp/products/111",
    );
  });
});

describe("B2-23 5번, B2-34 4번: 상시 재고 품목", () => {
  it("단백질 파우더(재고 확인)에 상품을 저장하면 저장되고 주소가 오며, 채울 수량은 없다", async () => {
    await confirmWeek(B15_DAYS);
    const powder = await ingredientId("단백질 파우더");
    const url = "https://www.coupang.com/vp/products/555?itemId=6";
    expect((await save(powder, { url, unitAmount: 30 })).body).toEqual({
      ok: true,
      product: { url, unitAmount: 30, productName: null },
    });
    const entry = await item("단백질 파우더");
    expect(entry.kind).toBe("stock_check");
    expect(entry.coupangProduct).toEqual({
      url,
      unitAmount: 30,
      productName: null,
      fillQuantity: null,
    });
  });

  it("단위가 없는 재료(김치)는 1개의 양을 null로 보내 저장한다. 숫자를 보내면 거절한다", async () => {
    await confirmWeek(B15_DAYS);
    const kimchi = await ingredientId("김치");
    const url = "https://www.coupang.com/vp/products/777";
    expect((await save(kimchi, { url, unitAmount: 1 })).body).toEqual({
      ok: false,
      reason: "invalid_unit_amount",
    });
    expect((await save(kimchi, { url, unitAmount: null })).body).toEqual({
      ok: true,
      product: { url, unitAmount: null, productName: null },
    });
    expect((await item("김치")).coupangProduct).toEqual({
      url,
      unitAmount: null,
      productName: null,
      fillQuantity: null,
    });
  });

  it("상품을 저장한 일반 품목을 상시 재고로 바꾸면 채울 수량이 없어지고, 되돌리면 다시 온다", async () => {
    await confirmWeek(B15_DAYS);
    const pork = await ingredientId("목살");
    await save(pork, { url: PORK_URL, unitAmount: 500 });
    const { setStapleIngredient } = await import(
      "../../../../../data/staples.ts"
    );
    await setStapleIngredient(
      test.userId,
      { ingredientId: pork, isStaple: true },
      test.db,
    );
    expect((await item("목살")).coupangProduct?.fillQuantity).toBeNull();
    await setStapleIngredient(
      test.userId,
      { ingredientId: pork, isStaple: false },
      test.db,
    );
    expect((await item("목살")).coupangProduct?.fillQuantity).toBe(1);
  });
});

describe("B2-23 6번: 같은 상품의 여러 주소 모양, 소수 1개의 양", () => {
  it("PC 주소, 모바일 주소, 추적 값이 붙은 주소는 모두 받아들여지고 같은 값으로 저장된다", async () => {
    const pork = await ingredientId("목살");
    for (const url of [
      PORK_URL,
      "https://m.coupang.com/vm/products/7335597976?itemId=18803396809&vendorItemId=85944620455",
      `${PORK_URL}&sourceType=srp_product_ads&clickEventId=e1&q=%EB%AA%A9%EC%82%B4&rank=2`,
      "https://www.coupang.com/vp/products/7335597976?vendorItemId=85944620455&itemId=18803396809#sdpReview",
    ]) {
      expect((await save(pork, { url, unitAmount: 500 })).body, url).toEqual({
        ok: true,
        product: { url: PORK_URL, unitAmount: 500, productName: null },
      });
    }
  });

  it("1개의 양에 소수(두부 0.5모)를 받고, 채울 수량은 올림이다 (1.5모 → 3)", async () => {
    await confirmWeek(TOFU_EGG_DAYS);
    const tofu = await ingredientId("두부");
    expect(
      (
        await save(tofu, {
          url: "https://www.coupang.com/vp/products/222",
          unitAmount: 0.5,
        })
      ).body,
    ).toEqual({
      ok: true,
      product: {
        url: "https://www.coupang.com/vp/products/222",
        unitAmount: 0.5,
        productName: null,
      },
    });
    expect((await item("두부")).coupangProduct).toEqual({
      url: "https://www.coupang.com/vp/products/222",
      unitAmount: 0.5,
      productName: null,
      fillQuantity: 3,
    });
  });
});

describe("B2-34: 채울 수량은 서버가 계산해 장보기에 담는다", () => {
  it("3번: 계란 18개·15구 → 2, 두부 1.5모·1모 → 2 (개수 품목은 올림, 구매량의 묶음과 관계없다)", async () => {
    await confirmWeek(TOFU_EGG_DAYS);
    await save(await ingredientId("계란"), {
      url: "https://www.coupang.com/vp/products/111",
      unitAmount: 15,
    });
    await save(await ingredientId("두부"), {
      url: "https://www.coupang.com/vp/products/222",
      unitAmount: 1,
    });
    const egg = await item("계란");
    expect(egg.kind === "quantity" && egg.neededAmount).toBe(18);
    expect(egg.coupangProduct?.fillQuantity).toBe(2);
    const tofu = await item("두부");
    expect(tofu.kind === "quantity" && tofu.neededAmount).toBe(1.5);
    expect(tofu.coupangProduct?.fillQuantity).toBe(2);
  });

  it('5번: "집에 있음" 체크와 관계없이 수량은 같고, 체크 상태는 따로 온다', async () => {
    await confirmWeek(B15_DAYS);
    const pork = await ingredientId("목살");
    await save(pork, { url: PORK_URL, unitAmount: 500 });
    const before = await item("목살");
    await saveShoppingCheck(
      test.userId,
      { weekStart: THIS_WEEK, ingredientId: pork, haveAtHome: true },
      test.db,
      { today: TODAY },
    );
    const after = await item("목살");
    expect(after.haveAtHome).toBe(true);
    expect(before.haveAtHome).toBe(false);
    expect(after.coupangProduct).toEqual(before.coupangProduct);
  });
});

describe("API 층의 거절", () => {
  it("재료 id가 양의 정수 숫자가 아니면 PUT·DELETE 모두 400 invalid_input", async () => {
    for (const id of ["abc", "0", "1.5", "012", "-3"]) {
      expect(await save(id, { url: PORK_URL, unitAmount: 500 }), id).toEqual({
        status: 400,
        body: { ok: false, reason: "invalid_input" },
      });
      expect(await remove(id), id).toEqual({
        status: 400,
        body: { ok: false, reason: "invalid_input" },
      });
    }
  });

  it("없는 재료는 200 unknown_ingredient", async () => {
    expect(await save(999999, { url: PORK_URL, unitAmount: 500 })).toEqual({
      status: 200,
      body: { ok: false, reason: "unknown_ingredient" },
    });
    expect(await remove(999999)).toEqual({
      status: 200,
      body: { ok: false, reason: "unknown_ingredient" },
    });
  });

  it("Content-Type이 JSON이 아니면 415, 본문이 객체가 아니면 400", async () => {
    const pork = await ingredientId("목살");
    const plain = await PUT(
      new Request(`http://localhost${path(pork)}`, {
        method: "PUT",
        headers: withTestSession({ "Content-Type": "text/plain" }),
        body: JSON.stringify({ url: PORK_URL, unitAmount: 500 }),
      }),
      routeParams({ ingredientId: String(pork) }),
    );
    expect(plain.status).toBe(415);
    expect(await save(pork, [PORK_URL, 500])).toEqual({
      status: 400,
      body: { ok: false, reason: "invalid_input" },
    });
  });

  it("확장 서비스 워커가 보내는 Origin(chrome-extension://…)이 붙어도 그대로 받는다", async () => {
    const pork = await ingredientId("목살");
    const response = await PUT(
      jsonRequest(
        "PUT",
        path(pork),
        { url: PORK_URL, unitAmount: 500 },
        {
          Origin: "chrome-extension://fijipckbhkkfkjoceelnfekeklddhene",
          "X-Jipbap-Client": "chrome-extension/0.1.0",
        },
      ),
      routeParams({ ingredientId: String(pork) }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
    expect(await response.json()).toEqual({
      ok: true,
      product: { url: PORK_URL, unitAmount: 500, productName: null },
    });
  });

  it("DB에 닿지 못하면 500 unexpected", async () => {
    const pork = await ingredientId("목살");
    test.disconnect();
    expect((await save(pork, { url: PORK_URL, unitAmount: 500 })).status).toBe(
      500,
    );
    expect((await remove(pork)).status).toBe(500);
  });
});
