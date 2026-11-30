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

  it("로그인·결제 화면은 숨기고, 장바구니·첫 화면은 숨기지 않는다 (design-v2 20.1, 심바 PC에서 받은 주소)", () => {
    expect(
      isHiddenPage("https://login.coupang.com/login/login.pang?rtnUrl=x"),
    ).toBe(true);
    expect(
      isHiddenPage("https://checkout.coupang.com/cart/checkout/1234567890"),
    ).toBe(true);
    expect(isHiddenPage("https://cart.coupang.com/cartView.pang")).toBe(false);
    expect(isHiddenPage("https://www.coupang.com/")).toBe(false);
  });
});
