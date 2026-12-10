import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  readConsentRows,
  setAutoCart,
} from "../../../../../data/testing/account-rows.ts";
import { nextClientIp } from "../../../../../data/testing/client-ip.ts";
import {
  type RouteTestUser,
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../../data/testing/route-test-database.ts";
import type { ShoppingItemView } from "../../../../../domain/shopping-list-view.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../../../_shared/testing/route-request.ts";

// 묶음 라 B3-54 앱에 자동 담기 상태 주기 (decisions 393·394행, docs/api-v3.md 12.1·12.2).
// 앱(세션 쿠키)으로 부른 장보기에도 autoCart가 Safari 토큰과 같은 규칙으로 붙고, 품목 값(fillQuantity 등)은 그대로인지 본다.
// 요청은 앱(mobile/src/api/request-api.ts)과 같은 모양: Cookie·X-Jipbap-Client·Content-Type, Origin 없음.
// 문구 버전 목록은 B3-50 테스트처럼 모듈을 바꿔 끼운다.

vi.mock(
  "../../../../../db/client.ts",
  async () =>
    (await import("../../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const versions = vi.hoisted(() => ({
  accepted: ["v1"] as string[],
  current: "v1" as string | null,
}));
vi.mock("../../../../../domain/auto-cart-consent-versions.ts", () => ({
  get AUTO_CART_CONSENT_VERSIONS() {
    return versions.accepted;
  },
  get AUTO_CART_CONSENT_VERSION() {
    return versions.current;
  },
  AUTO_CART_CONSENT_E2E_VERSION: "e2e-test",
}));

const shoppingListRoute = await import("./route.ts");
const consentRoute = await import(
  "../../../extension/auto-cart-consent/route.ts"
);
const coupangProductRoute = await import(
  "../../../ingredients/[ingredientId]/coupang-product/route.ts"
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
const APP_HEADERS = { "X-Jipbap-Client": "ios/15" };

const test = setUpRouteTestDatabase({ today: "2026-12-02" });

beforeEach(() => {
  versions.accepted = ["v1"];
  versions.current = "v1";
});

function cookieOf(user?: RouteTestUser): Record<string, string> {
  return user === undefined ? {} : { cookie: user.cookie };
}

type ShoppingBody = {
  ok: true;
  view: { list: { categories: { items: ShoppingItemView[] }[] } | null };
  autoCart?: { state: string; consentVersion: string | null };
};

async function appShoppingList(user?: RouteTestUser): Promise<ShoppingBody> {
  const response = await shoppingListRoute.GET(
    apiRequest("GET", `/api/weeks/${WEEK_START}/shopping-list`, {
      ...APP_HEADERS,
      ...cookieOf(user),
    }),
    routeParams({ weekStart: WEEK_START }),
  );
  expect(response.status).toBe(200);
  return response.json();
}

/** 앱이 보내는 동의 요청 (design-v3 54.3 "위험을 알고 동의"). */
function appAgree(body: unknown, user?: RouteTestUser) {
  return consentRoute.POST(
    jsonRequest("POST", "/api/extension/auto-cart-consent", body, {
      ...APP_HEADERS,
      ...cookieOf(user),
    }),
  );
}

function itemsOf(body: ShoppingBody): ShoppingItemView[] {
  return body.view.list?.categories.flatMap((c) => c.items) ?? [];
}

/** 그 사람에게 확정된 주와 g 품목 하나의 저장한 상품을 넣는다. 그 품목의 재료 번호를 돌려준다. */
async function weekWithSavedProduct(user?: RouteTestUser): Promise<number> {
  await test.insertWeekPlan({
    weekStart: WEEK_START,
    status: "confirmed",
    days: WEEK,
    ...(user === undefined ? {} : { userId: user.userId }),
  });
  const target = itemsOf(await appShoppingList(user)).find(
    (item) => item.kind === "quantity" && item.unit === "g",
  );
  if (target === undefined) throw new Error("g 품목이 없다");
  const id = String(target.ingredientId);
  const saved = await coupangProductRoute.PUT(
    jsonRequest(
      "PUT",
      `/api/ingredients/${id}/coupang-product`,
      {
        url: "https://www.coupang.com/vp/products/4900001?itemId=1",
        unitAmount: 200,
      },
      cookieOf(user),
    ),
    routeParams({ ingredientId: id }),
  );
  expect((await saved.json()).ok).toBe(true);
  return target.ingredientId;
}

async function linkSafari(): Promise<string> {
  const code = await (
    await pairingRoute.POST(
      jsonRequest("POST", "/api/extension/pairing-code", { client: "safari" }),
    )
  ).json();
  const response = await tokenRoute.POST(
    new Request("http://localhost/api/extension/token", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": nextClientIp(),
      },
      body: JSON.stringify({ code: code.code, client: "safari" }),
    }),
  );
  return (await response.json()).token;
}

