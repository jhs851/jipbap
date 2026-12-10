import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildGeneratedFile,
  buildInjectSource,
  GENERATED_PATHS,
  GUARD_PREFIXES,
} from "./build-inject.ts";
import { isCoupangProductPage, SEARCH_PAGE_PATTERN } from "./product-page.ts";

/**
 * F3-46 2·3번, F3-54 ⓕ: 앱에 커밋한 주입 파일이 지금 순수 모듈에서 만든 것과 같고, 첫 실행문이 주소 가드다.
 */
describe("F3-46 2번: 생성 파일은 지금 순수 모듈에서 만든 것과 같다", () => {
  it.each(["cart", "save"] as const)(
    "%s — 커밋된 파일과 한 글자도 다르지 않다 (다르면 `pnpm --filter extension webview:inject`)",
    async (kind) => {
      expect(readFileSync(GENERATED_PATHS[kind], "utf8")).toBe(
        await buildGeneratedFile(kind),
      );
    },
    60_000,
  );
});

const PRODUCT_GUARD =
  "/^https:\\/\\/www\\.coupang\\.com\\/vp\\/products\\/\\d+(?:[/?#]|$)/";
const SEARCH_GUARD =
  "/^https:\\/\\/www\\.coupang\\.com\\/np\\/search(?:[/?#]|$)/";

describe("F3-46 3번: 주소 가드가 맨 앞이다", () => {
  it.each([
    [
      "cart",
      `(function () {\n  if (!${PRODUCT_GUARD}.test(location.href)) return;\n`,
    ],
    // 저장만 검색 화면도 지난다 — 덮개 X 닫기만 (SB3-03 10번 2, E.15.18)
    [
      "save",
      `(function () {\n  if (!${PRODUCT_GUARD}.test(location.href) && !${SEARCH_GUARD}.test(location.href)) return;\n`,
    ],
  ] as const)(
    "%s — 가드보다 앞에 다른 실행문이 없고, 전역 이름을 남기지 않는다",
    async (kind, prefix) => {
      const source = await buildInjectSource(kind);
      expect(GUARD_PREFIXES[kind]).toBe(prefix);
      expect(source.startsWith(prefix)).toBe(true);
      // 묶음 안쪽도 IIFE이고 바깥에 var·function 선언이 없다
      expect(source.trimEnd().endsWith("})();\n})();")).toBe(true);
      expect(source).not.toMatch(/\bvar unused\b|\bunused\s*=/);
    },
    60_000,
  );

  it.each([
    ["https://www.coupang.com/np/search?q=%EB%8C%80%EA%B5%AC", true],
    ["https://www.coupang.com/np/search", true],
    ["https://www.coupang.com/np/searchx?q=a", false],
    ["https://www.coupang.com/np/categories/1", false],
    ["https://www.coupang.com/", false],
    ["https://m.coupang.com/np/search?q=a", false],
    ["https://www.coupang.com.evil.example/np/search?q=a", false],
    [
      "https://login.coupang.com/login/login.pang?rtnUrl=https%3A%2F%2Fwww.coupang.com%2Fnp%2Fsearch",
      false,
    ],
    ["http://www.coupang.com/np/search?q=a", false],
  ])("%s → 검색 화면 %s (저장 가드만)", (href, expected) => {
    expect(SEARCH_PAGE_PATTERN.test(href)).toBe(expected);
  });

  it.each([
    ["https://www.coupang.com/vp/products/7311127161", true],
    [
      "https://www.coupang.com/vp/products/7311127161?itemId=1&vendorItemId=2",
      true,
    ],
    ["https://www.coupang.com/vp/products/7311127161#review", true],
    ["https://www.coupang.com/vp/products/7311127161/", true],
    ["https://login.coupang.com/login/login.pang", false],
    ["https://m.coupang.com/vp/products/7311127161", false],
    ["https://www.coupang.com.evil.example/vp/products/1", false],
    ["https://www.coupang.com/np/search?q=%EB%91%90%EB%B6%80", false],
    ["https://www.coupang.com/", false],
    ["https://cart.coupang.com/cartView.pang", false],
    ["https://checkout.coupang.com/vp/products/1", false],
    ["https://www.coupang.com/vp/products/", false],
    ["https://www.coupang.com/vp/products/abc", false],
    ["https://www.coupang.com/vp/products/12abc", false],
    ["http://www.coupang.com/vp/products/1", false],
    ["https://www.coupang.com:8443/vp/products/1", false],
    ["https://evil.example/https://www.coupang.com/vp/products/1", false],
    ["about:blank", false],
  ])("%s → 상품 화면 %s", (href, expected) => {
    expect(isCoupangProductPage(href)).toBe(expected);
  });
});

describe("팀 기본값 20: 저장 주입 파일이 누르는 것은 덮개 X 하나뿐이다", () => {
  it("저장 묶음은 담기·탭·묶음·수량의 누르기·채우기를 가져오지 않고, click()은 덮개 X 한 곳뿐이다 (F3-51 3번, SB3-03 10번 2)", async () => {
    const source = await buildInjectSource("save");
    // 묶은 모듈의 설명 주석은 다른 파일 이름을 적을 수 있어 뺀 뒤 본다 (가져온 모듈은 `// src/…` 머리 줄로 본다)
    const code = source
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/(?! src\/).*$/gm, "");
    expect(code).not.toMatch(
      /src\/mobile-cart\/mobile-cart-step|size-tab|add-to-cart|bundle-option|dispatchEvent|runMobileCartStep|fillVisibleQuantity|pressCartButton|pressBundleOption|pressSizeTab/,
    );
    expect(source).toMatch(/src\/mobile-cart\/product-name\.ts/);
    expect(source).toMatch(/src\/mobile-cart\/close-app-banner\.ts/);
    expect(code.match(/\.click\(/g)).toEqual([".click("]);
    expect(code).toMatch(/found\.button\.click\(\)/);
  });
});
