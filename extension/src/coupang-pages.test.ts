import { describe, expect, it } from "vitest";
import { isHiddenPage, isProductPage } from "./coupang-pages.ts";

describe("쿠팡 화면 종류 (주소만 본다)", () => {
  it("상품 화면은 /vp/products/로 시작한다 (design-v2 20.6)", () => {
    expect(
      isProductPage(
        "https://www.coupang.com/vp/products/8918117602?itemId=1&vendorItemId=2",
      ),
    ).toBe(true);
    expect(isProductPage("https://www.coupang.com/np/search?q=x")).toBe(false);
    expect(isProductPage("https://m.coupang.com/vp/products/1")).toBe(false);
  });

  it("숨길 화면 목록은 아직 비어 있다 (design-v2 20.12 1번, 심바 PC 확인 대기)", () => {
    expect(isHiddenPage("https://www.coupang.com/")).toBe(false);
  });
});
