import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  makeAdmin,
  readConsentRows,
  setAutoCart,
} from "../../../data/testing/account-rows.ts";
import {
  type RouteTestUser,
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../data/testing/route-test-database.ts";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../_shared/testing/route-request.ts";

// 묶음 라 B3-50 쿠팡 위험 안내 동의 기록 (decisions 383행 ④⑥, docs/api-v3.md 10.3·10.4).
// 운영의 받는 버전 목록은 designer 문구 확정 전이라 비어 있다. 여기서는 버전 모듈을 바꿔 끼워 목록을 넣고(versions),
// 한 묶음만 목록을 비워 지금 운영의 모양을 본다.
// 처음에는 Safari 확장 토큰으로 불렀다. 확장 토큰은 라-4(B3-53, api-v3 10.2)로 없어져, 지금 부르는 앱(세션 쿠키, F3-49)으로 본다.
// 앱 장보기는 상태와 상관없이 채울 수량을 그대로 준다(B3-54, 12.1) — 확장에게 빼 주던 단언은 지웠다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const versions = vi.hoisted(() => ({
  accepted: ["v1"] as string[],
  current: "v1" as string | null,
}));
vi.mock("../../../domain/auto-cart-consent-versions.ts", () => ({
  get AUTO_CART_CONSENT_VERSIONS() {
    return versions.accepted;
  },
  get AUTO_CART_CONSENT_VERSION() {
    return versions.current;
  },
  AUTO_CART_CONSENT_E2E_VERSION: "e2e-test",
}));

const consentRoute = await import("./auto-cart-consent/route.ts");
const shoppingListRoute = await import(
  "../weeks/[weekStart]/shopping-list/route.ts"
);
const coupangProductRoute = await import(
  "../ingredients/[ingredientId]/coupang-product/route.ts"
);
const featuresRoute = await import("../admin/users/[userId]/features/route.ts");
const authRoute = await import("../auth/[...all]/route.ts");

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
  versions.accepted = ["v1"];
  versions.current = "v1";
  // test.userId = 심바 역할 (관리자, 자동 담기 켜짐)
  await makeAdmin(test.db, test.userId);
  await setAutoCart(test.db, test.userId, true);
});

function cookieOf(user?: RouteTestUser): Record<string, string> {
  return user === undefined ? {} : { cookie: user.cookie };
}

/** 앱(세션 쿠키)으로 동의를 보낸다. user가 없으면 test.userId(심바)다. */
function agree(user: RouteTestUser | undefined, body: unknown) {
  return consentRoute.POST(
    jsonRequest(
      "POST",
      "/api/extension/auto-cart-consent",
      body,
      cookieOf(user),
    ),
  );
}

function shoppingListBy(request: Request) {
  return shoppingListRoute.GET(request, routeParams({ weekStart: WEEK_START }));
}

