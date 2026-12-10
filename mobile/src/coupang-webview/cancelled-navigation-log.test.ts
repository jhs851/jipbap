import {
  cancelledNavigationNoteOf,
  logCancelledNavigation,
} from "./cancelled-navigation-log";
import { decideNavigation } from "./navigation-decision";

/** 판정 표 그대로 취소된 이동의 기록 */
function noteOf(url: string, isTopFrame = true, web: "cart" | "save" = "cart") {
  const decision = decideNavigation({ url, isTopFrame });
  if (decision.kind !== "cancel") throw new Error(`취소 아님: ${url}`);
  return cancelledNavigationNoteOf(web, url, decision);
}

afterEach(() => jest.restoreAllMocks());

describe("F3-46 4번·BUG-RA-2 — 취소한 이동 기록은 주소 원문 없이 판정 표가 보는 것만", () => {
  it("쿠팡 밖 메인 프레임: 호스트만 — 경로·질문·# 뒤·사용자 정보·포트는 남기지 않는다", () => {
    const url =
      "https://someone:secret@captcha.example.com:8443/verify/step?token=abc123&q=%EB%91%90%EB%B6%80#frag";
    const note = noteOf(url, true, "save");
    expect(note).toEqual({
      web: "save",
      reason: "outside-coupang",
      scheme: "https",
      host: "captcha.example.com",
      opened: false,
    });
    const text = JSON.stringify(note);
    for (const part of [
      "someone",
      "secret",
      "8443",
      "verify",
      "token",
      "abc123",
      "%EB",
      "frag",
    ]) {
      expect(text).not.toContain(part);
    }
  });

  it("호스트를 속이는 사용자 정보는 판정 표와 같게 읽는다 (evil.example)", () => {
    expect(noteOf("https://www.coupang.com@evil.example/x").host).toBe(
      "evil.example",
    );
  });

  it("쿠팡 앱 스킴: 스킴만 (담기 뒤 쿠팡이 여는 상품 번호·로그인 여부는 남기지 않는다)", () => {
    const url =
      "coupang://cart_from_mweb?itemId=2743467546&productId=1271064981&mWebIsLogin=true";
    const note = noteOf(url);
    expect(note).toEqual({
      web: "cart",
      reason: "coupang-app-scheme",
      scheme: "coupang",
      host: null,
      opened: false,
    });
    expect(JSON.stringify(note)).not.toMatch(
      /cart_from_mweb|2743467546|mWebIsLogin/,
    );
  });

  it("applink: 호스트와 대신 연 쿠팡 화면이 있었는지만 (fallbackUrl 주소는 남기지 않는다)", () => {
    const fallback = "https://www.coupang.com/vp/products/7006?src=applink";
    const note = noteOf(
      `https://applink.coupang.com/open?fallbackUrl=${encodeURIComponent(fallback)}&key=k1`,
    );
    expect(note).toEqual({
      web: "cart",
      reason: "applink",
      scheme: "https",
      host: "applink.coupang.com",
      opened: true,
    });
    expect(JSON.stringify(note)).not.toMatch(/fallbackUrl|7006|k1/);
    expect(noteOf("https://applink.coupang.com/open?x=1").opened).toBe(false);
  });

  it("다른 앱 스킴·읽지 못한 주소", () => {
    expect(noteOf("ispmobile://pay?card=1234")).toEqual({
      web: "cart",
      reason: "other-scheme",
      scheme: "ispmobile",
      host: null,
      opened: false,
    });
    expect(noteOf("nonsense without scheme")).toEqual({
      web: "cart",
      reason: "bad-url",
      scheme: null,
      host: null,
      opened: false,
    });
  });

  it("기기 기록(console.info) 한 줄로 남기고, 허락한 이동은 남기지 않는다", () => {
    const info = jest.spyOn(console, "info").mockImplementation(() => {});
    const url = "https://evil.example/path?token=abc";
    logCancelledNavigation(
      "cart",
      url,
      decideNavigation({ url, isTopFrame: true }),
    );
    expect(info).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledWith(
      "[coupang-webview] 이동 취소",
      '{"web":"cart","reason":"outside-coupang","scheme":"https","host":"evil.example","opened":false}',
    );
    const product = "https://www.coupang.com/vp/products/7006";
    logCancelledNavigation(
      "cart",
      product,
      decideNavigation({ url: product, isTopFrame: true }),
    );
    expect(info).toHaveBeenCalledTimes(1);
  });
});
