import { describe, expect, it, vi } from "vitest";
import {
  readCoupangProductRow,
  setAutoCart,
} from "../../../../../data/testing/account-rows.ts";
import { nextClientIp } from "../../../../../data/testing/client-ip.ts";
import {
  type RouteTestUser,
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../../data/testing/route-test-database.ts";
import { COUPANG_PRODUCT_NAME_MAX_LENGTH } from "../../../../../domain/coupang-product.ts";
import type { ShoppingItemView } from "../../../../../domain/shopping-list-view.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../../../_shared/testing/route-request.ts";

// 묶음 라 B3-55 저장한 쿠팡 상품의 이름 (decisions 394행 ② Q-V3-45 A·A-1, docs/api-v3.md 12.3·12.4·12.6).
// 실제 route.ts(상품 저장 PUT, 이름 기억 POST, 장보기 GET)를 앱이 보내는 모양 그대로 부른다:
// 앱(mobile/src/api/request-api.ts)은 Cookie·X-Jipbap-Client·Content-Type만 싣고 Origin을 보내지 않는다.

vi.mock(
  "../../../../../db/client.ts",
  async () =>
    (await import("../../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const productRoute = await import("./route.ts");
const nameRoute = await import("./name/route.ts");
const shoppingListRoute = await import(
  "../../../weeks/[weekStart]/shopping-list/route.ts"
);
const pairingRoute = await import("../../../extension/pairing-code/route.ts");
const tokenRoute = await import("../../../extension/token/route.ts");

const WEEK_START = "2026-12-07";
const DAY = [
  "소고기 안심 + 밥",
  "셰이크 2스쿱 + 바나나",
  "연어 구이 + 밥",
] as const;
const WEEK: WeekDays = {
  mon: DAY,
  tue: DAY,
  wed: DAY,
  thu: DAY,
  fri: DAY,
  sat: DAY,
  sun: DAY,
};
const URL_A = "https://www.coupang.com/vp/products/4900001?itemId=1";
const URL_B = "https://www.coupang.com/vp/products/4900002?itemId=2";
const NAME_A = "곰곰 소고기 안심 스테이크용 200g";

const test = setUpRouteTestDatabase({ today: "2026-12-02" });

/** 앱이 보내는 요청과 같은 머리글. user를 주면 그 사람의 세션, 아니면 test.userId의 세션. */
function appRequest(
  method: "POST" | "PUT",
  path: string,
  body: unknown,
  user?: RouteTestUser,
): Request {
  return jsonRequest(method, path, body, {
    "X-Jipbap-Client": "ios/15",
    ...(user === undefined ? {} : { cookie: user.cookie }),
  });
}

function bearer(method: string, path: string, token: string, body?: unknown) {
  return new Request(`http://localhost${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function linkExtension(client: "pc" | "safari"): Promise<string> {
  // PC 연결 코드는 자동 담기가 켜진 사람만 받는다(281행)
  if (client === "pc") await setAutoCart(test.db, test.userId, true);
  const code = await (
    await pairingRoute.POST(
      jsonRequest("POST", "/api/extension/pairing-code", { client }),
    )
  ).json();
  const token = await tokenRoute.POST(
    new Request("http://localhost/api/extension/token", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": nextClientIp(),
      },
      body: JSON.stringify({ code: code.code, client }),
    }),
  );
  expect(token.status).toBe(200);
  return (await token.json()).token;
}

const productPath = (id: number) => `/api/ingredients/${id}/coupang-product`;

async function save(id: number, body: unknown, user?: RouteTestUser) {
  const response = await productRoute.PUT(
    appRequest("PUT", productPath(id), body, user),
    routeParams({ ingredientId: String(id) }),
  );
  return { status: response.status, body: await response.json() };
}

async function remember(id: number, body: unknown, user?: RouteTestUser) {
  const response = await nameRoute.POST(
    appRequest("POST", `${productPath(id)}/name`, body, user),
    routeParams({ ingredientId: String(id) }),
  );
  return { status: response.status, body: await response.json() };
}

async function appItems(user?: RouteTestUser): Promise<ShoppingItemView[]> {
  const response = await shoppingListRoute.GET(
    apiRequest("GET", `/api/weeks/${WEEK_START}/shopping-list`, {
      "X-Jipbap-Client": "ios/15",
      ...(user === undefined ? {} : { cookie: user.cookie }),
    }),
    routeParams({ weekStart: WEEK_START }),
  );
  expect(response.status).toBe(200);
  const body = await response.json();
  return (
    body.view.list?.categories.flatMap(
      (c: { items: ShoppingItemView[] }) => c.items,
    ) ?? []
  );
}

/** 확정된 주를 넣고 g 품목 하나(소고기 안심)의 재료 번호를 돌려준다. */
async function gIngredient(): Promise<number> {
  await test.insertWeekPlan({
    weekStart: WEEK_START,
    status: "confirmed",
    days: WEEK,
  });
  const item = (await appItems()).find(
    (i) => i.kind === "quantity" && i.unit === "g",
  );
  if (item === undefined) throw new Error("g 품목이 없다");
  return item.ingredientId;
}

function storedRow(id: number) {
  return readCoupangProductRow(test.db, id);
}

async function itemProduct(id: number, user?: RouteTestUser) {
  return (await appItems(user)).find((i) => i.ingredientId === id)
    ?.coupangProduct;
}

describe("B3-55 1번: 앱 세션으로 상품 저장, 이름을 함께 받는다", () => {
  it("앱 모양의 요청(Cookie, Origin 없음)으로 저장되고 응답·DB에 이름이 있다", async () => {
    const id = await gIngredient();
    const saved = await save(id, {
      url: URL_A,
      unitAmount: 200,
      productName: NAME_A,
    });
    expect(saved).toEqual({
      status: 200,
      body: {
        ok: true,
        product: { url: URL_A, unitAmount: 200, productName: NAME_A },
      },
    });
    expect((await storedRow(id))?.productName).toBe(NAME_A);
  });

  it("이름은 공백류를 공백 하나로 바꾸고 앞뒤를 뺀 모양으로 저장한다 (글자는 그대로)", async () => {
    const id = await gIngredient();
    const saved = await save(id, {
      url: URL_A,
      unitAmount: 200,
      productName: "  곰곰\n소고기\t 안심 200g  ",
    });
    expect(saved.body.product.productName).toBe("곰곰 소고기 안심 200g");
    expect((await storedRow(id))?.productName).toBe("곰곰 소고기 안심 200g");
  });

  it(`이름 ${COUPANG_PRODUCT_NAME_MAX_LENGTH}자는 받는다 (상한)`, async () => {
    const id = await gIngredient();
    const name = "가".repeat(COUPANG_PRODUCT_NAME_MAX_LENGTH);
    const saved = await save(id, {
      url: URL_A,
      unitAmount: 200,
      productName: name,
    });
    expect(saved.body.ok).toBe(true);
    expect((await storedRow(id))?.productName).toBe(name);
  });

  it.each([
    ["빈 값", ""],
    ["공백만", "  \n\t "],
    [
      `${COUPANG_PRODUCT_NAME_MAX_LENGTH + 1}자`,
      "가".repeat(COUPANG_PRODUCT_NAME_MAX_LENGTH + 1),
    ],
    ["문자열이 아님", 123],
    ["배열", ["이름"]],
    ["제어 문자(\\u0000)", "이름\u0000"],
    ["제어 문자(\\u0007)", "이름\u0007"],
  ])(
    "이름이 %s이면 200 invalid_product_name이고 원래 상품이 남는다",
    async (_label, productName) => {
      const id = await gIngredient();
      await save(id, { url: URL_A, unitAmount: 200, productName: NAME_A });
      const saved = await save(id, {
        url: URL_B,
        unitAmount: 500,
        productName,
      });
      expect(saved).toEqual({
        status: 200,
        body: { ok: false, reason: "invalid_product_name" },
      });
      expect(await storedRow(id)).toMatchObject({
        url: URL_A,
        unitAmount: 200,
        productName: NAME_A,
      });
    },
  );

  it("주소가 틀리면 이름보다 주소 거절이 먼저다 (검사 순서)", async () => {
    const id = await gIngredient();
    const saved = await save(id, {
      url: "https://www.coupang.com/np/search?q=x",
      unitAmount: 200,
      productName: "",
    });
    expect(saved.body).toEqual({ ok: false, reason: "invalid_product_url" });
  });

  it("PC 확장 모양(이름 없음)의 저장은 지금처럼 되고 이름은 null이다", async () => {
    const id = await gIngredient();
    const token = await linkExtension("pc");
    const response = await productRoute.PUT(
      bearer("PUT", productPath(id), token, { url: URL_A, unitAmount: 200 }),
      routeParams({ ingredientId: String(id) }),
    );
    expect(await response.json()).toEqual({
      ok: true,
      product: { url: URL_A, unitAmount: 200, productName: null },
    });
    expect((await storedRow(id))?.productName).toBeNull();
  });

  it("이름 없이 같은 상품을 다시 저장하면(PC가 1개의 양만 고침) 이름이 남고, 다른 상품이면 null이 된다", async () => {
    const id = await gIngredient();
    await save(id, { url: URL_A, unitAmount: 200, productName: NAME_A });

    const same = await save(id, {
      url: `${URL_A}&src=tracking`,
      unitAmount: 250,
    });
    expect(same.body.product).toEqual({
      url: URL_A,
      unitAmount: 250,
      productName: NAME_A,
    });

    const other = await save(id, { url: URL_B, unitAmount: 500 });
    expect(other.body.product).toEqual({
      url: URL_B,
      unitAmount: 500,
      productName: null,
    });
    expect((await storedRow(id))?.productName).toBeNull();
  });

  it("productName: null은 보내지 않은 것과 같다", async () => {
    const id = await gIngredient();
    const saved = await save(id, {
      url: URL_A,
      unitAmount: 200,
      productName: null,
    });
    expect(saved.body.product.productName).toBeNull();
  });

  it("이름이 있는 상품을 다른 이름으로 다시 저장하면 바뀐다 (바꾸기·1개의 양 고치기)", async () => {
    const id = await gIngredient();
    await save(id, { url: URL_A, unitAmount: 200, productName: NAME_A });
    await save(id, { url: URL_A, unitAmount: 300, productName: "새 이름" });
    expect(await storedRow(id)).toMatchObject({
      unitAmount: 300,
      productName: "새 이름",
    });
  });
});

describe("B3-55 2번: 장보기 품목의 쿠팡 상품에 저장한 이름이 있다", () => {
  it("이름을 저장한 품목은 그 이름, 이름 없이 저장한 품목은 null, 저장하지 않은 품목은 coupangProduct가 null", async () => {
    const id = await gIngredient();
    expect(await itemProduct(id)).toBeNull();

    await save(id, { url: URL_A, unitAmount: 200 });
    expect(await itemProduct(id)).toMatchObject({
      url: URL_A,
      unitAmount: 200,
      productName: null,
    });

    await save(id, { url: URL_A, unitAmount: 200, productName: NAME_A });
    const product = await itemProduct(id);
    expect(product).toMatchObject({ url: URL_A, productName: NAME_A });
    expect(product?.fillQuantity).toEqual(expect.any(Number));
  });

  it("확장 토큰으로 읽은 장보기에도 같은 이름이 온다 (PC)", async () => {
    const id = await gIngredient();
    await save(id, { url: URL_A, unitAmount: 200, productName: NAME_A });
    const token = await linkExtension("pc");
    const response = await shoppingListRoute.GET(
      bearer("GET", `/api/weeks/${WEEK_START}/shopping-list`, token),
      routeParams({ weekStart: WEEK_START }),
    );
    const body = await response.json();
    const item = body.view.list.categories
      .flatMap((c: { items: ShoppingItemView[] }) => c.items)
      .find((i: ShoppingItemView) => i.ingredientId === id);
    expect(item?.coupangProduct?.productName).toBe(NAME_A);
  });
});

describe("B3-55 3번 (A-1): 이름 없는 상품에 처음 담을 때 이름을 기억한다", () => {
  it("이름이 null이고 주소가 같으면 적고 remembered: true. 주소·1개의 양·저장 시각은 그대로다", async () => {
    const id = await gIngredient();
    await save(id, { url: URL_A, unitAmount: 200 });
    const before = await storedRow(id);

    const result = await remember(id, { url: URL_A, productName: NAME_A });
    expect(result).toEqual({
      status: 200,
      body: { ok: true, remembered: true },
    });
    const after = await storedRow(id);
    expect(after).toEqual({ ...before, productName: NAME_A });
    expect((await itemProduct(id))?.productName).toBe(NAME_A);
  });

  it("이미 이름이 있으면 바꾸지 않고 remembered: false", async () => {
    const id = await gIngredient();
    await save(id, { url: URL_A, unitAmount: 200, productName: NAME_A });
    const result = await remember(id, { url: URL_A, productName: "다른 이름" });
    expect(result.body).toEqual({ ok: true, remembered: false });
    expect((await storedRow(id))?.productName).toBe(NAME_A);
  });

  it("두 번째 기억은 첫 이름을 바꾸지 않는다 (처음 한 번만)", async () => {
    const id = await gIngredient();
    await save(id, { url: URL_A, unitAmount: 200 });
    expect(
      (await remember(id, { url: URL_A, productName: NAME_A })).body,
    ).toEqual({ ok: true, remembered: true });
    expect(
      (await remember(id, { url: URL_A, productName: "둘째" })).body,
    ).toEqual({ ok: true, remembered: false });
    expect((await storedRow(id))?.productName).toBe(NAME_A);
  });

  it("그사이 다른 상품으로 바뀌었으면(주소가 다름) 적지 않는다", async () => {
    const id = await gIngredient();
    await save(id, { url: URL_B, unitAmount: 200 });
    const result = await remember(id, { url: URL_A, productName: NAME_A });
    expect(result.body).toEqual({ ok: true, remembered: false });
    expect((await storedRow(id))?.productName).toBeNull();
  });

  it("저장한 상품이 없으면 아무것도 만들지 않고 remembered: false", async () => {
    const id = await gIngredient();
    const result = await remember(id, { url: URL_A, productName: NAME_A });
    expect(result.body).toEqual({ ok: true, remembered: false });
    expect(await storedRow(id)).toBeUndefined();
  });

  it("보낸 주소는 저장할 때와 같은 규칙으로 맞춰 견준다 (추적 값·모바일 주소)", async () => {
    const id = await gIngredient();
    await save(id, { url: URL_A, unitAmount: 200 });
    const result = await remember(id, {
      url: "https://m.coupang.com/vm/products/4900001?itemId=1&src=abc",
      productName: NAME_A,
    });
    expect(result.body).toEqual({ ok: true, remembered: true });
  });

  it.each([
    ["이름 없음", { url: URL_A }, "invalid_product_name"],
    ["이름 null", { url: URL_A, productName: null }, "invalid_product_name"],
    ["빈 이름", { url: URL_A, productName: " " }, "invalid_product_name"],
    [
      "상품 주소가 아님",
      { url: "https://www.coupang.com/", productName: NAME_A },
      "invalid_product_url",
    ],
  ])("%s → 200 %s, 바뀌지 않는다", async (_label, body, reason) => {
    const id = await gIngredient();
    await save(id, { url: URL_A, unitAmount: 200 });
    const result = await remember(id, body);
    expect(result).toEqual({ status: 200, body: { ok: false, reason } });
    expect((await storedRow(id))?.productName).toBeNull();
  });

  it("재료 번호가 숫자가 아니면 400 invalid_input, 본문이 JSON이 아니면 415", async () => {
    const bad = await nameRoute.POST(
      appRequest("POST", "/api/ingredients/abc/coupang-product/name", {
        url: URL_A,
        productName: NAME_A,
      }),
      routeParams({ ingredientId: "abc" }),
    );
    expect(bad.status).toBe(400);
    const id = await gIngredient();
    const notJson = await nameRoute.POST(
      new Request(`http://localhost${productPath(id)}/name`, {
        method: "POST",
        headers: {
          cookie: (await test.signUpApprovedUser("nj@example.com")).cookie,
          "content-type": "text/plain",
        },
        body: "x",
      }),
      routeParams({ ingredientId: String(id) }),
    );
    expect(notJson.status).toBe(415);
  });

  it("확장 토큰(PC·Safari)으로는 401이고, 세션이 없어도 401이다 (앱만 부르는 주소)", async () => {
    const id = await gIngredient();
    await save(id, { url: URL_A, unitAmount: 200 });
    await setAutoCart(test.db, test.userId, true);
    for (const client of ["pc", "safari"] as const) {
      const token = await linkExtension(client);
      const response = await nameRoute.POST(
        bearer("POST", `${productPath(id)}/name`, token, {
          url: URL_A,
          productName: NAME_A,
        }),
        routeParams({ ingredientId: String(id) }),
      );
      expect(response.status, client).toBe(401);
    }
    const noSession = await nameRoute.POST(
      jsonRequest(
        "POST",
        `${productPath(id)}/name`,
        { url: URL_A, productName: NAME_A },
        { cookie: "" },
      ),
      routeParams({ ingredientId: String(id) }),
    );
    expect(noSession.status).toBe(401);
    expect((await storedRow(id))?.productName).toBeNull();
  });
});

