import { readFileSync } from "node:fs";
import {
  type BrowserContext,
  expect,
  type Page,
  type Request,
  test,
} from "@playwright/test";
import {
  type ItemEnd,
  itemResultOf,
  stopReasonOf,
} from "../../../mobile/src/coupang-webview/cart-run-model.ts";
import { CART_INJECT_SOURCE } from "../../../mobile/src/coupang-webview/generated/cart-inject.ts";
import { SAVE_INJECT_SOURCE } from "../../../mobile/src/coupang-webview/generated/save-inject.ts";
import { decideNavigation } from "../../../mobile/src/coupang-webview/navigation-decision.ts";
import {
  acceptPageMessage,
  type MessageSource,
} from "../../../mobile/src/coupang-webview/page-message.ts";
import type { MobileCartItem } from "../../src/mobile-cart/mobile-cart-step.ts";
import type {
  AppCommand,
  PageMessage,
} from "../../src/webview/webview-messages.ts";

/**
 * F3-46 8번 ㉯ (공통 사실 10, decisions 396·399행): **앱에 커밋한 주입 파일 그대로**를 가짜 쿠팡 페이지에 넣는다.
 *
 * 라이브러리(react-native-webview 14.0.1, stack-v2 E.15.2)의 움직임을 흉내 낸다:
 * - 메인 프레임 문서 시작에 `window.ReactNativeWebView.postMessage` 통로를 둔다(라이브러리의 postMessage 스크립트).
 *   보낸 프레임 주소를 함께 넘긴다(`message.frameInfo.request.URL`).
 * - `injectedJavaScript`처럼 **모든 메인 프레임 문서**의 끝(DOMContentLoaded)에 주입 파일을 돌린다. iframe에는 넣지 않는다.
 * - 앱 → 페이지 명령은 라이브러리 `postMessage`와 같이 `window.dispatchEvent(new MessageEvent('message', {data}))`.
 * - 앱 쪽 받기는 앱 코드(`mobile/src/coupang-webview/page-message.ts`)를 그대로 부른다.
 * 실제 쿠팡은 열지 않는다 — `*.coupang.com` 요청은 전부 가짜 페이지로 돌려준다.
 */

const mobileFixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const pcFixture = (name: string) =>
  readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8");

// 스크립트는 같은 출처만(eval·인라인 스크립트 없음). 가짜 페이지의 인라인 style은 허락한다 — 막으면 보이는 칸을 고를 배치가 없다
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'";

