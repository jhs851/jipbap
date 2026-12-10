import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  makeAdmin,
  readCoupangProductRow,
  readUserRow,
  setAutoCart,
} from "../../../data/testing/account-rows.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../data/testing/route-test-database.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../_shared/testing/route-request.ts";

// 라-4 B3-53 PC 확장 연결·토큰 지우기 (decisions 390행 ②·394행 ①·403행, docs/api-v3.md 10.2).
// B3-18(PC 연결)·B3-49(Safari 연결) 테스트를 "거절" 테스트로 바꿨다 — 연결 코드·토큰 주소와 확장 토큰 표가 없어졌다.
// 옛 PC 확장(쿠키 없이 Bearer)과 옛 앱 빌드 8 이하(세션으로 연결 코드 받기)가 새 서버를 부를 때 받는 응답을 본다.
// 연결 코드·토큰 주소는 route.ts가 없어 Next가 모든 주소 잡기([...path])로 보낸다. 그 경로 맞추기 자체는
// session-required.b3-02.test.ts(route.ts 목록)와 빌드한 서버 확인(api-v3 10.2 "옛 부르는 쪽")이 본다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const catchAllRoute = await import("../[...path]/route.ts");
const shoppingListRoute = await import(
  "../weeks/[weekStart]/shopping-list/route.ts"
);
const coupangProductRoute = await import(
  "../ingredients/[ingredientId]/coupang-product/route.ts"
);
const ingredientsRoute = await import("../ingredients/route.ts");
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
/** 옛 PC 확장이 가진 토큰 모양 (base64url 32바이트 = 43자). 서버에는 이제 이런 토큰이 없다. */
const OLD_PC_TOKEN = "q".repeat(43);

const test = setUpRouteTestDatabase({ today: "2026-12-02" });

beforeEach(async () => {
  // test.userId = 심바 역할 (관리자, 자동 담기 켜짐)
  await makeAdmin(test.db, test.userId);
  await setAutoCart(test.db, test.userId, true);
});

