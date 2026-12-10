import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  makeAdmin,
  readExtensionTokenRows,
  setAutoCart,
} from "../../../data/testing/account-rows.ts";
import { nextClientIp } from "../../../data/testing/client-ip.ts";
import {
  type RouteTestUser,
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../data/testing/route-test-database.ts";
import { AUTO_CART_CONSENT_VERSION } from "../../../domain/auto-cart-consent-versions.ts";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../_shared/testing/route-request.ts";

// 묶음 라 B3-49 Safari 부분 (decisions 380·381행, docs/api-v3.md 10.2·10.3·10.5, docs/stack-v2.md E.14.2).
// 앱이 로그인 세션으로 `client: "safari"` 연결 코드를 받아 곧바로 토큰으로 바꾼다(사용자는 코드를 넣지 않는다).
// PC 부분(끌 때 PC 토큰을 끝내나, 10.9 질문 2)은 보류(379행)라 지금 동작 그대로인지만 본다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const pairingRoute = await import("./pairing-code/route.ts");
const tokenRoute = await import("./token/route.ts");
const shoppingListRoute = await import(
  "../weeks/[weekStart]/shopping-list/route.ts"
);
const coupangProductRoute = await import(
  "../ingredients/[ingredientId]/coupang-product/route.ts"
);
const temporaryPasswordRoute = await import(
  "../admin/users/[userId]/temporary-password/route.ts"
);
const authRoute = await import("../auth/[...all]/route.ts");
const featuresRoute = await import("../admin/users/[userId]/features/route.ts");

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

const test = setUpRouteTestDatabase({ today: "2026-12-02" });

beforeEach(async () => {
  // test.userId = 심바 역할 (관리자, 자동 담기 켜짐)
  await makeAdmin(test.db, test.userId);
  await setAutoCart(test.db, test.userId, true);
});

function cookieOf(user?: RouteTestUser): Record<string, string> {
  return user === undefined ? {} : { cookie: user.cookie };
}

/** 앱(세션)으로 연결 코드를 받는다. client를 undefined로 두면 본문 `{}` (옛 앱). */
function pairingCode(client: unknown, user?: RouteTestUser) {
  return pairingRoute.POST(
    jsonRequest(
      "POST",
      "/api/extension/pairing-code",
      client === undefined ? {} : { client },
      cookieOf(user),
    ),
  );
}

/** 코드를 토큰으로 바꾼다 (쿠키 없음). client를 undefined로 두면 본문 `{ code }` (옛 PC 확장). */
function exchange(code: unknown, client: unknown) {
  return tokenRoute.POST(
    new Request("http://localhost/api/extension/token", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": nextClientIp(),
      },
      body: JSON.stringify(client === undefined ? { code } : { code, client }),
    }),
  );
}

/** 앱이 하는 일 (E.14.2 ①): 세션으로 Safari 코드를 받아 곧바로 Safari 토큰으로 바꾼다. */
async function linkSafari(user?: RouteTestUser): Promise<string> {
  const codeResponse = await pairingCode("safari", user);
  expect(codeResponse.status).toBe(200);
  const { code } = await codeResponse.json();
  const tokenResponse = await exchange(code, "safari");
  expect(tokenResponse.status).toBe(200);
  return (await tokenResponse.json()).token;
}

