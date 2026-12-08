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
 * - `/vp/products/…`는 쿠팡 PC 상품 화면의 수량 칸·"장바구니 담기" 구조(처음 값 3)를 따른 페이지다. 다만 777은 수량 칸이 없고,
 *   404는 첫 화면으로, 9005는 로그인 화면(login.coupang.com, 목록이 붙지 않음)으로 넘긴다. 9001~9027은 FAKE_PRODUCT.
 * - 가짜 상품 페이지에서 담기가 되면 `cart` 고정 장치에 상품 번호와 그때의 수량 칸 값이 쌓인다 (가짜 장바구니).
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
/** "모두 담기"(F2-41)용 가짜 상품 화면 (e2e/fixtures/fake-product.js) */
export const FAKE_PRODUCT = {
  /** 채운 뒤 잠시 지나 수량 칸 값이 3으로 되돌아간다 (다시 읽으면 다름) */
  revertsQuantity: 9001,
  /** 담기를 눌러도 아무 일도 없다 (담기 실패, 확인 없음) */
  noConfirmation: 9002,
  /** 옵션을 골라야 담긴다: 눌러도 "옵션을 선택해 주세요."만 뜬다 */
  needsOption: 9003,
  /** 담기 단추가 없다 */
  noCartButton: 9004,
  /** 로그인 화면으로 넘긴다 */
  login: 9005,
  /** 담기 단추가 둘 */
  twoCartButtons: 9006,
  /** 수량 칸이 3초 늦게 그려진다 (채우기 전에 멈추기·탭 닫기). 담기는 보통 상품처럼 된다 */
  slowQuantity: 9007,
  /** "n개" 묶음 옵션(1·2·3·4·6개, 1개 골라짐)과 중량 탭(1kg·200g)이 있다 */
  bundle: 9010,
  /** 묶음 옵션이 있지만 눌러도 골라지지 않는다 */
  bundleNotSelectable: 9011,
  /** 고르기 처리기가 라디오 칸에만 있다 */
  bundleRadioOnly: 9012,
  /** 고르기가 pointerdown에만 반응한다 */
  bundlePointerDown: 9013,
  /** 고르면 옵션 노드를 새로 갈아 끼운다 */
  bundleReplacesNodes: 9014,
  /** 고른 표시가 1.5초 뒤에 붙는다 */
  bundleSlow: 9015,
  /** 고르면 같은 상품의 옵션 주소로 화면을 새로 읽는다 */
  bundleNavigates: 9016,
  /** 옵션 표가 1.5초 늦게 그려진다 */
  bundleLate: 9017,
  /** "1모"·"2모" 묶음 */
  bundleMo: 9018,
  /** "1개"·"2개" 묶음만 */
  bundleOneTwo: 9019,
  /** 말풍선이 숨어 있다가 보이게만 바뀐다 */
  popupUnhidden: 9020,
  /** 말풍선 문구가 여러 요소·줄바꿈으로 나뉜다 */
  popupSplitText: 9021,
  /** 말풍선이 1초 뒤 투명하게 생겼다가 1.5초 뒤 보인다 */
  popupFadeIn: 9022,
  /** 할인 말풍선 "… 할인받고 담기 완료" + "장바구니 가기", 1초 뒤 닫힘 */
  popupDiscount: 9023,
  /** 문구 없이 "장바구니 가기" 단추만, 0.4초 뒤 닫힘 */
  popupGoButtonOnly: 9024,
  /** 2개 이상 묶음을 고르면 칸에 넣은 1보다 큰 값을 0.1초 뒤 1로 되돌린다 (쿠팡이 값을 받지 않음 흉내) */
  bundleRevertsQuantity: 9025,
  /** 실제 쿠팡 수량 단추 그대로: 처음 값 1, 값이 1이면 "수량더하기"(실제로는 빼기) disabled, 옵션을 고르면 값이 1로 (stack-v2 E.14.8 (마)) */
  bundleResetsQuantity: 9027,
} as const;

/** 가짜 장바구니에 담긴 것. at: 담긴 때 (품목 사이 간격을 잰다) */
export type CartEntry = {
  product: string;
  quantity: string;
  /** 골라져 있던 묶음 옵션·중량 탭 이름 (없으면 "") */
  option: string;
  weight: string;
  at: number;
};

type Fixtures = {
  context: BrowserContext;
  serviceWorker: Worker;
  /** 가짜 장바구니: 가짜 상품 화면에서 담긴 것 (순서대로) */
  cart: CartEntry[];
};

export const test = base.extend<Fixtures>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright 고정 장치의 모양
  cart: async ({}, use) => {
    await use([]);
  },
  context: async ({ cart }, use) => {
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
      if (pathname === "/__jipbap-e2e/cart") {
        const { searchParams } = new URL(route.request().url());
        cart.push({
          product: searchParams.get("product") ?? "",
          quantity: searchParams.get("quantity") ?? "",
          option: searchParams.get("option") ?? "",
          weight: searchParams.get("weight") ?? "",
          at: Date.now(),
        });
        return route.fulfill({ status: 204 });
      }
      if (pathname.startsWith("/__jipbap-e2e/")) {
        return route.fulfill({
          contentType: "text/javascript",
          body: fixture(pathname.slice("/__jipbap-e2e/".length)),
        });
      }
      if (pathname === `/vp/products/${FAKE_PRODUCT.login}`) {
        return route.fulfill({
          status: 302,
          headers: { Location: "https://login.coupang.com/login/login.pang" },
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
    // 로그인 화면: 목록이 붙지 않는 빈 가짜 페이지
    await context.route("https://login.coupang.com/**", (route) =>
      route.fulfill({
        contentType: "text/html; charset=utf-8",
        body: "<!doctype html><title>가짜 로그인</title><p>로그인</p>",
      }),
    );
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