async function autoCartRows(userId: string) {
  return (await readConsentRows(test.db, userId)).filter(
    (row) => row.kind === "auto_cart",
  );
}

describe("B3-54 1번: 앱 세션의 장보기에 Safari 토큰과 같은 규칙으로 자동 담기 상태가 온다", () => {
  it("꺼짐 → off + 지금 문구 버전", async () => {
    await setAutoCart(test.db, test.userId, false);
    await weekWithSavedProduct();
    expect((await appShoppingList()).autoCart).toEqual({
      state: "off",
      consentVersion: "v1",
    });
  });

  it("켜짐 + 동의 없음 → consent_required + 지금 문구 버전", async () => {
    await setAutoCart(test.db, test.userId, true);
    await weekWithSavedProduct();
    expect((await appShoppingList()).autoCart).toEqual({
      state: "consent_required",
      consentVersion: "v1",
    });
  });

  it("켜짐 + 지금 버전 동의 → on", async () => {
    await setAutoCart(test.db, test.userId, true);
    await weekWithSavedProduct();
    expect((await appAgree({ version: "v1" })).status).toBe(200);
    expect((await appShoppingList()).autoCart).toEqual({
      state: "on",
      consentVersion: "v1",
    });
  });

  it("받는 목록이 비었으면(첫 버전 전) 켜진 사람도 consent_required + consentVersion null (앱은 단추를 그리지 않음, 54.2)", async () => {
    versions.accepted = [];
    versions.current = null;
    await setAutoCart(test.db, test.userId, true);
    await weekWithSavedProduct();
    expect((await appShoppingList()).autoCart).toEqual({
      state: "consent_required",
      consentVersion: null,
    });
  });

  it("옛 버전 동의만 있으면(목록에서 뺌) 다시 consent_required다", async () => {
    versions.accepted = ["v1", "v2"];
    await setAutoCart(test.db, test.userId, true);
    await weekWithSavedProduct();
    await appAgree({ version: "v1" });
    versions.accepted = ["v2"];
    versions.current = "v2";
    expect((await appShoppingList()).autoCart).toEqual({
      state: "consent_required",
      consentVersion: "v2",
    });
  });

  it("확정된 식단이 없어도(list null) 상태는 온다", async () => {
    await setAutoCart(test.db, test.userId, true);
    const body = await appShoppingList();
    expect(body.view.list).toBeNull();
    expect(body.autoCart?.state).toBe("consent_required");
  });

  it("섞임 없음: X(켜짐·동의)와 Y(꺼짐)는 각자 상태를 받고, X의 동의 줄은 X에게만 있다", async () => {
    await setAutoCart(test.db, test.userId, true);
    const y = await test.signUpApprovedUser("y-b3-54@example.com");
    await setAutoCart(test.db, y.userId, false);
    await appAgree({ version: "v1" });
    expect((await appShoppingList()).autoCart?.state).toBe("on");
    expect((await appShoppingList(y)).autoCart?.state).toBe("off");
    expect(await autoCartRows(y.userId)).toEqual([]);

    await setAutoCart(test.db, y.userId, true);
    expect((await appShoppingList(y)).autoCart?.state).toBe("consent_required");
  });
});

