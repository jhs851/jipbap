import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { CART_BUTTON_TEXT } from "./content/add-to-cart.ts";
import { APP_BANNER_CLOSE_SELECTOR } from "./mobile-cart/close-app-banner.ts";

/**
 * 확장이 쿠팡 페이지를 누르는 것은 "모두 담기" 안의 네 가지뿐이다 (F2-29 2번, F2-39 2번, F2-41 4번, decisions.md "모두 담기"·"묶음 옵션" 행,
 * 371행 크기 탭, 383행 ⑦ 덮개 X, F3-40 8번, F3-44 12번).
 * - "장바구니 담기" 단추: src/content/add-to-cart.ts의 pressCartButton. 글자가 정확히 "장바구니 담기"인 단추 하나.
 * - 묶음 옵션: src/content/bundle-option.ts의 pressBundleOption. 이름이 "{k}{단위}"(앞에 "… ×"가 붙어도 됨, F-11)인 옵션 하나.
 *   옵션 표의 크기 줄("{크기} × 1개", 424행·F3-62)도 이 함수로 누른다 — 그 크기 줄만 남긴 조건(keep)으로 고른 줄 하나.
 *   크기 줄을 읽는 src/mobile-cart/size-row.ts는 읽기만 한다(이름 칸·골라짐).
 * - 크기 탭: src/mobile-cart/size-tab.ts의 pressSizeTab. 옵션 표 안 첫째 단계 탭 중 크기로 읽힌 탭 하나 (371행).
 * - "쿠팡앱으로 보기" 덮개 X: src/mobile-cart/close-app-banner.ts의 pressAppBannerClose. `#fullBanner` 안 X 단추 하나.
 * - 부르는 곳은 "모두 담기"의 한 품목뿐이다: 앱 웹뷰가 주입하는 src/mobile-cart/mobile-cart-step.ts 하나
 *   (PC 확장의 src/content/cart-step.ts는 F3-45로 지웠다). 품목 하나를 눌러 여는 동작은 누르지 않는다.
 * - 한 품목 파일은 누르기 직전에 수량과 묶음 옵션을 다시 읽고, 멈추기를 눌렀는지 묻는다.
 * "바로 구매"·결제·쿠폰·수량 +/−·"장바구니 가기"·"장바구니 바로가기"·그 밖의 ×·"쿠팡앱으로 보기" 그림·"앱 열기"·"앱 설치하기"를 누르는 코드는 없다.
 * 우리 목록 안의 단추는 React의 onClick(사람이 누를 때 불림)이라 여기 걸리지 않는다.
 */