const LOGIN_PAGE = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>쿠팡 로그인 (가짜)</title></head>
<body><form id="login"><input id="login-email-input" name="email" type="email" value="simba@example.com">
<input id="login-password-input" name="password" type="password" value="secret-pw">
<button type="submit">로그인</button></form></body></html>`;
const CART_PAGE = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>장바구니 (가짜)</title></head>
<body><div class="cart-item"><span class="name">등심 200g</span><input class="quantity" value="2"></div>
<button>구매하기</button></body></html>`;
const CHECKOUT_PAGE = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>주문·결제 (가짜)</title></head>
<body><input name="address" value="서울시 어딘가"><input name="cardNumber" value="1234-5678-0000-0000">
<button>결제하기</button></body></html>`;
// 10-1 1번처럼 상품 화면 주소로 열렸지만 수량 칸·담기 버튼이 없는 화면(접근 막힘 모양). 낱말은 보지 않는다 — 칸·버튼이 없다는 것만
const NO_CART_PARTS_PAGE = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>Access Denied</title></head>
<body><h1>Access Denied</h1><p>You don't have permission to access this page.</p></body></html>`;
const SEARCH_PAGE = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>검색 (가짜)</title></head>
<body><a id="go" href="/vp/products/7006">상품</a>
<button id="open" type="button">새 창으로 상품</button>
<button id="openOut" type="button">새 창으로 쿠팡 밖</button>
<button id="push" type="button">주소만 바꾸기</button>
<script src="/__jipbap-webview-e2e/search.js"></script></body></html>`;
// 실제 쿠팡은 검색 결과를 누르면 window.open(새 창 요청)을 보낸다(12-10 시험 앱 1의 실제 기록). pushState는 미확인 경로의 흉내
const SEARCH_JS = `document.getElementById("open").addEventListener("click", () => {
  window.open("/vp/products/7006?q=a&sourceType=search", "_blank");
});
document.getElementById("openOut").addEventListener("click", () => {
  window.open("https://evil.example/y", "_blank");
});
document.getElementById("push").addEventListener("click", () => {
  history.pushState({}, "", "/vp/products/7006?from=push");
  document.title = "상품 (주소만 바뀜)";
});`;

type Received = { data: string; frameUrl: string };

type Harness = {
  received: Received[];
  /** 앱이 받는 메시지 (앱 코드 acceptPageMessage를 지난 것) */
  accepted: (source: MessageSource) => PageMessage[];
};

/** 라이브러리 흉내 + 우리 코드가 닿는 곳 감시 (주입 파일을 돌리는 동안만 센다) */
async function installWebView(
  context: BrowserContext,
  source: string,
): Promise<Harness> {
  const received: Received[] = [];
  await context.exposeBinding("__rnPost", ({ frame }, data: string) => {
    received.push({ data, frameUrl: frame.url() });
  });
  await context.addInitScript(() => {
    if (window.top !== window) return; // 메인 프레임만 (injectedJavaScriptForMainFrameOnly 기본)
    const w = window as unknown as Record<string, unknown>;
    w.ReactNativeWebView = {
      postMessage: (data: unknown) =>
        (w.__rnPost as (d: string) => void)(String(data)),
    };
    const touches: string[] = [];
    w.__touches = touches;
    let ours = false;
    w.__setOurs = (value: boolean) => {
      ours = value;
    };
    const spy = (owner: object, key: string, label: string) => {
      const descriptor = Object.getOwnPropertyDescriptor(owner, key);
      if (descriptor === undefined) return;
      if (typeof descriptor.value === "function") {
        const original = descriptor.value as (...args: unknown[]) => unknown;
        Object.defineProperty(owner, key, {
          ...descriptor,
          value(this: unknown, ...args: unknown[]) {
            if (ours) touches.push(label);
            return original.apply(this, args);
          },
        });
      } else if (descriptor.get) {
        const getter = descriptor.get;
        Object.defineProperty(owner, key, {
          ...descriptor,
          get(this: unknown) {
            if (ours) touches.push(label);
            return getter.call(this);
          },
        });
      }
    };
    for (const key of [
      "querySelector",
      "querySelectorAll",
      "getElementById",
      "getElementsByTagName",
      "getElementsByClassName",
      "getElementsByName",
    ]) {
      spy(Document.prototype, key, `document.${key}`);
      spy(Element.prototype, key, `element.${key}`);
    }
    spy(Document.prototype, "cookie", "document.cookie");
    spy(Document.prototype, "forms", "document.forms");
    spy(Document.prototype, "body", "document.body");
    spy(Document.prototype, "title", "document.title");
    spy(Node.prototype, "textContent", "node.textContent");
    spy(HTMLElement.prototype, "innerText", "element.innerText");
    spy(HTMLInputElement.prototype, "value", "input.value");
    spy(HTMLElement.prototype, "click", "element.click");
    spy(EventTarget.prototype, "dispatchEvent", "dispatchEvent");
    spy(EventTarget.prototype, "addEventListener", "addEventListener");
    spy(Storage.prototype, "getItem", "storage.getItem");
    spy(Storage.prototype, "setItem", "storage.setItem");
    spy(window, "fetch", "fetch");
  });
  // 라이브러리의 injectedJavaScript와 같이 메인 프레임 문서 끝에 한 번, 같은 글자를 그대로 넣는다
  // (eval·new Function을 쓰면 CSP가 막으므로 글자 자체를 초기 스크립트에 넣는다)
  await context.addInitScript({
    content: `if (window.top === window) document.addEventListener("DOMContentLoaded", () => {
  window.__setOurs(true);
  try {
${source}
  } finally {
    window.__setOurs(false);
  }
});`,
  });
  return {
    received,
    accepted: (messageSource) =>
      received.flatMap(({ data, frameUrl }) => {
        const message = acceptPageMessage(
          { data, url: frameUrl },
          messageSource,
        );
        return message === null ? [] : [message];
      }),
  };
}

async function routeCoupang(
  context: BrowserContext,
  pcCart: string[] = [],
): Promise<void> {
  await context.route(/^https:\/\/[^/]*coupang\.com(\.|\/|:|$)/, (route) => {
    const url = new URL(route.request().url());
    const html = (body: string, headers: Record<string, string> = {}) =>
      route.fulfill({
        contentType: "text/html; charset=utf-8",
        headers,
        body,
      });
    const js = (body: string) =>
      route.fulfill({ contentType: "text/javascript", body });
    if (url.pathname === "/__jipbap-mobile-e2e/mobile-product.js") {
      return js(mobileFixture("mobile-product.js"));
    }
    if (url.pathname === "/__jipbap-webview-e2e/search.js")
      return js(SEARCH_JS);
    if (url.pathname.startsWith("/__jipbap-e2e/cart")) {
      pcCart.push(url.search);
      return route.fulfill({ status: 204 });
    }
    if (url.pathname.startsWith("/__jipbap-e2e/")) {
      return js(pcFixture(url.pathname.split("/").pop() ?? ""));
    }
    if (url.hostname === "login.coupang.com") return html(LOGIN_PAGE);
    if (url.hostname === "cart.coupang.com") return html(CART_PAGE);
    if (url.hostname === "checkout.coupang.com") return html(CHECKOUT_PAGE);
    if (url.pathname.startsWith("/np/search")) return html(SEARCH_PAGE);
    if (url.pathname === "/vp/products/8403") return html(NO_CART_PARTS_PAGE);
    if (/^\/vp\/products\/90\d\d$/.test(url.pathname)) {
      return html(pcFixture("coupang-product-page.html"), {
        "Content-Security-Policy": CSP,
      });
    }
    if (url.pathname.startsWith("/vp/products/")) {
      return html(mobileFixture("mobile-product.html"), {
        "Content-Security-Policy": CSP,
      });
    }
    return html(pcFixture("coupang-page.html"));
  });
}

/**
 * 라이브러리 14.0.1 iOS의 새 창 요청 처리 흉내(`onOpenWindow`를 주지 않은 경우, RNCWebViewImpl.m createWebViewWithConfiguration):
 * 새 창은 만들지 않고 같은 웹뷰에 그 주소를 싣는다 — 그 이동은 앱의 판정 표를 거친다.
 * Playwright는 팝업을 만들므로, 팝업 주소를 받아 닫고 판정이 허락할 때만 같은 페이지로 연다. 막힌 주소를 기록한다.
 */
async function emulateOpenWindow(
  context: BrowserContext,
  page: Page,
): Promise<{ cancelled: string[] }> {
  const cancelled: string[] = [];
  // 팝업은 아무것도 싣지 않는다(새 웹뷰가 없는 라이브러리와 같게, 쿠팡 밖 주소에 닿지도 않게). 팝업 문서 요청의 주소를 받아 같은 페이지에서 판정한다
  await context.route("**/*", async (route) => {
    const request = route.request();
    if (fromPage(request, page)) return route.fallback();
    await route.abort();
    if (!request.isNavigationRequest()) return;
    const url = request.url();
    if (decideNavigation({ url, isTopFrame: true }).kind === "allow") {
      await page.goto(url);
    } else {
      cancelled.push(url);
    }
  });
  page.on("popup", (popup) => void popup.close());
  return { cancelled };
}

/** 팝업의 첫 요청은 프레임이 생기기 전이라 frame()이 던진다 — 그것도 팝업 것이다 */
function fromPage(request: Request, page: Page): boolean {
  try {
    return request.frame().page() === page;
  } catch {
    return false;
  }
}

/** 앱 → 페이지 명령 (라이브러리 postMessage와 같은 글) */
async function sendCommand(page: Page, command: AppCommand): Promise<void> {
  await page.evaluate((data) => {
    window.dispatchEvent(new MessageEvent("message", { data }));
  }, JSON.stringify(command));
}

const touchesOf = (page: Page) =>
  page.evaluate(() => (window as unknown as { __touches: string[] }).__touches);

const WIDTHS = [
  { name: "접은 화면 466", width: 466, height: 678 },
  { name: "편 화면 951", width: 951, height: 669 },
] as const;

const tofu = (count: number): MobileCartItem => ({
  count,
  cartUnit: "모",
  itemUnit: "모",
  unitAmount: 1,
  savedName: null,
});

/** 앱이 하는 한 품목: 준비를 기다려 cart-run, 묶음으로 화면이 새로 읽히면 resume으로 다시, 결과를 받는다 */
async function cartOneItem(
  page: Page,
  harness: Harness,
  productId: string,
  item: MobileCartItem,
): Promise<PageMessage> {
  const source = { kind: "cart", productId } as const;
  const runId = `run-${productId}`;
  let served = 0;
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const messages = harness.accepted(source);
    const done = messages.find(
      (message) =>
        (message.kind === "cart-outcome" || message.kind === "cart-error") &&
        message.runId === runId,
    );
    if (done) return done;
    const readies = messages.filter((message) => message.kind === "cart-ready");
    if (readies.length > served) {
      served = readies.length;
      const resumes = messages.filter(
        (message) => message.kind === "cart-resume",
      );
      const last = resumes.at(-1);
      await sendCommand(page, {
        v: 1,
        cmd: "cart-run",
        runId,
        item,
        resume: served > 1 && last?.kind === "cart-resume" ? last.resume : null,
      });
    }
    await page.waitForTimeout(100);
  }
  throw new Error("한 품목 30초 넘김");
}

for (const viewport of WIDTHS) {
  test.describe(`F3-46 8번 ㉯ 담기 주입 파일 — ${viewport.name}`, () => {
    test.use({
      viewport: { width: viewport.width, height: viewport.height },
    });

    test("모바일 가짜 상품(CSP: 스크립트는 같은 출처만): 준비 → 명령 → 보이는 칸에 3 → 담음", async ({
      page,
      context,
    }) => {
      await routeCoupang(context);
      const harness = await installWebView(context, CART_INJECT_SOURCE);
      await page.goto("https://www.coupang.com/vp/products/7006");
      const outcome = await cartOneItem(page, harness, "7006", {
        count: 3,
        cartUnit: "개",
        itemUnit: null,
        unitAmount: null,
        savedName: null,
      });
      expect(outcome).toEqual({
        v: 1,
        kind: "cart-outcome",
        runId: "run-7006",
        outcome: {
          kind: "done",
          openedName: "가짜 상품 7006",
          parts: [{ size: null, count: 3, bundle: null, result: "added" }],
          sizeNotChosen: false,
          notTried: [],
        },
        plan: [],
        sizeNames: [],
        noCartParts: false,
      });
      expect(await page.evaluate(() => window.__cart)).toEqual([
        { product: "7006", quantity: "3", tab: "", option: "" },
      ]);
      // 앱이 버린 메시지 없음 (모두 상품 화면 프레임에서 왔고 모양이 맞다)
      expect(harness.received).toHaveLength(
        harness.accepted({ kind: "cart", productId: "7006" }).length,
      );
    });

    test("모바일 가짜 상품: 크기 탭(계산 예 가 — 200g × 5 → 1kg 1개)", async ({
      page,
      context,
    }) => {
      await routeCoupang(context);
      const harness = await installWebView(context, CART_INJECT_SOURCE);
      await page.goto("https://www.coupang.com/vp/products/7001");
      const outcome = await cartOneItem(page, harness, "7001", {
        count: 5,
        cartUnit: "개",
        itemUnit: "g",
        unitAmount: 200,
        savedName: null,
      });
      expect(outcome).toMatchObject({
        kind: "cart-outcome",
        outcome: {
          kind: "done",
          parts: [{ size: 1000, count: 1, result: "added" }],
        },
        // 결과 목록은 쿠팡 탭 이름 그대로 적는다 (design-v2 20.15 "담은 모양")
        plan: [{ size: 1000, count: 1 }],
        sizeNames: [{ size: 1000, name: "1kg" }],
        noCartParts: false,
      });
      expect(await page.evaluate(() => window.__cart)).toEqual([
        { product: "7001", quantity: "1", tab: "1kg", option: "1개" },
      ]);
    });

    test("모바일 가짜 상품: 묶음 옵션(계산 예 카 — 옵션 '1모'·'2모', 두부 4 → 2모 × 2)", async ({
      page,
      context,
    }) => {
      await routeCoupang(context);
      const harness = await installWebView(context, CART_INJECT_SOURCE);
      await page.goto("https://www.coupang.com/vp/products/7017");
      const outcome = await cartOneItem(page, harness, "7017", tofu(4));
      expect(outcome).toMatchObject({
        kind: "cart-outcome",
        outcome: {
          kind: "done",
          parts: [
            {
              count: 4,
              bundle: { size: 2, unit: "모" },
              result: "added",
            },
          ],
        },
      });
      expect(await page.evaluate(() => window.__cart)).toEqual([
        { product: "7017", quantity: "2", tab: "", option: "2모" },
      ]);
    });

    test("모바일 가짜 상품: 묶음 섞어 담기(2026-12-11) — '1모'·'2모'·'3모'에서 두부 4 → 3모 × 1 + 1모 × 1, 묶음을 누른 뒤 이어 가기도 같은 차례", async ({
      page,
      context,
    }) => {
      await routeCoupang(context);
      const harness = await installWebView(context, CART_INJECT_SOURCE);
      await page.goto("https://www.coupang.com/vp/products/7010");
      const outcome = await cartOneItem(page, harness, "7010", tofu(4));
      expect(outcome).toMatchObject({
        kind: "cart-outcome",
        outcome: {
          kind: "done",
          parts: [
            { count: 3, bundle: { size: 3, unit: "모" }, result: "added" },
            { count: 1, bundle: null, result: "added" },
          ],
        },
      });
      expect(await page.evaluate(() => window.__cart)).toEqual([
        { product: "7010", quantity: "1", tab: "", option: "3모" },
        { product: "7010", quantity: "1", tab: "", option: "1모" },
      ]);
    });

    test("F3-48 13번 계산 예 자: 계란 15구 × 2 → 30구 1개, 결과 이름은 탭 이름", async ({
      page,
      context,
    }) => {
      await routeCoupang(context);
      const harness = await installWebView(context, CART_INJECT_SOURCE);
      await page.goto("https://www.coupang.com/vp/products/7005");
      const outcome = await cartOneItem(page, harness, "7005", {
        count: 2,
        cartUnit: "개",
        itemUnit: "개",
        unitAmount: 15,
        savedName: null,
      });
      expect(outcome).toMatchObject({
        kind: "cart-outcome",
        outcome: { kind: "done", parts: [{ size: 30, result: "added" }] },
        plan: [{ size: 30, count: 1 }],
        sizeNames: [{ size: 30, name: "30구" }],
        noCartParts: false,
      });
      expect(await page.evaluate(() => window.__cart)).toEqual([
        { product: "7005", quantity: "1", tab: "30구", option: "" },
      ]);
    });

    test("F3-62 1·6번: 옵션 표 크기 줄(1271064981 모양) 계란 15구 × 3 → 30구 1개 + 15구 1개, 결과 이름은 줄의 곱하기 앞 글자", async ({
      page,
      context,
    }) => {
      await routeCoupang(context);
      const harness = await installWebView(context, CART_INJECT_SOURCE);
      await page.goto("https://www.coupang.com/vp/products/7011");
      const outcome = await cartOneItem(page, harness, "7011", {
        count: 3,
        cartUnit: "개",
        itemUnit: "개",
        unitAmount: 15,
        savedName: null,
      });
      expect(outcome).toMatchObject({
        kind: "cart-outcome",
        outcome: {
          kind: "done",
          parts: [
            { size: 30, count: 1, bundle: null, result: "added" },
            { size: 15, count: 1, bundle: null, result: "added" },
          ],
          sizeNotChosen: false,
        },
        plan: [
          { size: 30, count: 1 },
          { size: 15, count: 1 },
        ],
        sizeNames: [
          { size: 30, name: "30구" },
          { size: 15, name: "15구" },
        ],
        noCartParts: false,
      });
      expect(await page.evaluate(() => window.__cart)).toEqual([
        { product: "7011", quantity: "1", tab: "", option: "30구 × 1개" },
        { product: "7011", quantity: "1", tab: "", option: "15구 × 1개" },
      ]);
      expect(await page.evaluate(() => window.__marks)).toMatchObject({
        tabPresses: 0,
        optionPresses: 2,
        bannerCloses: 0,
        buyNow: 0,
        qty: 0,
      });
    });

    test("F3-48 13번 계산 예 하: 1kg 담은 뒤 200g 탭이 안 바뀜 → 그 자리에서 멈춤, 계획·탭 이름이 함께 온다", async ({
      page,
      context,
    }) => {
      await routeCoupang(context);
      const harness = await installWebView(context, CART_INJECT_SOURCE);
      await page.goto("https://www.coupang.com/vp/products/7007");
      const outcome = await cartOneItem(page, harness, "7007", {
        count: 6,
        cartUnit: "개",
        itemUnit: "g",
        unitAmount: 200,
        savedName: null,
      });
      expect(outcome).toMatchObject({
        kind: "cart-outcome",
        outcome: {
          kind: "done",
          parts: [
            { size: 1000, count: 1, result: "added" },
            { size: 200, count: 1, result: "size_not_selected" },
          ],
        },
        plan: [
          { size: 1000, count: 1 },
          { size: 200, count: 1 },
        ],
        sizeNames: [
          { size: 1000, name: "1kg" },
          { size: 200, name: "200g" },
        ],
        noCartParts: false,
      });
      expect(await page.evaluate(() => window.__cart)).toEqual([
        { product: "7007", quantity: "1", tab: "1kg", option: "1개" },
      ]);
    });

    test("F3-50 2번: 저장한 이름과 다른 상품이 열리면 아무것도 누르지 않고 열린 이름을 앱에 보낸다", async ({
      page,
      context,
    }) => {
      await routeCoupang(context);
      const harness = await installWebView(context, CART_INJECT_SOURCE);
      await page.goto(
        `https://www.coupang.com/vp/products/7001?name=${encodeURIComponent("아크릴 호실 문패")}`,
      );
      const outcome = await cartOneItem(page, harness, "7001", {
        count: 5,
        cartUnit: "개",
        itemUnit: "g",
        unitAmount: 200,
        savedName: "돼지 목살 구이용 500g",
      });
      expect(outcome).toMatchObject({
        kind: "cart-outcome",
        outcome: { kind: "other_product", openedName: "아크릴 호실 문패" },
        noCartParts: false,
      });
      expect(await page.evaluate(() => window.__cart)).toEqual([]);
      expect(await page.evaluate(() => window.__marks.tabPresses)).toBe(0);
    });

    test("F3-48 7번: 수량 칸·담기 버튼이 없는 상품 주소 화면 → noCartParts true, 담지 않음", async ({
      page,
      context,
    }) => {
      await routeCoupang(context);
      const harness = await installWebView(context, CART_INJECT_SOURCE);
      await page.goto("https://www.coupang.com/vp/products/8403");
      const outcome = await cartOneItem(page, harness, "8403", tofu(2));
      expect(outcome).toMatchObject({
        kind: "cart-outcome",
        noCartParts: true,
      });
      expect(JSON.stringify(outcome)).not.toContain('"added"');
    });

    test("품절(E.15.18 (바)): 품절 화면은 아무것도 누르지 않고 sold_out → 앱은 회를 멈추지 않고 다음 품목을 담는다", async ({
      page,
      context,
    }) => {
      await routeCoupang(context);
      const harness = await installWebView(context, CART_INJECT_SOURCE);
      // 첫 품목: 품절 (수량 칸·담기·구매 없이 "재입고 알림신청" 하나)
      await page.goto("https://www.coupang.com/vp/products/7010?soldOut=1");
      const first = await cartOneItem(page, harness, "7010", tofu(4));
      expect(first).toMatchObject({
        kind: "cart-outcome",
        outcome: { kind: "sold_out", openedName: "가짜 상품 7010" },
        // 칸·단추가 없는 화면이지만 품절 신호가 확실해 앱이 막힘으로 보지 않는다
        noCartParts: true,
      });
      expect(await page.evaluate(() => window.__cart)).toEqual([]);
      expect(await page.evaluate(() => window.__marks)).toMatchObject({
        tabPresses: 0,
        optionPresses: 0,
        bannerCloses: 0,
        restock: 0,
        buyNow: 0,
        qty: 0,
      });
      // 앱 코드 그대로: 그 품목은 품절, 회는 멈추지 않는다
      if (first.kind !== "cart-outcome" || first.outcome.kind === "skipped") {
        throw new Error("품절 결과가 오지 않음");
      }
      const end: ItemEnd = {
        outcome: first.outcome,
        plan: first.plan,
        sizeNames: first.sizeNames,
        noCartParts: first.noCartParts,
      };
      const result = itemResultOf(end, "stopped", null);
      expect(result).toEqual({ kind: "sold_out" });
      expect(stopReasonOf(result)).toBeNull();

      // 다음 품목: 같은 웹뷰에 다음 상품을 열면 지금처럼 담긴다
      await page.goto("https://www.coupang.com/vp/products/7006");
      const next = await cartOneItem(page, harness, "7006", {
        count: 3,
        cartUnit: "개",
        itemUnit: null,
        unitAmount: null,
        savedName: null,
      });
      expect(next).toMatchObject({
        kind: "cart-outcome",
        outcome: {
          kind: "done",
          parts: [{ size: null, count: 3, result: "added" }],
        },
      });
      expect(await page.evaluate(() => window.__cart)).toEqual([
        { product: "7006", quantity: "3", tab: "", option: "" },
      ]);
    });

    const NOT_SOLD_OUT = [
      ["8403", "", "접근 거부 화면(칸·단추·'재입고 알림신청' 없음)"],
      ["7006", "?soldOut=hidden", "'재입고 알림신청' 단추가 숨어 있음"],
      [
        "7006",
        "?soldOut=text",
        "'재입고 알림신청'이 단추가 아닌 글·글자표에만",
      ],
    ] as const;
    for (const [productId, query, note] of NOT_SOLD_OUT) {
      test(`품절 신호가 확실하지 않은 막힘은 지금처럼 멈춘다: ${note} → sold_out이 아니고 앱은 막힘으로 회를 멈춘다`, async ({
        page,
        context,
      }) => {
        await routeCoupang(context);
        const harness = await installWebView(context, CART_INJECT_SOURCE);
        await page.goto(
          `https://www.coupang.com/vp/products/${productId}${query}`,
        );
        const outcome = await cartOneItem(page, harness, productId, tofu(2));
        if (
          outcome.kind !== "cart-outcome" ||
          outcome.outcome.kind === "skipped"
        ) {
          throw new Error("결과가 오지 않음");
        }
        expect(outcome.outcome.kind).not.toBe("sold_out");
        const result = itemResultOf(
          {
            outcome: outcome.outcome,
            plan: outcome.plan,
            sizeNames: outcome.sizeNames,
            noCartParts: outcome.noCartParts,
          },
          "stopped",
          null,
        );
        expect(result).toEqual({ kind: "blocked" });
        expect(stopReasonOf(result)).toBe("blocked");
      });
    }

    for (const productId of ["9010", "9027"]) {
      test(`PC 가짜 상품 ${productId}(묶음 옵션 누름${productId === "9027" ? "·고르면 값 1로" : ""}): 6개 → 묶음 고르고 담음`, async ({
        page,
        context,
      }) => {
        const pcCart: string[] = [];
        await routeCoupang(context, pcCart);
        const harness = await installWebView(context, CART_INJECT_SOURCE);
        await page.goto(`https://www.coupang.com/vp/products/${productId}`);
        const outcome = await cartOneItem(page, harness, productId, {
          count: 6,
          cartUnit: "개",
          itemUnit: null,
          unitAmount: null,
          savedName: null,
        });
        expect(outcome).toMatchObject({
          kind: "cart-outcome",
          outcome: { kind: "done", parts: [{ result: "added" }] },
        });
        expect(pcCart).toHaveLength(1);
        const added = new URLSearchParams(pcCart[0]);
        expect(added.get("product")).toBe(productId);
        expect(`${added.get("option")} × ${added.get("quantity")}`).toBe(
          "6개 × 1",
        );
      });
    }

    test("멈추기: cart-stop을 먼저 받으면 누르지 않고 stopped", async ({
      page,
      context,
    }) => {
      await routeCoupang(context);
      const harness = await installWebView(context, CART_INJECT_SOURCE);
      await page.goto("https://www.coupang.com/vp/products/7006");
      await expect
        .poll(() => harness.accepted({ kind: "cart", productId: "7006" }))
        .toHaveLength(1);
      await sendCommand(page, {
        v: 1,
        cmd: "cart-run",
        runId: "r",
        item: {
          count: 2,
          cartUnit: "개",
          itemUnit: null,
          unitAmount: null,
          savedName: null,
        },
        resume: null,
      });
      await sendCommand(page, { v: 1, cmd: "cart-stop", runId: "r" });
      await expect
        .poll(() =>
          harness
            .accepted({ kind: "cart", productId: "7006" })
            .find((message) => message.kind === "cart-outcome"),
        )
        .toMatchObject({ outcome: { kind: "stopped", done: [] } });
      expect(await page.evaluate(() => window.__cart)).toEqual([]);
    });

    test("번호가 다른 멈추기·두 번째 담기 명령은 따르지 않는다", async ({
      page,
      context,
    }) => {
      await routeCoupang(context);
      const harness = await installWebView(context, CART_INJECT_SOURCE);
      await page.goto("https://www.coupang.com/vp/products/7006");
      const item = {
        count: 1,
        cartUnit: "개",
        itemUnit: null,
        unitAmount: null,
        savedName: null,
      } as const;
      await expect
        .poll(() => harness.accepted({ kind: "cart", productId: "7006" }))
        .toHaveLength(1);
      await sendCommand(page, {
        v: 1,
        cmd: "cart-run",
        runId: "a",
        item,
        resume: null,
      });
      await sendCommand(page, { v: 1, cmd: "cart-stop", runId: "other" });
      await sendCommand(page, {
        v: 1,
        cmd: "cart-run",
        runId: "b",
        item,
        resume: null,
      });
      await expect
        .poll(() =>
          harness
            .accepted({ kind: "cart", productId: "7006" })
            .filter((message) => message.kind === "cart-outcome"),
        )
        .toHaveLength(1);
      await page.waitForTimeout(1_500);
      const outcomes = harness
        .accepted({ kind: "cart", productId: "7006" })
        .filter((message) => message.kind === "cart-outcome");
      expect(outcomes).toEqual([
        expect.objectContaining({
          runId: "a",
          outcome: expect.objectContaining({ kind: "done" }),
        }),
      ]);
      expect(await page.evaluate(() => window.__cart)).toHaveLength(1);
    });
  });
}

