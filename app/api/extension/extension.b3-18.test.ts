import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  makeAdmin,
  readExtensionTokenRows,
  setAutoCart,
  setExtensionTokenExpiry,
} from "../../../data/testing/account-rows.ts";
import { nextClientIp } from "../../../data/testing/client-ip.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../data/testing/route-test-database.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../_shared/testing/route-request.ts";

// B3-18 확장 로그인 (docs/v3-auth-design.md 1.6, docs/api-v3.md 3.2).
// 앱의 세션(test.userId, 심바 = 자동 담기 켜짐)으로 연결 코드를 받고, 확장처럼 쿠키 없이 Bearer 토큰으로 부른다.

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
const settingsRoute = await import("../settings/route.ts");
const ingredientsRoute = await import("../ingredients/route.ts");
const temporaryPasswordRoute = await import(
  "../admin/users/[userId]/temporary-password/route.ts"
);
const authRoute = await import("../auth/[...all]/route.ts");
const featuresRoute = await import("../admin/users/[userId]/features/route.ts");

const NEXT_WEEK = "2026-12-07";
const SNACK = "셰이크 2스쿱 + 바나나";
const DAY = ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"] as const;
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
  await makeAdmin(test.db, test.userId);
  await setAutoCart(test.db, test.userId, true);
});

/** 앱(세션)으로 연결 코드를 받는다. */
async function pairingCode(headers: Record<string, string> = {}) {
  return pairingRoute.POST(
    jsonRequest("POST", "/api/extension/pairing-code", {}, headers),
  );
}

/** 확장이 코드를 토큰으로 바꾼다 (쿠키 없음). */
function exchange(code: unknown, ip = nextClientIp()) {
  return tokenRoute.POST(
    new Request("http://localhost/api/extension/token", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify({ code }),
    }),
  );
}

/** 확장처럼 쿠키 없이 Bearer만 싣는 요청. */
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

function shoppingList(token: string) {
  return shoppingListRoute.GET(
    bearer("GET", `/api/weeks/${NEXT_WEEK}/shopping-list`, token),
    routeParams({ weekStart: NEXT_WEEK }),
  );
}

async function linkExtension(): Promise<string> {
  const { code } = await (await pairingCode()).json();
  const response = await exchange(code);
  expect(response.status).toBe(200);
  return (await response.json()).token;
}

describe("연결 코드 → 토큰", () => {
  it("8자리 코드(10분)를 받아 토큰(90일)으로 바꾸고, 원문은 저장하지 않는다", async () => {
    const before = Date.now();
    const response = await pairingCode();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.code).toMatch(/^\d{8}$/);
    const ttl = Date.parse(body.expiresAt) - before;
    expect(ttl).toBeGreaterThanOrEqual(10 * 60 * 1000);
    expect(ttl).toBeLessThan(10 * 60 * 1000 + 5000);

    const exchanged = await exchange(body.code);
    expect(exchanged.status).toBe(200);
    const { token, expiresAt } = await exchanged.json();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Date.parse(expiresAt) - before).toBeGreaterThanOrEqual(
      90 * 24 * 60 * 60 * 1000,
    );
    const rows = await readExtensionTokenRows(test.db, test.userId);
    expect(rows.map((row) => row.kind)).toEqual(["token"]);
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(JSON.stringify(rows)).not.toContain(body.code);
  });

  it.each([
    ["이미 쓴 코드", "used"],
    ["끝난 코드(10분)", "expired"],
    ["새 코드를 받아 끝난 앞 코드", "replaced"],
    ["없는 코드", "unknown"],
    ["숫자가 아닌 값", "malformed"],
  ] as const)("%s는 400 pairing_code_invalid", async (_label, kind) => {
    const { code } = await (await pairingCode()).json();
    if (kind === "used") await exchange(code);
    if (kind === "expired") {
      await setExtensionTokenExpiry(
        test.db,
        test.userId,
        "pairing",
        new Date(Date.now() - 1),
      );
    }
    if (kind === "replaced") await pairingCode();
    const sent =
      kind === "unknown"
        ? code === "00000000"
          ? "00000001"
          : "00000000"
        : kind === "malformed"
          ? 12345678
          : code;
    const response = await exchange(sent);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "pairing_code_invalid",
    });
  });

  it("자동 담기가 꺼진 사용자는 연결 코드를 받을 수 없다 (403 auto_cart_disabled)", async () => {
    const other = await test.signUpApprovedUser("other@example.com");
    const response = await pairingCode({ cookie: other.cookie });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "auto_cart_disabled",
    });
    expect(await readExtensionTokenRows(test.db, other.userId)).toEqual([]);
  });

  it("연결 코드는 세션이 있어야 받는다", async () => {
    expect((await pairingCode({ cookie: "" })).status).toBe(401);
  });

  it("요청 한도: 같은 IP에서 10분에 10번을 넘으면 429 too_many_attempts와 Retry-After", async () => {
    const ip = "203.0.113.77";
    for (let i = 0; i < 10; i += 1) {
      expect((await exchange("00000000", ip)).status).toBe(400);
    }
    const limited = await exchange("00000000", ip);
    expect(limited.status).toBe(429);
    expect((await limited.json()).reason).toBe("too_many_attempts");
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
    // 다른 IP는 상관없다
    expect((await exchange("00000000")).status).toBe(400);
  });
});