const ROOT = join(import.meta.dirname, "..");
const ADD_TO_CART = "src/content/add-to-cart.ts";
const BUNDLE_OPTION = "src/content/bundle-option.ts";
const SIZE_TAB = "src/mobile-cart/size-tab.ts";
const CLOSE_APP_BANNER = "src/mobile-cart/close-app-banner.ts";
const MOBILE_CART_STEP = "src/mobile-cart/mobile-cart-step.ts";
const SOLD_OUT = "src/mobile-cart/sold-out.ts";
const SIZE_ROW = "src/mobile-cart/size-row.ts";
/** 누르는 함수, 그 파일, 부르는 곳 */
const PRESSERS = [
  [ADD_TO_CART, "pressCartButton", [MOBILE_CART_STEP]],
  [BUNDLE_OPTION, "pressBundleOption", [MOBILE_CART_STEP]],
  [SIZE_TAB, "pressSizeTab", [MOBILE_CART_STEP]],
  [CLOSE_APP_BANNER, "pressAppBannerClose", [MOBILE_CART_STEP]],
] as const;
/** 누르는 코드가 있어도 되는 파일 */
const PRESSING_FILES: readonly string[] = PRESSERS.map(([file]) => file);
const FORBIDDEN = [
  /\.click\(/,
  /new\s+(Mouse|Pointer)Event/,
  /dispatchEvent\([^)]*["'`](click|mousedown|mouseup|pointerdown|pointerup)["'`]/,
  /\.submit\(/,
  /requestSubmit\(/,
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)
      ? [path]
      : [];
  });
}

const files = sourceFiles(join(ROOT, "src"));

function source(path: string): string {
  return readFileSync(join(ROOT, path), "utf8");
}

/** 함수 선언부터 그 함수의 닫는 줄까지 */
function functionBody(text: string, name: string): string {
  const start = text.search(new RegExp(`(export )?function ${name}\\(`));
  const body = text.slice(start);
  return body.slice(0, body.indexOf("\n}\n"));
}

/** 주석을 뺀 코드 (설명에 적힌 단추 이름이 걸리지 않게) */
function code(path: string): string {
  return source(path)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

describe("쿠팡 페이지를 누르는 코드는 모두 담기의 장바구니 담기·묶음 옵션·크기 탭·덮개 X뿐이다", () => {
  it("살펴볼 파일이 있다", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it.each(FORBIDDEN.map((pattern) => [String(pattern), pattern] as const))(
    "누르는 네 파일 밖에는 %s 없음",
    (_, pattern) => {
      const hits = files
        .filter((file) => !PRESSING_FILES.includes(relative(ROOT, file)))
        .filter((file) => pattern.test(readFileSync(file, "utf8")));
      expect(hits).toEqual([]);
    },
  );

  it("add-to-cart.ts의 누르기는 pressCartButton 안의 click() 한 번뿐이고, 다른 누르기 흉내는 없다", () => {
    const text = code(ADD_TO_CART);
    expect(text.match(/\.click\(/g)).toHaveLength(1);
    expect(functionBody(text, "pressCartButton")).toMatch(
      /found\.button\.click\(\)/,
    );
    for (const pattern of FORBIDDEN.slice(1)) expect(text).not.toMatch(pattern);
  });

  it("bundle-option.ts의 누르기는 사람과 같은 이벤트 차례를 보내는 pressLikeUser 한 곳뿐이고, pressBundleOption만 부른다", () => {
    const text = code(BUNDLE_OPTION);
    expect(text).not.toMatch(/\.click\(/);
    expect(text.match(/dispatchEvent\(/g)).toHaveLength(1);
    expect(functionBody(text, "pressLikeUser")).toMatch(/dispatchEvent\(/);
    expect(text.match(/pressLikeUser\(/g)).toHaveLength(2); // 선언 + pressBundleOption 안
    expect(functionBody(text, "pressBundleOption")).toMatch(/pressLikeUser\(/);
    for (const pattern of [/\.submit\(/, /requestSubmit\(/])
      expect(text).not.toMatch(pattern);
  });

  it('찾는 단추는 글자가 정확히 "장바구니 담기"인 button이다', () => {
    expect(CART_BUTTON_TEXT).toBe("장바구니 담기");
    expect(code(ADD_TO_CART)).toMatch(
      /querySelectorAll\("button"\)[\s\S]*textContent\?\.trim\(\) === CART_BUTTON_TEXT/,
    );
  });

  it.each(PRESSERS)(
    "%s의 %s를 부르는 곳은 모두 담기의 한 품목 파일뿐이다 (%j)",
    (file, fn, expected) => {
      const callers = files
        .map((path) => relative(ROOT, path))
        .filter((path) => path !== file)
        .filter((path) => new RegExp(`${fn}\\(`).test(code(path)));
      expect(callers.sort()).toEqual([...expected].sort());
    },
  );

  it('묶음 옵션은 이름이 "{k}{단위}"로 끝나는 것만 고른다 (중량 탭·가격은 보지 않는다)', () => {
    expect(code(BUNDLE_OPTION)).toContain("(\\\\d+)${unit}$");
    expect(code(BUNDLE_OPTION)).not.toMatch(/option-price/);
  });

  it("mobile-cart-step.ts는 담기를 누르기 전에 보이는 칸·묶음 옵션·크기 탭·상품 번호를 다시 읽고 멈추기를 묻는다", () => {
    const text = code(MOBILE_CART_STEP);
    const press = text.indexOf("pressCartButton(");
    const reread = text.lastIndexOf("readVisibleQuantity(", press);
    const bundle = text.lastIndexOf("isBundleSelected(", press);
    const size = text.lastIndexOf("isSizeTabSelected(", press);
    const row = text.lastIndexOf("isSizeRowSelected(", press);
    const product = text.lastIndexOf("sameProduct()", press);
    const ask = text.lastIndexOf("beginClick(", press);
    expect(reread).toBeGreaterThan(-1);
    expect(bundle).toBeGreaterThan(reread);
    expect(size).toBeGreaterThan(bundle);
    expect(row).toBeGreaterThan(bundle);
    expect(product).toBeGreaterThan(Math.max(size, row));
    expect(ask).toBeGreaterThan(product);
  });

  it("mobile-cart-step.ts는 크기 탭·묶음 옵션을 누르기 전에 멈추기를 묻는다", () => {
    const text = code(MOBILE_CART_STEP);
    const tab = text.indexOf("pressSizeTab(");
    expect(text.lastIndexOf("beginSizeTab(", tab)).toBeGreaterThan(-1);
    const option = text.indexOf("pressBundleOption(");
    expect(text.lastIndexOf("beginBundle(", option)).toBeGreaterThan(
      text.lastIndexOf("waitBundleOptions(", option),
    );
  });

  it("size-tab.ts의 누르기는 사람과 같은 이벤트 차례를 보내는 pressLikeUser 한 곳뿐이고, pressSizeTab만 부른다", () => {
    const text = code(SIZE_TAB);
    expect(text).not.toMatch(/\.click\(/);
    expect(text.match(/dispatchEvent\(/g)).toHaveLength(1);
    expect(functionBody(text, "pressLikeUser")).toMatch(/dispatchEvent\(/);
    expect(text.match(/pressLikeUser\(/g)).toHaveLength(2); // 선언 + pressSizeTab 안
    expect(functionBody(text, "pressSizeTab")).toMatch(/pressLikeUser\(/);
    for (const pattern of [/\.submit\(/, /requestSubmit\(/])
      expect(text).not.toMatch(pattern);
  });

  it("크기 탭은 옵션 표 안 첫째 단계 탭의 이름과 골라짐만 읽는다 (가격·상품명·둘째 단계 옵션은 읽지 않는다, 371행)", () => {
    const text = code(SIZE_TAB);
    expect(text).toContain('".option-table-v2 .tab-selector__tab"');
    expect(text).not.toMatch(
      /option-price|option-table-list|원["'`]|prod-buy-header|innerText/,
    );
  });

  it("close-app-banner.ts의 누르기는 pressAppBannerClose 안의 click() 한 번뿐이고, 다른 누르기 흉내는 없다", () => {
    const text = code(CLOSE_APP_BANNER);
    expect(text.match(/\.click\(/g)).toHaveLength(1);
    expect(functionBody(text, "pressAppBannerClose")).toMatch(
      /found\.button\.click\(\)/,
    );
    for (const pattern of FORBIDDEN.slice(1)) expect(text).not.toMatch(pattern);
  });

  it("덮개 X 선택자는 #fullBanner 아래의 button.close-banner-icon-button이고, 앱으로 보내는 것들은 찾지 않는다", () => {
    expect(APP_BANNER_CLOSE_SELECTOR).toBe(
      "#fullBanner button.close-banner-icon-button",
    );
    const text = code(CLOSE_APP_BANNER);
    expect(text).not.toMatch(
      /go-app|app-atf-redirect-nudge|redirect-app-fail-toast/,
    );
  });

  it("mobile-cart-step.ts는 덮개 X를 한 품목에 한 번까지만 누른다 (눌렀는지 기억하는 값을 보고 부른다)", () => {
    const text = code(MOBILE_CART_STEP);
    expect(text.match(/pressAppBannerClose\(/g)).toHaveLength(1);
    const body = text.slice(
      text.indexOf("const closeBannerOnce"),
      text.indexOf("pressAppBannerClose("),
    );
    expect(body).toMatch(/if \(progress\.bannerClosed\) return;/);
    expect(body).toMatch(/progress\.bannerClosed = true;/);
  });

  // 품절 읽기(stack-v2 E.15.18 (바))는 누르는 파일이 아니다: 누르는 목록(PRESSERS)에 넣지 않고 읽기만 하는지 지킨다
  it('sold-out.ts는 읽기만 한다 — 누르기 흉내도, 누르는 함수 부르기도 없다 ("재입고 알림신청"을 누르지 않는다)', () => {
    expect(PRESSING_FILES).not.toContain(SOLD_OUT);
    const text = code(SOLD_OUT);
    for (const pattern of FORBIDDEN) expect(text).not.toMatch(pattern);
    for (const [, fn] of PRESSERS) {
      expect(text).not.toMatch(new RegExp(`${fn}\\(`));
    }
  });

  it("mobile-cart-step.ts는 품절이면 어느 것도 누르거나 채우기 전에 끝낸다 (품절 판정과 sold_out 반환이 첫 누르기·채우기보다 앞)", () => {
    const text = code(MOBILE_CART_STEP);
    const judged = text.indexOf("isSoldOutPage(doc)");
    const returned = text.indexOf('kind: "sold_out"', judged);
    expect(judged).toBeGreaterThan(-1);
    expect(returned).toBeGreaterThan(judged);
    for (const call of [
      "closeBannerOnce()",
      "pressSizeTab(",
      "pressBundleOption(",
      "fillVisibleQuantity(",
      "pressCartButton(",
    ]) {
      const at = text.indexOf(call);
      expect(at, call).toBeGreaterThan(returned);
    }
  });

  // 옵션 표의 크기 줄 (424행, F3-62): 읽기 파일은 누르지 않고, 누르기는 묶음 옵션 누르기 하나로 한다
  it("size-row.ts는 옵션 표 줄의 이름 칸·골라짐만 읽고 누르지 않는다 (가격·상품명·리뷰는 읽지 않는다)", () => {
    expect(PRESSING_FILES).not.toContain(SIZE_ROW);
    const text = code(SIZE_ROW);
    for (const pattern of FORBIDDEN) expect(text).not.toMatch(pattern);
    for (const [, fn] of PRESSERS) {
      expect(text).not.toMatch(new RegExp(`${fn}\\(`));
    }
    expect(text).toContain('".option-table-list__option"');
    expect(text).toContain('".option-table-list__option-name"');
    expect(text).not.toMatch(
      /option-price|option-info|원["'`]|prod-buy-header|product-title|review|innerText/,
    );
  });

  it("mobile-cart-step.ts는 크기 줄로 고를 때 크기 탭을 누르지 않는다 (탭 누르기 자리가 크기 줄 갈래를 막는다)", () => {
    const text = code(MOBILE_CART_STEP);
    const tab = text.indexOf("pressSizeTab(");
    const guard = text.lastIndexOf("!byRow", tab);
    expect(guard).toBeGreaterThan(text.lastIndexOf("const runPart", tab));
  });
});