test.describe("F3-46 3번 ㉯: 상품 화면이 아니면 집밥 코드는 아무것도 읽거나 보내지 않는다", () => {
  const pages = [
    [
      "로그인(아이디·비밀번호 칸)",
      "https://login.coupang.com/login/login.pang",
    ],
    ["장바구니", "https://cart.coupang.com/cartView.pang"],
    ["주문·결제(주소·카드 칸)", "https://checkout.coupang.com/order"],
    ["쿠팡 첫 화면", "https://www.coupang.com/"],
    ["검색", "https://www.coupang.com/np/search?q=%EB%91%90%EB%B6%80"],
  ] as const;
  for (const [kind, source] of [
    ["담기", CART_INJECT_SOURCE],
    ["저장", SAVE_INJECT_SOURCE],
  ] as const) {
    for (const [name, url] of pages) {
      test(`${kind} 주입 파일 — ${name}: 감시한 DOM·쿠키·저장소·입력 칸·누르기 0번, 메시지 0번`, async ({
        page,
        context,
      }) => {
        await routeCoupang(context);
        const harness = await installWebView(context, source);
        await page.goto(url);
        await page.waitForLoadState("load");
        await page.waitForTimeout(500);
        expect(await touchesOf(page)).toEqual([]);
        expect(harness.received).toEqual([]);
      });
    }
  }

  test("(대조) 감시는 우리 코드가 닿으면 센다 — 담기 파일은 상품 화면에서 addEventListener를 부른다", async ({
    page,
    context,
  }) => {
    await routeCoupang(context);
    await installWebView(context, CART_INJECT_SOURCE);
    await page.goto("https://www.coupang.com/vp/products/7006");
    await page.waitForLoadState("load");
    expect(await touchesOf(page)).toContain("addEventListener");
  });
});