/** PC 확장 연결 (사용자가 코드를 넣음, B3-18 그대로). */
async function linkPc(user?: RouteTestUser): Promise<string> {
  const { code } = await (await pairingCode(undefined, user)).json();
  const tokenResponse = await exchange(code, undefined);
  expect(tokenResponse.status).toBe(200);
  return (await tokenResponse.json()).token;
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

function shoppingListBy(request: Request) {
  return shoppingListRoute.GET(request, routeParams({ weekStart: WEEK_START }));
}

function shoppingList(token: string) {
  return shoppingListBy(
    bearer("GET", `/api/weeks/${WEEK_START}/shopping-list`, token),
  );
}

function itemsOf(body: {
  view: { list: { categories: { items: ShoppingItemView[] }[] } | null };
}): ShoppingItemView[] {
  return body.view.list?.categories.flatMap((c) => c.items) ?? [];
}

function setFeatures(userId: string, body: unknown) {
  return featuresRoute.PUT(
    jsonRequest("PUT", `/api/admin/users/${userId}/features`, body),
    routeParams({ userId }),
  );
}

function logoutExtension(token: string) {
  return tokenRoute.DELETE(bearer("DELETE", "/api/extension/token", token));
}

/**
 * test.userId에게 확정된 주를 넣고, 그 주의 g 품목 하나(필요량이 있는 일반 품목)에 쿠팡 상품을 저장해 둔다.
 * 앱(세션)으로 본 그 품목을 돌려준다 — fillQuantity가 숫자다.
 */
async function confirmedWeekWithSavedProduct(): Promise<ShoppingItemView> {
  await test.insertWeekPlan({
    weekStart: WEEK_START,
    status: "confirmed",
    days: WEEK,
  });
  const app = await (
    await shoppingListBy(
      apiRequest("GET", `/api/weeks/${WEEK_START}/shopping-list`),
    )
  ).json();
  const target = itemsOf(app).find(
    (item) => item.kind === "quantity" && item.unit === "g",
  );
  if (target === undefined) throw new Error("g 품목이 없다");
  const ingredientId = String(target.ingredientId);
  const saved = await coupangProductRoute.PUT(
    jsonRequest("PUT", `/api/ingredients/${ingredientId}/coupang-product`, {
      url: "https://www.coupang.com/vp/products/4900001?itemId=1",
      unitAmount: 200,
    }),
    routeParams({ ingredientId }),
  );
  expect((await saved.json()).ok).toBe(true);
  const after = await (
    await shoppingListBy(
      apiRequest("GET", `/api/weeks/${WEEK_START}/shopping-list`),
    )
  ).json();
  const item = itemsOf(after).find(
    (i) => i.ingredientId === target.ingredientId,
  );
  if (item?.coupangProduct?.fillQuantity == null) {
    throw new Error("앱 장보기에 채울 수량이 없다");
  }
  return item;
}

describe("B3-49 1번: 앱 로그인 세션으로 Safari 토큰 받기 (연결 코드를 사용자가 넣지 않음)", () => {
  it("자동 담기가 꺼진 승인된 사용자도 Safari 코드를 받아 토큰으로 바꾼다. 줄은 safari로 남는다", async () => {
    const x = await test.signUpApprovedUser("safari-off@example.com");
    const token = await linkSafari(x);
    const rows = await readExtensionTokenRows(test.db, x.userId);
    expect(rows.map((row) => [row.kind, row.client])).toEqual([
      ["token", "safari"],
    ]);
    expect(JSON.stringify(rows)).not.toContain(token);
    // 같은 사용자의 PC 연결은 지금처럼 막힌다 (B3-49 2번, 281행)
    const pc = await pairingCode(undefined, x);
    expect(pc.status).toBe(403);
    expect((await pc.json()).reason).toBe("auto_cart_disabled");
    expect((await pairingCode("pc", x)).status).toBe(403);
  });

  it("신청자(승인 대기)의 세션은 거절되고 토큰 줄이 생기지 않는다 (신청서 전은 session-required.b3-02가 모든 주소로 본다)", async () => {
    const pending = await test.signUpApplicant("safari-pending@example.com");
    const pendingResponse = await pairingCode("safari", pending);
    expect(pendingResponse.status).toBe(403);
    expect((await pendingResponse.json()).reason).toBe("pending_approval");
    expect(await readExtensionTokenRows(test.db, pending.userId)).toEqual([]);

    expect(
      (await pairingCode("safari", { ...pending, cookie: "" })).status,
    ).toBe(401);
  });

  it.each(["chrome", "", null, 1])(
    "client %j는 두 주소 모두 400 invalid_input",
    async (client) => {
      const code = await pairingCode(client);
      expect(code.status).toBe(400);
      expect((await code.json()).reason).toBe("invalid_input");
      const exchanged = await exchange("12345678", client);
      expect(exchanged.status).toBe(400);
      expect((await exchanged.json()).reason).toBe("invalid_input");
      expect(await readExtensionTokenRows(test.db, test.userId)).toEqual([]);
    },
  );

  it("코드의 client와 보낸 client가 다르면 pairing_code_invalid이고 그 코드는 끝난다", async () => {
    // 앱의 PC 연결 코드를 Safari에 넣음 → Safari 안에 PC 토큰이 생기지 않는다
    const pcCode = (await (await pairingCode("pc")).json()).code;
    const asSafari = await exchange(pcCode, "safari");
    expect(asSafari.status).toBe(400);
    expect((await asSafari.json()).reason).toBe("pairing_code_invalid");
    expect((await exchange(pcCode, "pc")).status).toBe(400);

    // Safari 코드를 옛 PC 확장(client 없음)에 넣음
    const safariCode = (await (await pairingCode("safari")).json()).code;
    const asOldPc = await exchange(safariCode, undefined);
    expect(asOldPc.status).toBe(400);
    expect((await asOldPc.json()).reason).toBe("pairing_code_invalid");
    expect((await exchange(safariCode, "safari")).status).toBe(400);

    expect(await readExtensionTokenRows(test.db, test.userId)).toEqual([]);
  });

  it("새 코드는 같은 client의 앞 코드만 끝낸다 (PC 코드를 보는 중에 앱이 Safari 코드를 받아도 PC 코드는 산다)", async () => {
    const pcCode = (await (await pairingCode(undefined)).json()).code;
    const safariFirst = (await (await pairingCode("safari")).json()).code;
    const safariSecond = (await (await pairingCode("safari")).json()).code;
    expect((await exchange(safariFirst, "safari")).status).toBe(400);
    expect((await exchange(safariSecond, "safari")).status).toBe(200);
    expect((await exchange(pcCode, undefined)).status).toBe(200);
    const rows = await readExtensionTokenRows(test.db, test.userId);
    expect(rows.map((row) => [row.kind, row.client]).sort()).toEqual([
      ["token", "pc"],
      ["token", "safari"],
    ]);
  });

  it("옛 앱(본문 {})·옛 PC 확장(client 없음)은 지금처럼 PC로 연결된다 (B3-49 6번, 10.5)", async () => {
    const token = await linkPc();
    const rows = await readExtensionTokenRows(test.db, test.userId);
    expect(rows.map((row) => [row.kind, row.client])).toEqual([
      ["token", "pc"],
    ]);
    const response = await shoppingList(token);
    expect(response.status).toBe(200);
  });
});

describe("B3-49 4번·10.3: 장보기 응답의 autoCart와 fillQuantity", () => {
  it("앱(세션)도 autoCart가 있고(B3-54, 켜짐 + 동의 없음 → consent_required) fillQuantity는 빼지 않고 그대로다", async () => {
    const item = await confirmedWeekWithSavedProduct();
    const body = await (
      await shoppingListBy(
        apiRequest("GET", `/api/weeks/${WEEK_START}/shopping-list`),
      )
    ).json();
    expect(body.autoCart?.state).toBe("consent_required");
    expect(
      itemsOf(body).find((i) => i.ingredientId === item.ingredientId)
        ?.coupangProduct?.fillQuantity,
    ).toBe(item.coupangProduct?.fillQuantity);
  });

  it("PC 토큰: { state: on, consentVersion: null }이고 fillQuantity가 앱과 같다 (PC는 동의를 묻지 않음)", async () => {
    const item = await confirmedWeekWithSavedProduct();
    const body = await (await shoppingList(await linkPc())).json();
    expect(body.autoCart).toEqual({ state: "on", consentVersion: null });
    expect(
      itemsOf(body).find((i) => i.ingredientId === item.ingredientId)
        ?.coupangProduct,
    ).toEqual(item.coupangProduct);
  });

  it("Safari 토큰 + 자동 담기 켜짐 + 동의 없음: consent_required, fillQuantity 모두 null, 주소·1개의 양은 그대로", async () => {
    const item = await confirmedWeekWithSavedProduct();
    const response = await shoppingList(await linkSafari());
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.autoCart).toEqual({
      state: "consent_required",
      consentVersion: AUTO_CART_CONSENT_VERSION,
    });
    const items = itemsOf(body);
    expect(items.length).toBeGreaterThan(0);
    expect(
      items.every(
        (i) =>
          i.coupangProduct === null || i.coupangProduct.fillQuantity === null,
      ),
    ).toBe(true);
    expect(
      items.find((i) => i.ingredientId === item.ingredientId)?.coupangProduct,
    ).toEqual({ ...item.coupangProduct, fillQuantity: null });
  });

  it("Safari 토큰 + 자동 담기 꺼짐: off, fillQuantity 모두 null. 상품 저장·지우기는 된다 (8장 ⑳)", async () => {
    const item = await confirmedWeekWithSavedProduct();
    const token = await linkSafari();
    expect(
      (await setFeatures(test.userId, { autoCartEnabled: false })).status,
    ).toBe(200);
    const body = await (await shoppingList(token)).json();
    expect(body.autoCart).toEqual({
      state: "off",
      consentVersion: AUTO_CART_CONSENT_VERSION,
    });
    expect(
      itemsOf(body).find((i) => i.ingredientId === item.ingredientId)
        ?.coupangProduct,
    ).toEqual({ ...item.coupangProduct, fillQuantity: null });

    const ingredientId = String(item.ingredientId);
    const saved = await coupangProductRoute.PUT(
      bearer("PUT", `/api/ingredients/${ingredientId}/coupang-product`, token, {
        url: "https://www.coupang.com/vp/products/4900002?itemId=2",
        unitAmount: 500,
        // 확장이 값을 지어내 보내도 서버는 받지 않는다 (B3-49 4번) — 저장하는 칸이 없다
        fillQuantity: 99,
      }),
      routeParams({ ingredientId }),
    );
    expect(saved.status).toBe(200);
    expect((await saved.json()).ok).toBe(true);
    const again = await (await shoppingList(token)).json();
    expect(
      itemsOf(again).find((i) => i.ingredientId === item.ingredientId)
        ?.coupangProduct,
    ).toEqual({
      url: "https://www.coupang.com/vp/products/4900002?itemId=2",
      unitAmount: 500,
      productName: null,
      fillQuantity: null,
    });
    const removed = await coupangProductRoute.DELETE(
      bearer(
        "DELETE",
        `/api/ingredients/${ingredientId}/coupang-product`,
        token,
      ),
      routeParams({ ingredientId }),
    );
    expect(removed.status).toBe(200);
    expect((await removed.json()).ok).toBe(true);
  });

  it("확정된 식단이 없는 주도 autoCart가 붙고 list는 null", async () => {
    const body = await (await shoppingList(await linkSafari())).json();
    expect(body.view.list).toBeNull();
    expect(body.autoCart.state).toBe("consent_required");
  });
});