describe("B3-54 2번: 앱 세션의 품목 값은 상태와 상관없이 그대로다 (공통 사실 2·4)", () => {
  it("off·consent_required·on 모두 fillQuantity가 같은 숫자이고, autoCart 말고는 응답이 같다", async () => {
    const id = await weekWithSavedProduct();
    const views: unknown[] = [];
    const fills: unknown[] = [];

    await setAutoCart(test.db, test.userId, false);
    const off = await appShoppingList();
    await setAutoCart(test.db, test.userId, true);
    const required = await appShoppingList();
    await appAgree({ version: "v1" });
    const on = await appShoppingList();

    for (const body of [off, required, on]) {
      views.push(body.view);
      fills.push(
        itemsOf(body).find((i) => i.ingredientId === id)?.coupangProduct
          ?.fillQuantity,
      );
    }
    expect([off, required, on].map((b) => b.autoCart?.state)).toEqual([
      "off",
      "consent_required",
      "on",
    ]);
    expect(fills[0]).toEqual(expect.any(Number));
    expect(new Set(fills.map((f) => JSON.stringify(f))).size).toBe(1);
    expect(new Set(views.map((v) => JSON.stringify(v))).size).toBe(1);
  });

  it("같은 사람의 Safari 토큰은 같은 상태이고, on이 아니면 fillQuantity만 null이다 (앱과 다름)", async () => {
    await setAutoCart(test.db, test.userId, true);
    const id = await weekWithSavedProduct();
    const token = await linkSafari();
    const safari = await (
      await shoppingListRoute.GET(
        new Request(`http://localhost/api/weeks/${WEEK_START}/shopping-list`, {
          headers: { authorization: `Bearer ${token}` },
        }),
        routeParams({ weekStart: WEEK_START }),
      )
    ).json();
    const app = await appShoppingList();
    expect(safari.autoCart).toEqual(app.autoCart);
    expect(
      itemsOf(safari).find((i) => i.ingredientId === id)?.coupangProduct
        ?.fillQuantity,
    ).toBeNull();
    expect(
      itemsOf(app).find((i) => i.ingredientId === id)?.coupangProduct
        ?.fillQuantity,
    ).toEqual(expect.any(Number));
  });
});

describe("B3-54 3번: 앱이 부르는 방식 그대로 위험 안내 동의 주소를 부른다", () => {
  it("앱 모양(Cookie·X-Jipbap-Client·Content-Type, Origin 없음)으로 동의 → 200 { ok: true }, 줄 하나, 다음 읽기부터 on", async () => {
    await setAutoCart(test.db, test.userId, true);
    const request = jsonRequest(
      "POST",
      "/api/extension/auto-cart-consent",
      { version: "v1" },
      APP_HEADERS,
    );
    expect(request.headers.get("origin")).toBeNull();
    expect(request.headers.get("cookie")).not.toBeNull();
    const response = await consentRoute.POST(request);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    const rows = await autoCartRows(test.userId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ version: "v1", withdrawnAt: null });
    expect((await appShoppingList()).autoCart?.state).toBe("on");
  });

  it("앱으로 한 동의는 Safari 토큰에도 같다(사람마다 하나): 앱 동의 뒤 Safari도 on, 같은 버전을 다시 보내도 줄 하나", async () => {
    await setAutoCart(test.db, test.userId, true);
    const token = await linkSafari();
    await appAgree({ version: "v1" });
    const safari = await (
      await shoppingListRoute.GET(
        new Request(`http://localhost/api/weeks/${WEEK_START}/shopping-list`, {
          headers: { authorization: `Bearer ${token}` },
        }),
        routeParams({ weekStart: WEEK_START }),
      )
    ).json();
    expect(safari.autoCart?.state).toBe("on");
    await appAgree({ version: "v1" });
    expect(await autoCartRows(test.userId)).toHaveLength(1);
  });

  it("꺼진 사람은 403 auto_cart_disabled이고 줄이 생기지 않는다", async () => {
    await setAutoCart(test.db, test.userId, false);
    const response = await appAgree({ version: "v1" });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "auto_cart_disabled",
    });
    expect(await autoCartRows(test.userId)).toEqual([]);
  });

  it("받지 않는 버전은 400 invalid_input (앱의 '앱을 업데이트해 주세요', 54.3)", async () => {
    await setAutoCart(test.db, test.userId, true);
    const response = await appAgree({ version: "v0" });
    expect(response.status).toBe(400);
    expect((await response.json()).reason).toBe("invalid_input");
  });

  it("세션이 없으면 401", async () => {
    const response = await appAgree(
      { version: "v1" },
      {
        userId: test.userId,
        cookie: "",
      },
    );
    expect(response.status).toBe(401);
  });
});