describe("B3-18 1·2번: 토큰으로 그 계정의 장보기 목록·쿠팡 상품만, 토큰이 없으면 거절", () => {
  it("심바의 토큰은 심바의 목록을, 다른 사람의 목록은 보지 않는다", async () => {
    await test.insertWeekPlan({
      weekStart: NEXT_WEEK,
      status: "confirmed",
      days: WEEK,
    });
    const token = await linkExtension();
    const response = await shoppingList(token);
    expect(response.status).toBe(200);
    const { view } = await response.json();
    expect(view.list).not.toBeNull();

    // Y에게만 확정 식단이 있는 주: 심바의 토큰으로는 없음과 같다
    const y = await test.signUpApprovedUser("y@example.com");
    await test.copyRecipesTo(y.userId, "");
    await test.insertWeekPlan({
      userId: y.userId,
      weekStart: "2026-12-14",
      status: "confirmed",
      days: WEEK,
    });
    const other = await shoppingListRoute.GET(
      bearer("GET", "/api/weeks/2026-12-14/shopping-list", token),
      routeParams({ weekStart: "2026-12-14" }),
    );
    expect((await other.json()).view.list).toBeNull();
  });

  it("쿠팡 상품 저장·지우기도 토큰으로 된다", async () => {
    const token = await linkExtension();
    const { view } = await (
      await ingredientsRoute.GET(apiRequest("GET", "/api/ingredients"))
    ).json();
    const ingredientId = String(view[0].id);
    const saved = await coupangProductRoute.PUT(
      bearer("PUT", `/api/ingredients/${ingredientId}/coupang-product`, token, {
        url: "https://www.coupang.com/vp/products/1?itemId=2",
        unitAmount: 1,
      }),
      routeParams({ ingredientId }),
    );
    expect(saved.status).toBe(200);
    expect((await saved.json()).ok).toBe(true);
    const removed = await coupangProductRoute.DELETE(
      bearer(
        "DELETE",
        `/api/ingredients/${ingredientId}/coupang-product`,
        token,
      ),
      routeParams({ ingredientId }),
    );
    expect(removed.status).toBe(200);
  });

  it("없는·망가진 토큰은 401 unauthenticated", async () => {
    for (const token of ["x".repeat(43), "short"]) {
      const response = await shoppingList(token);
      expect(response.status).toBe(401);
      expect((await response.json()).reason).toBe("unauthenticated");
    }
  });

  it("확장 주소가 아닌 곳은 토큰을 받지 않는다 (설정은 401)", async () => {
    const token = await linkExtension();
    const response = await settingsRoute.GET(
      bearer("GET", "/api/settings", token),
    );
    expect(response.status).toBe(401);
  });
});