describe("B3-49 3번: 자동 담기를 끄면 Safari 토큰은 남는다 (PC 부분은 지금 동작 그대로, 379행 보류)", () => {
  it("PC·Safari 둘 다 연결된 심바가 끔 → Safari는 200 + off, PC는 지금처럼 401. 다시 켜면 Safari는 다음 읽기부터 켜진 모양", async () => {
    await confirmedWeekWithSavedProduct();
    const pc = await linkPc();
    const safari = await linkSafari();
    expect(
      (await setFeatures(test.userId, { autoCartEnabled: false })).status,
    ).toBe(200);

    const safariBody = await (await shoppingList(safari)).json();
    expect(safariBody.autoCart.state).toBe("off");
    expect(
      itemsOf(safariBody).every(
        (i) =>
          i.coupangProduct === null || i.coupangProduct.fillQuantity === null,
      ),
    ).toBe(true);
    // PC: 지금 동작(B3-18) 그대로 — 끌 때 PC 토큰을 지운다
    expect((await shoppingList(pc)).status).toBe(401);
    const rows = await readExtensionTokenRows(test.db, test.userId);
    expect(rows.map((row) => [row.kind, row.client])).toEqual([
      ["token", "safari"],
    ]);

    expect(
      (await setFeatures(test.userId, { autoCartEnabled: true })).status,
    ).toBe(200);
    const onAgain = await (await shoppingList(safari)).json();
    expect(onAgain.autoCart.state).toBe("consent_required");
  });

  it("끌 때 그 사람의 살아 있는 PC 코드도 지우고 Safari 코드는 남긴다", async () => {
    const pcCode = (await (await pairingCode(undefined)).json()).code;
    const safariCode = (await (await pairingCode("safari")).json()).code;
    await setFeatures(test.userId, { autoCartEnabled: false });
    expect((await exchange(pcCode, undefined)).status).toBe(400);
    expect((await exchange(safariCode, "safari")).status).toBe(200);
  });

  it("다른 사람의 토큰은 건드리지 않는다", async () => {
    const x = await test.signUpApprovedUser("safari-other@example.com");
    const xSafari = await linkSafari(x);
    const ownPc = await linkPc();
    await setAutoCart(test.db, x.userId, true);
    const xPc = await linkPc(x);
    expect(
      (await setFeatures(x.userId, { autoCartEnabled: false })).status,
    ).toBe(200);
    expect((await shoppingList(xPc)).status).toBe(401);
    expect((await shoppingList(xSafari)).status).toBe(200);
    expect((await shoppingList(ownPc)).status).toBe(200);
  });
});

