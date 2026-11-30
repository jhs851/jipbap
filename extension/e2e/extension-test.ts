import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  type BrowserContext,
  test as base,
  chromium,
  type Route,
  type Worker,
} from "@playwright/test";

/**
 * 확장을 띄운 Chromium과 가짜 쿠팡 페이지 (Playwright "Chrome extensions" 안내의 고정 장치 모양, Q-EXT7 가의 (2)).
 *
 * - 정식 Chrome은 Chrome 137부터 --load-extension을 막아 Playwright가 받은 Chromium(`channel: "chromium"`)을 쓴다.
 * - `https://www.coupang.com/**` 요청은 전부 e2e/fixtures/의 가짜 페이지로 돌려준다. **진짜 쿠팡에 닿는 요청은 없다.**
 *   가짜 페이지는 엄한 CSP(`default-src 'self'`)를 단다: 그림자 DOM 스타일이 그래도 먹는지 (stack-v2 E.8 확인 실험과 같은 조건).
 * - 주소 `/np/e2e-removes-unknown`은 끼워 넣은 목록을 계속 지우는 페이지다 (F2-28 6번 재현).
 * - `/vp/products/…`는 쿠팡 PC 상품 화면의 수량 칸 구조(처음 값 3)를 따른 페이지다. 다만 777은 수량 칸이 없고, 404는 첫 화면으로 넘긴다.
 */
const EXTENSION_DIR = fileURLToPath(
  new URL("../.output/chrome-mv3-e2e", import.meta.url),
);

function fixture(name: string): string {
  return readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
}

export const API_BASE_URL = "http://127.0.0.1:3100";
export const REMOVES_UNKNOWN_PATH = "/np/e2e-removes-unknown";
/** 수량 칸이 없는 상품 화면 (품절·로그아웃·쿠팡 화면 바뀜 흉내) */
export const PRODUCT_WITHOUT_QUANTITY_PATH = "/vp/products/777";
/** 쿠팡이 첫 화면으로 넘기는 상품 (상품이 내려감 흉내) */
export const PRODUCT_GONE_PATH = "/vp/products/404";

type Fixtures = { context: BrowserContext; serviceWorker: Worker };

export const test = base.extend<Fixtures>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright 고정 장치의 모양
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      viewport: { width: 1280, height: 800 },
      locale: "ko-KR",
      timezoneId: "Asia/Seoul",
      args: [
        `--disable-extensions-except=${EXTENSION_DIR}`,
        `--load-extension=${EXTENSION_DIR}`,
      ],
    });
    // 장바구니(cart.coupang.com)도 가짜 페이지로 돌려준다. 로그인·결제 호스트는 목록이 붙지 않으므로 쓰지 않는다
    const coupangHandler = (route: Route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname.startsWith("/__jipbap-e2e/")) {
        return route.fulfill({
          contentType: "text/javascript",
          body: fixture(pathname.slice("/__jipbap-e2e/".length)),
        });
      }
      if (pathname === PRODUCT_GONE_PATH) {
        return route.fulfill({
          status: 302,
          headers: { Location: "https://www.coupang.com/" },
        });
      }
      const page =
        pathname === REMOVES_UNKNOWN_PATH
          ? "coupang-removes-unknown.html"
          : pathname.startsWith("/vp/products/") &&
              pathname !== PRODUCT_WITHOUT_QUANTITY_PATH
            ? "coupang-product-page.html"
            : "coupang-page.html";
      return route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        headers: { "Content-Security-Policy": "default-src 'self'" },
        body: fixture(page),
      });
    };
    await context.route("https://www.coupang.com/**", coupangHandler);
    await context.route("https://cart.coupang.com/**", coupangHandler);
    await use(context);
    await context.close();
  },
  serviceWorker: async ({ context }, use) => {
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    await use(worker);
  },
});

export const expect = test.expect;
