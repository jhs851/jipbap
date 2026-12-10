import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildGeneratedFile,
  buildInjectSource,
  GENERATED_PATHS,
  GUARD_PREFIX,
} from "./build-inject.ts";
import { isCoupangProductPage } from "./product-page.ts";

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

describe("F3-46 3번: 주소 가드가 맨 앞이다", () => {
  it.each(["cart", "save"] as const)(
    "%s — 가드보다 앞에 다른 실행문이 없고, 전역 이름을 남기지 않는다",
    async (kind) => {
      const source = await buildInjectSource(kind);
      expect(source.startsWith(GUARD_PREFIX)).toBe(true);
      expect(GUARD_PREFIX).toBe(
        "(function () {\n  if (!/^https:\\/\\/www\\.coupang\\.com\\/vp\\/products\\/\\d+(?:[/?#]|$)/.test(location.href)) return;\n",
      );
      // 묶음 안쪽도 IIFE이고 바깥에 var·function 선언이 없다
      expect(source.trimEnd().endsWith("})();\n})();")).toBe(true);
      expect(source).not.toMatch(/\bvar unused\b|\bunused\s*=/);
    },
    60_000,
  );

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

describe("팀 기본값 20: 저장 주입 파일에는 누르는 코드가 없다", () => {
  it("저장 묶음은 순수 모듈의 누르기·채우기를 가져오지 않는다 (상품 이름 읽기 product-name.ts만, F3-51 3번)", async () => {
    const source = await buildInjectSource("save");
    expect(source).not.toMatch(
      /mobile-cart-step|close-app-banner|size-tab|visible-quantity|add-to-cart|bundle-option|\.click\(|dispatchEvent|runMobileCartStep|fillVisibleQuantity/,
    );
    expect(source).toMatch(/src\/mobile-cart\/product-name\.ts/);
  });
});
