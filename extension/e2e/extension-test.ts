import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  type BrowserContext,
  test as base,
  chromium,
  type Worker,
} from "@playwright/test";

/**
 * 확장을 띄운 Chromium과 가짜 쿠팡 페이지 (Playwright "Chrome extensions" 안내의 고정 장치 모양, Q-EXT7 가의 (2)).
 *
 * - 정식 Chrome은 Chrome 137부터 --load-extension을 막아 Playwright가 받은 Chromium(`channel: "chromium"`)을 쓴다.
 * - `https://www.coupang.com/**` 요청은 전부 e2e/fixtures/의 가짜 페이지로 돌려준다. **진짜 쿠팡에 닿는 요청은 없다.**
 *   가짜 페이지는 엄한 CSP(`default-src 'self'`)를 단다: 그림자 DOM 스타일이 그래도 먹는지 (stack-v2 E.8 확인 실험과 같은 조건).
 * - 주소 `/np/e2e-removes-unknown`은 끼워 넣은 목록을 계속 지우는 페이지다 (F2-28 6번 재현).
 */
const EXTENSION_DIR = fileURLToPath(
  new URL("../.output/chrome-mv3-e2e", import.meta.url),
);

function fixture(name: string): string {
  return readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
}

export const API_BASE_URL = "http://127.0.0.1:3100";
export const REMOVES_UNKNOWN_PATH = "/np/e2e-removes-unknown";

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
    await context.route("https://www.coupang.com/**", (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/__jipbap-e2e/remove-unknown.js") {
        return route.fulfill({
          contentType: "text/javascript",
          body: fixture("remove-unknown.js"),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        headers: { "Content-Security-Policy": "default-src 'self'" },
        body: fixture(
          pathname === REMOVES_UNKNOWN_PATH
            ? "coupang-removes-unknown.html"
            : "coupang-page.html",
        ),
      });
    });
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