describe("B3-18 4번: 토큰이 끝나는 때", () => {
  it("확장 로그아웃 (DELETE /api/extension/token)", async () => {
    const token = await linkExtension();
    const out = await tokenRoute.DELETE(
      bearer("DELETE", "/api/extension/token", token),
    );
    expect(out.status).toBe(200);
    expect(await out.json()).toEqual({ ok: true });
    expect((await shoppingList(token)).status).toBe(401);
    // 다시 로그아웃하면 401
    expect(
      (await tokenRoute.DELETE(bearer("DELETE", "/api/extension/token", token)))
        .status,
    ).toBe(401);
  });

  it("90일 동안 쓰지 않음", async () => {
    const token = await linkExtension();
    await setExtensionTokenExpiry(
      test.db,
      test.userId,
      "token",
      new Date(Date.now() - 1),
    );
    expect((await shoppingList(token)).status).toBe(401);
  });

  it("쓰면 끝나는 시각이 지금 + 90일로 밀린다", async () => {
    const token = await linkExtension();
    await setExtensionTokenExpiry(
      test.db,
      test.userId,
      "token",
      new Date(Date.now() + 60_000),
    );
    expect((await shoppingList(token)).status).toBe(200);
    const [row] = await readExtensionTokenRows(test.db, test.userId);
    expect((row?.expiresAt.getTime() ?? 0) - Date.now()).toBeGreaterThan(
      89 * 24 * 60 * 60 * 1000,
    );
    expect(row?.lastUsedAt).not.toBeNull();
  });

  it("임시 비밀번호 발급(비밀번호 재설정)", async () => {
    const x = await test.signUpApprovedUser("x@example.com");
    await setAutoCart(test.db, x.userId, true);
    const { code } = await (await pairingCode({ cookie: x.cookie })).json();
    const { token } = await (await exchange(code)).json();
    expect((await shoppingList(token)).status).toBe(200);
    const issued = await temporaryPasswordRoute.POST(
      jsonRequest(
        "POST",
        `/api/admin/users/${x.userId}/temporary-password`,
        {},
      ),
      routeParams({ userId: x.userId }),
    );
    expect(issued.status).toBe(200);
    expect((await shoppingList(token)).status).toBe(401);
    expect(await readExtensionTokenRows(test.db, x.userId)).toEqual([]);
  });

  it("심바가 그 사람의 자동 담기를 끔 (결정 ④: 확장은 자동 담기가 켜진 사람만)", async () => {
    const x = await test.signUpApprovedUser("x3@example.com");
    await setAutoCart(test.db, x.userId, true);
    const { code } = await (await pairingCode({ cookie: x.cookie })).json();
    const { token } = await (await exchange(code)).json();
    // 다른 사람(심바)의 토큰은 그대로여야 한다
    const own = await linkExtension();
    const setFeatures = (body: unknown) =>
      featuresRoute.PUT(
        jsonRequest("PUT", `/api/admin/users/${x.userId}/features`, body),
        routeParams({ userId: x.userId }),
      );
    // AI만 바꾸면 토큰은 그대로다
    expect((await setFeatures({ aiEnabled: true })).status).toBe(200);
    expect((await shoppingList(token)).status).toBe(200);
    expect((await setFeatures({ autoCartEnabled: false })).status).toBe(200);
    expect((await shoppingList(token)).status).toBe(401);
    expect(await readExtensionTokenRows(test.db, x.userId)).toEqual([]);
    expect((await shoppingList(own)).status).toBe(200);
  });

  it("계정 삭제", async () => {
    const x = await test.signUpApprovedUser("x2@example.com");
    await setAutoCart(test.db, x.userId, true);
    const { code } = await (await pairingCode({ cookie: x.cookie })).json();
    const { token } = await (await exchange(code)).json();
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
    expect((await shoppingList(token)).status).toBe(401);
  });
});
