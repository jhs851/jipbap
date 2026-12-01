import { describe, expect, it } from "vitest";
import {
  activeTabStatusOf,
  isCoupangTabUrl,
  isCoupangUrl,
  POPUP_PATH,
  popupFor,
} from "./tab-status.ts";

describe("F2-28 6번 · design-v2 20.9: 아이콘을 눌렀을 때의 안내", () => {
  it.each([
    ["https://www.example.com/", null, "not-coupang"],
    [undefined, null, "not-coupang"],
    ["https://www.coupang.com/vp/products/1", "failed", "failed"],
    ["https://www.coupang.com/np/checkout", "hidden", "hidden"],
    // 쿠팡 탭인데 붙었다는 알림이 없음: 새로 고쳐 달라 (20.13-1 ①)
    ["https://www.coupang.com/", null, "needs-reload"],
    // 붙은 탭: 연결이 안 된 동안에만 작은 창이 뜬다 (design-v3 35.3)
    ["https://www.coupang.com/np/search?q=x", "mounted", "mounted"],
  ] as const)("%s (%s) → %s", (url, status, expected) => {
    expect(activeTabStatusOf(url, status)).toBe(expected);
  });

  it("장바구니 탭도 목록이 붙는 쿠팡 탭이다. 로그인·결제 호스트는 아니다", () => {
    expect(isCoupangTabUrl("https://cart.coupang.com/cartView.pang")).toBe(
      true,
    );
    expect(isCoupangTabUrl("https://www.coupang.com/")).toBe(true);
    expect(
      isCoupangTabUrl("https://checkout.coupang.com/cart/checkout/1"),
    ).toBe(false);
    expect(isCoupangTabUrl("https://login.coupang.com/login/login.pang")).toBe(
      false,
    );
    expect(
      activeTabStatusOf("https://cart.coupang.com/cartView.pang", null),
    ).toBe("needs-reload");
  });

  it("확장이 여는 주소는 www.coupang.com 출처만", () => {
    expect(isCoupangUrl("https://www.coupang.com/np/search?q=x")).toBe(true);
    expect(isCoupangUrl("https://m.coupang.com/")).toBe(false);
    expect(isCoupangUrl("https://www.coupang.com.evil.example/")).toBe(false);
    expect(isCoupangUrl("not a url")).toBe(false);
  });
});

describe("design-v3 35.3: 연결이 안 된 동안은 붙은 쿠팡 탭에서도 아이콘이 작은 창을 연다", () => {
  it.each([
    ["mounted", true, ""],
    ["mounted", false, POPUP_PATH],
    ["failed", true, POPUP_PATH],
    ["hidden", false, POPUP_PATH],
  ] as const)("%s, 연결 %s → 팝업 %j", (status, connected, popup) => {
    expect(popupFor(status, connected)).toBe(popup);
  });
});