describe("B3-49 5번: Safari 토큰이 끝나는 때 (142행 원칙: 앱 로그아웃은 그 기기 것만)", () => {
  it("앱 로그아웃: 앱이 자기 Safari 토큰으로 확장 로그아웃을 부른다 → 그 아이폰의 Safari 토큰만 끝나고, 다른 아이폰 Safari·PC 토큰은 그대로", async () => {
    const phoneA = await linkSafari();
    const phoneB = await linkSafari();
    const pc = await linkPc();
    const out = await logoutExtension(phoneA);
    expect(out.status).toBe(200);
    expect(await out.json()).toEqual({ ok: true });
    const after = await shoppingList(phoneA);
    expect(after.status).toBe(401);
    expect((await after.json()).reason).toBe("unauthenticated");
    expect((await shoppingList(phoneB)).status).toBe(200);
    expect((await shoppingList(pc)).status).toBe(200);
  });

  it("임시 비밀번호 발급: 그 사람의 Safari·PC 토큰과 코드가 모두 끝난다", async () => {
    const x = await test.signUpApprovedUser("safari-temp@example.com");
    await setAutoCart(test.db, x.userId, true);
    const safari = await linkSafari(x);
    const pc = await linkPc(x);
    await pairingCode("safari", x);
    const own = await linkSafari();
    const issued = await temporaryPasswordRoute.POST(
      jsonRequest(
        "POST",
        `/api/admin/users/${x.userId}/temporary-password`,
        {},
      ),
      routeParams({ userId: x.userId }),
    );
    expect(issued.status).toBe(200);
    expect((await shoppingList(safari)).status).toBe(401);
    expect((await shoppingList(pc)).status).toBe(401);
    expect(await readExtensionTokenRows(test.db, x.userId)).toEqual([]);
    expect((await shoppingList(own)).status).toBe(200);
  });

  it("계정 삭제: Safari 토큰이 끝난다", async () => {
    const x = await test.signUpApprovedUser("safari-delete@example.com");
    const safari = await linkSafari(x);
    expect((await shoppingList(safari)).status).toBe(200);
    const deleted = await authRoute.POST(
      new Request("http://localhost:3000/api/auth/delete-user", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: x.cookie,
        },
        body: JSON.stringify({ password: "password-123" }),
      }),
    );
    expect(deleted.status).toBe(200);
    expect((await shoppingList(safari)).status).toBe(401);
    expect(await readExtensionTokenRows(test.db, x.userId)).toEqual([]);
  });
});