async function shoppingList(user?: RouteTestUser) {
  const response = await shoppingListBy(
    apiRequest("GET", `/api/weeks/${WEEK_START}/shopping-list`, cookieOf(user)),
  );
  expect(response.status).toBe(200);
  return response.json();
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

async function autoCartConsentRows(userId: string) {
  return (await readConsentRows(test.db, userId)).filter(
    (row) => row.kind === "auto_cart",
  );
}

/** test.userId에게 확정된 주와 쿠팡 상품 하나를 넣고, 앱(세션)으로 본 그 품목을 돌려준다 — fillQuantity가 숫자다. */
async function confirmedWeekWithSavedProduct(): Promise<ShoppingItemView> {
  await test.insertWeekPlan({
    weekStart: WEEK_START,
    status: "confirmed",
    days: WEEK,
  });
  const appList = async () =>
    (
      await shoppingListBy(
        apiRequest("GET", `/api/weeks/${WEEK_START}/shopping-list`),
      )
    ).json();
  const target = itemsOf(await appList()).find(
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
  const item = itemsOf(await appList()).find(
    (i) => i.ingredientId === target.ingredientId,
  );
  if (item?.coupangProduct?.fillQuantity == null) {
    throw new Error("앱 장보기에 채울 수량이 없다");
  }
  return item;
}

function fillQuantityOf(body: Parameters<typeof itemsOf>[0], id: number) {
  return itemsOf(body).find((i) => i.ingredientId === id)?.coupangProduct
    ?.fillQuantity;
}

describe("B3-50 1번: 켜진 사람의 동의는 언제·문구 버전으로 남고, 꺼진 사람의 동의는 거절된다", () => {
  it("앱으로 받는 버전을 보내면 ok, auto_cart 줄 하나(버전, 동의 시각, 거두지 않음)", async () => {
    const before = Date.now();
    const response = await agree(undefined, { version: "v1" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    const rows = await autoCartConsentRows(test.userId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ version: "v1", withdrawnAt: null });
    expect(rows[0]?.agreedAt.getTime()).toBeGreaterThanOrEqual(before - 1000);
  });

  it("같은 버전을 두 번 보내도 줄은 하나다 (두 번 누름)", async () => {
    expect((await agree(undefined, { version: "v1" })).status).toBe(200);
    expect((await agree(undefined, { version: "v1" })).status).toBe(200);
    expect(await autoCartConsentRows(test.userId)).toHaveLength(1);
  });

  it("자동 담기가 꺼진 사람: 받는 버전이어도 403 auto_cart_disabled이고 줄이 생기지 않는다", async () => {
    await setAutoCart(test.db, test.userId, false);
    const response = await agree(undefined, { version: "v1" });
    expect(response.status).toBe(403);
    expect((await response.json()).reason).toBe("auto_cart_disabled");
    expect(await autoCartConsentRows(test.userId)).toEqual([]);
  });

  it("꺼진 사람이 받지 않는 버전을 보내도 403 auto_cart_disabled다 (권한을 먼저 본다)", async () => {
    await setAutoCart(test.db, test.userId, false);
    const response = await agree(undefined, { version: "zzz" });
    expect(response.status).toBe(403);
    expect((await response.json()).reason).toBe("auto_cart_disabled");
  });

  it.each([
    ["받는 목록 밖", { version: "v0" }],
    ["문자가 아님", { version: 1 }],
    ["없음", {}],
    ["null", { version: null }],
  ])(
    "버전이 %s이면 400 invalid_input이고 줄이 생기지 않는다",
    async (_, body) => {
      const response = await agree(undefined, body);
      expect(response.status).toBe(400);
      expect((await response.json()).reason).toBe("invalid_input");
      expect(await autoCartConsentRows(test.userId)).toEqual([]);
    },
  );

  it("본문이 JSON이 아니면 415, 세션이 없으면 401. 옛 확장 토큰(Bearer)만 실은 요청도 401이다 (B3-53)", async () => {
    const notJson = await consentRoute.POST(
      jsonRequest("POST", "/api/extension/auto-cart-consent", "v1", {
        "Content-Type": "text/plain",
      }),
    );
    expect(notJson.status).toBe(415);
    const bearerOnly = await consentRoute.POST(
      new Request("http://localhost/api/extension/auto-cart-consent", {
        method: "POST",
        headers: {
          authorization: `Bearer ${"a".repeat(43)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ version: "v1" }),
      }),
    );
    expect(bearerOnly.status).toBe(401);
    expect((await bearerOnly.json()).reason).toBe("unauthenticated");
    expect(await autoCartConsentRows(test.userId)).toEqual([]);
  });
});

describe("B3-50 2번: 켜짐 + 동의 없음이면 앱 장보기는 consent_required이고, 동의 뒤 다음 읽기부터 on이다", () => {
  it("consent_required → 동의 → on. 앱의 채울 수량은 그 사이 그대로다 (B3-54, 12.1)", async () => {
    const item = await confirmedWeekWithSavedProduct();

    const before = await shoppingList();
    expect(before.autoCart).toEqual({
      state: "consent_required",
      consentVersion: "v1",
    });
    expect(fillQuantityOf(before, item.ingredientId)).toBe(
      item.coupangProduct?.fillQuantity,
    );

    expect((await agree(undefined, { version: "v1" })).status).toBe(200);

    const after = await shoppingList();
    expect(after.autoCart).toEqual({ state: "on", consentVersion: "v1" });
    expect(fillQuantityOf(after, item.ingredientId)).toBe(
      item.coupangProduct?.fillQuantity,
    );
  });

  it("지금 운영 모양(받는 목록 비어 있음): 켜진 사람도 consent_required + consentVersion null이고, 동의는 invalid_input", async () => {
    versions.accepted = [];
    versions.current = null;
    expect((await shoppingList()).autoCart).toEqual({
      state: "consent_required",
      consentVersion: null,
    });
    const response = await agree(undefined, { version: "v1" });
    expect(response.status).toBe(400);
    expect((await response.json()).reason).toBe("invalid_input");
  });
});

describe("B3-50 3번: 문구 버전을 올리면 이미 동의한 사람도 다시 동의 전까지 동의 필요다 (10.4 세 단계)", () => {
  it("1단계(새 버전을 받는 목록에 더함): 옛 동의 그대로 on → 3단계(옛 버전을 뺌): consent_required → 새 버전 동의: on", async () => {
    await agree(undefined, { version: "v1" });

    versions.accepted = ["v1", "v2"];
    expect((await shoppingList()).autoCart).toEqual({
      state: "on",
      consentVersion: "v1",
    });
    versions.current = "v2";
    expect((await shoppingList()).autoCart).toEqual({
      state: "on",
      consentVersion: "v2",
    });

    versions.accepted = ["v2"];
    expect((await shoppingList()).autoCart).toEqual({
      state: "consent_required",
      consentVersion: "v2",
    });
    // 뺀 옛 버전으로는 다시 동의할 수 없다
    expect((await agree(undefined, { version: "v1" })).status).toBe(400);

    expect((await agree(undefined, { version: "v2" })).status).toBe(200);
    expect((await shoppingList()).autoCart.state).toBe("on");
    expect(
      (await autoCartConsentRows(test.userId)).map((row) => row.version),
    ).toEqual(["v1", "v2"]);
  });
});

describe("B3-50 4번: 끄고 다시 켜도 같은 버전의 동의가 있으면 다시 묻지 않는다", () => {
  it("심바가 승인 화면에서 끄고 다시 켬 → off → on, 동의 줄은 그대로 하나", async () => {
    await agree(undefined, { version: "v1" });
    expect(
      (await setFeatures(test.userId, { autoCartEnabled: false })).status,
    ).toBe(200);
    expect((await shoppingList()).autoCart.state).toBe("off");
    expect(
      (await setFeatures(test.userId, { autoCartEnabled: true })).status,
    ).toBe(200);
    expect((await shoppingList()).autoCart.state).toBe("on");
    expect(await autoCartConsentRows(test.userId)).toHaveLength(1);
  });
});

describe("B3-50 6번: 계정 삭제는 동의 기록을 지운다, 두 사용자 섞임", () => {
  it("계정 삭제 → 그 사람의 auto_cart 줄이 없다 (표마다 센다는 data/account-deletion.b3-15.test.ts)", async () => {
    const x = await test.signUpApprovedUser("consent-delete@example.com");
    await setAutoCart(test.db, x.userId, true);
    await agree(x, { version: "v1" });
    expect(await autoCartConsentRows(x.userId)).toHaveLength(1);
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
    expect(await autoCartConsentRows(x.userId)).toEqual([]);
  });

  it("X의 동의는 X 것만: Y(켜짐)의 앱은 consent_required 그대로, Y의 동의는 Y 줄로 남는다", async () => {
    const y = await test.signUpApprovedUser("consent-y@example.com");
    await setAutoCart(test.db, y.userId, true);

    await agree(undefined, { version: "v1" });
    expect((await shoppingList()).autoCart.state).toBe("on");
    expect((await shoppingList(y)).autoCart.state).toBe("consent_required");
    expect(await autoCartConsentRows(y.userId)).toEqual([]);

    await agree(y, { version: "v1" });
    expect(await autoCartConsentRows(test.userId)).toHaveLength(1);
    expect(await autoCartConsentRows(y.userId)).toHaveLength(1);
  });
});