/** 옛 PC 확장처럼 쿠키 없이 Bearer만 싣는 요청. */
function bearer(method: string, path: string, body?: unknown) {
  return new Request(`http://localhost${path}`, {
    method,
    headers: {
      authorization: `Bearer ${OLD_PC_TOKEN}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function expectUnknownEndpoint(response: Response) {
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({
    ok: false,
    reason: "unknown_endpoint",
  });
}

async function firstIngredientId(): Promise<string> {
  const { view } = await (
    await ingredientsRoute.GET(apiRequest("GET", "/api/ingredients"))
  ).json();
  return String(view[0].id);
}

describe("B3-53 0·5번: 확장 토큰을 쓰는 서버 코드가 없다 (표가 없어진 것은 db/extension-tokens-drop.b3-53.test.ts)", () => {
  it("서버 코드(app·data·domain, 테스트 제외)에 확장 토큰 표·연결 주소·client 값을 쓰는 곳이 없다", () => {
    const root = join(import.meta.dirname, "../../..");
    const pattern =
      /extension_tokens|extensionTokens|pairing-code|extension\/token\b|EXTENSION_CLIENTS|client: "(pc|safari)"/;
    const found: string[] = [];
    function walk(dir: string) {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) {
          if (name !== "testing") walk(path);
          continue;
        }
        if (!/\.tsx?$/.test(name) || /\.test\.tsx?$/.test(name)) continue;
        const lines = readFileSync(path, "utf8").split("\n");
        lines.forEach((line, index) => {
          // 주석은 지운 내력을 적는다. 코드 줄만 본다.
          if (/^\s*(\/\/|\*|\/\*\*)/.test(line)) return;
          if (pattern.test(line)) {
            found.push(`${relative(root, path)}:${index + 1}`);
          }
        });
      }
    }
    for (const dir of ["app", "data", "domain"]) walk(join(root, dir));
    expect(found).toEqual([]);
  });
});

describe("B3-53 1·2번: 연결 코드 받기·토큰 바꾸기·확장 로그아웃은 거절되고 줄이 생기지 않는다", () => {
  // 본문(PC `{ client: "pc" }`, 옛 앱 빌드 7·8의 `{}`, Safari `{ client: "safari" }` — 0번으로 Safari도 거절)과
  // 상관없이 같은 응답이다: 주소 자체가 없다. 줄이 생길 표도 없다(위 0·5번).
  it.each([
    ["POST", "/api/extension/pairing-code"],
    ["POST", "/api/extension/token"],
    ["DELETE", "/api/extension/token"],
  ] as const)("%s %s → 404 unknown_endpoint", async (method, _path) => {
    await expectUnknownEndpoint(await catchAllRoute[method]());
  });
});

describe("B3-53 3번: 삭제 전에 있던 PC 토큰으로 부르면 로그인 안 됨(401)이다", () => {
  it("장보기 읽기 → 401 unauthenticated (심바에게 확정 식단이 있어도)", async () => {
    await test.insertWeekPlan({
      weekStart: WEEK_START,
      status: "confirmed",
      days: WEEK,
    });
    const response = await shoppingListRoute.GET(
      bearer("GET", `/api/weeks/${WEEK_START}/shopping-list`),
      routeParams({ weekStart: WEEK_START }),
    );
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "unauthenticated",
    });
  });

  it("쿠팡 상품 저장·지우기 → 401이고 줄이 생기지 않는다", async () => {
    const ingredientId = await firstIngredientId();
    const path = `/api/ingredients/${ingredientId}/coupang-product`;
    const saved = await coupangProductRoute.PUT(
      bearer("PUT", path, {
        url: "https://www.coupang.com/vp/products/1?itemId=2",
        unitAmount: 1,
      }),
      routeParams({ ingredientId }),
    );
    expect(saved.status).toBe(401);
    expect(
      await readCoupangProductRow(test.db, Number(ingredientId)),
    ).toBeUndefined();
    const removed = await coupangProductRoute.DELETE(
      bearer("DELETE", path),
      routeParams({ ingredientId }),
    );
    expect(removed.status).toBe(401);
  });

  it("같은 사람의 앱(세션 쿠키)은 그대로 된다: 장보기·쿠팡 상품 저장", async () => {
    await test.insertWeekPlan({
      weekStart: WEEK_START,
      status: "confirmed",
      days: WEEK,
    });
    const list = await shoppingListRoute.GET(
      apiRequest("GET", `/api/weeks/${WEEK_START}/shopping-list`),
      routeParams({ weekStart: WEEK_START }),
    );
    expect(list.status).toBe(200);
    expect((await list.json()).view.list).not.toBeNull();
    const ingredientId = await firstIngredientId();
    const saved = await coupangProductRoute.PUT(
      jsonRequest("PUT", `/api/ingredients/${ingredientId}/coupang-product`, {
        url: "https://www.coupang.com/vp/products/1?itemId=2",
        unitAmount: 1,
      }),
      routeParams({ ingredientId }),
    );
    expect((await saved.json()).ok).toBe(true);
  });
});

describe("B3-53 4번: 심바가 승인 화면에서 자동 담기를 끄고 켜도 확장 줄을 찾는 처리가 없다", () => {
  it("끔 → 200, 그 사람의 앱 장보기는 off. 다시 켜면 off가 아니다 (동의 줄이 남는 것은 B3-50 4번)", async () => {
    const y = await test.signUpApprovedUser("b3-53-y@example.com");
    await setAutoCart(test.db, y.userId, true);

    const setFeatures = (autoCartEnabled: boolean) =>
      featuresRoute.PUT(
        jsonRequest("PUT", `/api/admin/users/${y.userId}/features`, {
          autoCartEnabled,
        }),
        routeParams({ userId: y.userId }),
      );
    const appAutoCart = async () =>
      (
        await (
          await shoppingListRoute.GET(
            apiRequest("GET", `/api/weeks/${WEEK_START}/shopping-list`, {
              cookie: y.cookie,
            }),
            routeParams({ weekStart: WEEK_START }),
          )
        ).json()
      ).autoCart.state;

    expect((await setFeatures(false)).status).toBe(200);
    expect((await readUserRow(test.db, y.userId))?.autoCartEnabled).toBe(false);
    expect(await appAutoCart()).toBe("off");

    expect((await setFeatures(true)).status).toBe(200);
    expect(await appAutoCart()).not.toBe("off");
  });
});