test.describe("F3-46 3번 ㉯: 저장 주입 파일 (읽기만)", () => {
  test("F3-51 3번: 상품 화면에서 주소와 상품 이름(h1)만 보내고, 쿠팡 화면의 어느 것도 누르지 않는다", async ({
    page,
    context,
  }) => {
    await routeCoupang(context);
    const harness = await installWebView(context, SAVE_INJECT_SOURCE);
    await page.goto("https://www.coupang.com/vp/products/7001?itemId=1");
    await expect
      .poll(() => harness.accepted({ kind: "save" }))
      .toEqual([
        {
          v: 1,
          kind: "save-page",
          href: "https://www.coupang.com/vp/products/7001?itemId=1",
          productName: "목우촌 국내산 소고기 등심 구이용 (냉장), 200g, 1개",
        },
      ]);
    const marks = await page.evaluate(() => window.__marks);
    expect(Object.values(marks).every((count) => count === 0)).toBe(true);
    expect(await page.evaluate(() => window.__cart)).toEqual([]);
    // 닿은 곳: h1 찾기와 그 글자, 앱 명령 듣기뿐 (누르기·이벤트 보내기·입력 칸 값·쿠키·저장소 없음)
    expect([...new Set(await touchesOf(page))].sort()).toEqual([
      "addEventListener",
      "document.querySelectorAll",
      "node.textContent",
    ]);
  });

  test("F3-51 (Q-F50-1): 저장할 이름은 로드 직후 h1이고, 사람이 크기 탭을 바꾼 뒤 save-reread에는 지금 h1로 답한다(기록용)", async ({
    page,
    context,
  }) => {
    await routeCoupang(context);
    const harness = await installWebView(context, SAVE_INJECT_SOURCE);
    await page.goto("https://www.coupang.com/vp/products/7001");
    await expect.poll(() => harness.accepted({ kind: "save" })).toHaveLength(1);
    // 사람이 웹뷰에서 1kg 탭을 누름 (집밥 코드가 아니다)
    await page.click(".tab-selector__tab:has-text('1kg')");
    await expect
      .poll(() =>
        page.evaluate(
          () => document.querySelector("h1.product-title")?.textContent,
        ),
      )
      .toBe("목우촌 국내산 소고기 실속 등심 구이용 (냉장), 1kg, 1개");
    await sendCommand(page, { v: 1, cmd: "save-reread" });
    await expect
      .poll(() => harness.accepted({ kind: "save" }))
      .toEqual([
        {
          v: 1,
          kind: "save-page",
          href: "https://www.coupang.com/vp/products/7001",
          productName: "목우촌 국내산 소고기 등심 구이용 (냉장), 200g, 1개",
        },
        {
          v: 1,
          kind: "save-name",
          href: "https://www.coupang.com/vp/products/7001",
          productName: "목우촌 국내산 소고기 실속 등심 구이용 (냉장), 1kg, 1개",
        },
      ]);
  });

  test("F3-51 4번: 상품 화면에 이름(h1)이 없으면 잠깐 기다린 뒤 이름 없이(null) 알린다", async ({
    page,
    context,
  }) => {
    await routeCoupang(context);
    const harness = await installWebView(context, SAVE_INJECT_SOURCE);
    await page.goto("https://www.coupang.com/vp/products/7001?noName=1");
    await expect
      .poll(() => harness.accepted({ kind: "save" }), { timeout: 10_000 })
      .toEqual([
        {
          v: 1,
          kind: "save-page",
          href: "https://www.coupang.com/vp/products/7001?noName=1",
          productName: null,
        },
      ]);
    expect(await page.evaluate(() => window.__marks.tabPresses)).toBe(0);
  });

  test("검색 결과 누름 → 새 창 요청(window.open) → 같은 웹뷰에 상품 문서 → 상품 주소가 온다 (실제 쿠팡 경로)", async ({
    page,
    context,
  }) => {
    await routeCoupang(context);
    const harness = await installWebView(context, SAVE_INJECT_SOURCE);
    const windows = await emulateOpenWindow(context, page);
    await page.goto("https://www.coupang.com/np/search?q=a");
    await page.click("#open");
    await page.waitForURL("**/vp/products/7006?q=a&sourceType=search");
    await expect
      .poll(() => harness.accepted({ kind: "save" }))
      .toEqual([
        {
          v: 1,
          kind: "save-page",
          href: "https://www.coupang.com/vp/products/7006?q=a&sourceType=search",
          productName: "가짜 상품 7006",
        },
      ]);
    expect(windows.cancelled).toEqual([]);
    await expect.poll(() => context.pages().length).toBe(1);
  });

  test("새 창 요청이 쿠팡 밖이면 판정 표가 막고 검색 화면에 머문다", async ({
    page,
    context,
  }) => {
    await routeCoupang(context);
    const harness = await installWebView(context, SAVE_INJECT_SOURCE);
    const windows = await emulateOpenWindow(context, page);
    await page.goto("https://www.coupang.com/np/search?q=a");
    await page.click("#openOut");
    await expect
      .poll(() => windows.cancelled)
      .toEqual(["https://evil.example/y"]);
    expect(page.url()).toBe("https://www.coupang.com/np/search?q=a");
    expect(harness.received).toEqual([]);
  });

  test("대조: 검색 → 상품을 같은 창 링크로 옮겨도 상품 화면 주소가 온다", async ({
    page,
    context,
  }) => {
    await routeCoupang(context);
    const harness = await installWebView(context, SAVE_INJECT_SOURCE);
    await page.goto("https://www.coupang.com/np/search?q=a");
    await page.click("#go");
    await page.waitForURL("**/vp/products/7006");
    await expect.poll(() => harness.accepted({ kind: "save" })).toHaveLength(1);
  });

  test("미확인 경로(실제 쿠팡에서 본 적 없음, F3-54 3번): 검색 → 상품을 주소만 바꾸는 이동(pushState)이면 주입 코드가 다시 돌지 않아 아무것도 오지 않는다", async ({
    page,
    context,
  }) => {
    await routeCoupang(context);
    const harness = await installWebView(context, SAVE_INJECT_SOURCE);
    await page.goto("https://www.coupang.com/np/search?q=a");
    await page.click("#push");
    await expect(page).toHaveURL(/\/vp\/products\/7006\?from=push$/);
    await page.waitForTimeout(1_000);
    expect(harness.received).toEqual([]);
  });
});