describe("B3-49 5번: 두 사용자 섞임 (Safari 토큰)", () => {
  it("X·Y의 Safari 토큰은 각자의 목록과 각자의 autoCart만 본다", async () => {
    await confirmedWeekWithSavedProduct();
    const simba = await linkSafari();
    const y = await test.signUpApprovedUser("safari-y@example.com");
    const ySafari = await linkSafari(y);

    const simbaBody = await (await shoppingList(simba)).json();
    const yBody = await (await shoppingList(ySafari)).json();
    expect(simbaBody.view.list).not.toBeNull();
    expect(simbaBody.autoCart.state).toBe("consent_required");
    // Y에게는 그 주의 확정 식단이 없다 → 심바의 목록이 아니라 없음
    expect(yBody.view.list).toBeNull();
    expect(yBody.autoCart.state).toBe("off");
    expect(JSON.stringify(yBody)).not.toContain("4900001");

    // Y의 Safari 토큰으로 심바 재료의 상품을 저장·지우면 unknown_ingredient
    const simbaItem = itemsOf(simbaBody).find((i) => i.coupangProduct !== null);
    const ingredientId = String(simbaItem?.ingredientId);
    const put = await coupangProductRoute.PUT(
      bearer(
        "PUT",
        `/api/ingredients/${ingredientId}/coupang-product`,
        ySafari,
        {
          url: "https://www.coupang.com/vp/products/4900009",
          unitAmount: 1,
        },
      ),
      routeParams({ ingredientId }),
    );
    expect((await put.json()).reason).toBe("unknown_ingredient");
    const del = await coupangProductRoute.DELETE(
      bearer(
        "DELETE",
        `/api/ingredients/${ingredientId}/coupang-product`,
        ySafari,
      ),
      routeParams({ ingredientId }),
    );
    expect((await del.json()).reason).toBe("unknown_ingredient");

    // Y의 확장 로그아웃은 심바의 Safari 토큰을 끝내지 않는다
    expect((await logoutExtension(ySafari)).status).toBe(200);
    expect((await shoppingList(simba)).status).toBe(200);
  });
});