describe("B3-55 4번: 두 사용자 섞임", () => {
  it("Y는 X의 재료에 저장·이름 기억을 할 수 없고(unknown_ingredient), X의 이름은 Y의 장보기에 없다", async () => {
    const id = await gIngredient();
    await save(id, { url: URL_A, unitAmount: 200 });
    const y = await test.signUpApprovedUser("y-b3-55@example.com");

    expect(
      (await save(id, { url: URL_B, unitAmount: 1, productName: "Y" }, y)).body,
    ).toEqual({ ok: false, reason: "unknown_ingredient" });
    expect(
      (await remember(id, { url: URL_A, productName: "Y가 쓴 이름" }, y)).body,
    ).toEqual({ ok: false, reason: "unknown_ingredient" });
    expect(await storedRow(id)).toMatchObject({
      url: URL_A,
      productName: null,
    });

    await remember(id, { url: URL_A, productName: NAME_A });
    expect(JSON.stringify(await appItems(y))).not.toContain(NAME_A);
  });
});

describe("api-v3 12.6: 저장·이름 기억은 자동 담기 권한을 보지 않는다", () => {
  it("자동 담기가 꺼진 사람도 앱 세션으로 저장·이름 기억이 된다 (403이 없다)", async () => {
    await setAutoCart(test.db, test.userId, false);
    const id = await gIngredient();
    expect(
      (await save(id, { url: URL_A, unitAmount: 200, productName: NAME_A }))
        .status,
    ).toBe(200);
    await save(id, { url: URL_B, unitAmount: 200 });
    expect(
      (await remember(id, { url: URL_B, productName: NAME_A })).body,
    ).toEqual({ ok: true, remembered: true });
  });
});
