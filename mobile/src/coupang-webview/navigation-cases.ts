import type { NavigationDecision } from "./navigation-decision";

/**
 * 이동 판정 표의 사례 (F3-46 4·8번). jest(navigation-decision.test.ts)와 Swift 시험 앱(같은 판정 함수를 JavaScriptCore로 부름)이
 * 같은 사례를 돌려 같은 답인지 본다. 사례를 더하면 두 곳에 함께 들어간다.
 */
export type NavigationCase = {
  note: string;
  url: string;
  isTopFrame: boolean;
  expected: NavigationDecision;
};

const allow: NavigationDecision = { kind: "allow" };

export const NAVIGATION_CASES: readonly NavigationCase[] = [
  // 쿠팡 앱 스킴: 어느 프레임이든 취소
  {
    note: "담기 뒤 메인 프레임 coupang://",
    url: "coupang://cart_from_mweb?productId=1&vendorItemId=2",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "coupang-app-scheme" },
  },
  {
    note: "iframe coupang://",
    url: "coupang://home",
    isTopFrame: false,
    expected: { kind: "cancel", reason: "coupang-app-scheme" },
  },
  {
    note: "대문자 스킴",
    url: "COUPANG://home",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "coupang-app-scheme" },
  },
  // applink: 취소, 메인 프레임이고 fallbackUrl이 www.coupang.com이면 그것만 연다
  {
    note: "첫 화면 applink + 쿠팡 fallbackUrl",
    url: "https://applink.coupang.com/open?page=coupang%3A%2F%2Fhome&fallbackUrl=https%3A%2F%2Fwww.coupang.com%2F%3Fsrc%3Dmweb",
    isTopFrame: true,
    expected: {
      kind: "cancel",
      reason: "applink",
      open: "https://www.coupang.com/?src=mweb",
    },
  },
  {
    note: "applink + 쿠팡 밖 fallbackUrl",
    url: "https://applink.coupang.com/open?fallbackUrl=https%3A%2F%2Fevil.example%2F",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "applink" },
  },
  {
    note: "applink + 비슷한 호스트 fallbackUrl",
    url: "https://applink.coupang.com/open?fallbackUrl=https%3A%2F%2Fwww.coupang.com.evil.example%2F",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "applink" },
  },
  {
    note: "applink + 사용자 정보로 속인 fallbackUrl",
    url: "https://applink.coupang.com/open?fallbackUrl=https%3A%2F%2Fwww.coupang.com%2F%40evil.example",
    isTopFrame: true,
    expected: {
      kind: "cancel",
      reason: "applink",
      open: "https://www.coupang.com/@evil.example",
    },
  },
  {
    note: "applink fallbackUrl 없음",
    url: "https://applink.coupang.com/open?page=coupang%3A%2F%2Fhome",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "applink" },
  },
  {
    note: "iframe applink — fallback을 메인에 열지 않음",
    url: "https://applink.coupang.com/open?fallbackUrl=https%3A%2F%2Fwww.coupang.com%2F",
    isTopFrame: false,
    expected: { kind: "cancel", reason: "applink" },
  },
  {
    note: "fallbackUrl 디코딩 실패",
    url: "https://applink.coupang.com/open?fallbackUrl=%E0%A4%A",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "applink" },
  },
  // 다른 스킴
  {
    note: "결제 앱 스킴",
    url: "ispmobile://pay?x=1",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "other-scheme" },
  },
  {
    note: "iframe 다른 앱 스킴",
    url: "kakaotalk://open",
    isTopFrame: false,
    expected: { kind: "cancel", reason: "other-scheme" },
  },
  {
    note: "intent 스킴",
    url: "intent://scan/#Intent;scheme=coupang;end",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "other-scheme" },
  },
  {
    note: "javascript 스킴",
    url: "javascript:alert(1)",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "other-scheme" },
  },
  {
    note: "itms-apps",
    url: "itms-apps://apps.apple.com/app/id1",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "other-scheme" },
  },
  {
    note: "about:blank",
    url: "about:blank",
    isTopFrame: false,
    expected: allow,
  },
  {
    note: "data",
    url: "data:text/html,hi",
    isTopFrame: false,
    expected: allow,
  },
  {
    note: "blob",
    url: "blob:https://www.coupang.com/123",
    isTopFrame: false,
    expected: allow,
  },
  {
    note: "스킴 없음",
    url: "www.coupang.com/vp/products/1",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "bad-url" },
  },
  // 쿠팡 안 (막지 않음, 397행 ③)
  {
    note: "상품 화면",
    url: "https://www.coupang.com/vp/products/7311127161?itemId=1&vendorItemId=2",
    isTopFrame: true,
    expected: allow,
  },
  {
    note: "로그인",
    url: "https://login.coupang.com/login/login.pang",
    isTopFrame: true,
    expected: allow,
  },
  {
    note: "장바구니",
    url: "https://cart.coupang.com/cartView.pang",
    isTopFrame: true,
    expected: allow,
  },
  {
    note: "주문·결제",
    url: "https://checkout.coupang.com/order",
    isTopFrame: true,
    expected: allow,
  },
  {
    note: "m.coupang.com",
    url: "https://m.coupang.com/",
    isTopFrame: true,
    expected: allow,
  },
  {
    note: "포트 있는 쿠팡",
    url: "https://www.coupang.com:443/",
    isTopFrame: true,
    expected: allow,
  },
  {
    note: "대문자 호스트",
    url: "https://WWW.COUPANG.COM/",
    isTopFrame: true,
    expected: allow,
  },
  // 쿠팡 밖 메인 프레임
  {
    note: "쿠팡 밖 https",
    url: "https://www.example.com/",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "outside-coupang" },
  },
  {
    note: "쿠팡 밖 http",
    url: "http://www.example.com/",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "outside-coupang" },
  },
  {
    note: "비슷한 호스트",
    url: "https://www.coupang.com.evil.example/vp/products/1",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "outside-coupang" },
  },
  {
    note: "앞에 붙인 호스트",
    url: "https://evilcoupang.com/",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "outside-coupang" },
  },
  {
    note: "사용자 정보로 속인 호스트",
    url: "https://www.coupang.com@evil.example/",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "outside-coupang" },
  },
  {
    note: "경로의 @ (React Native URL이 쿠팡으로 잘못 읽는 꼴)",
    url: "https://evil.example/@www.coupang.com/",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "outside-coupang" },
  },
  {
    note: "역슬래시",
    url: "https://evil.example\\@www.coupang.com/",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "outside-coupang" },
  },
  {
    note: "가짜 카드사 결제 주소",
    url: "https://pay.card-company.example/auth",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "outside-coupang" },
  },
  // 새 창 요청(검색 결과 누름 → window.open, 12-10 실제 쿠팡 기록): 라이브러리가 같은 웹뷰로 loadRequest하고 그 load가 메인 프레임으로 온다
  {
    note: "새 창 요청 → 상품(검색에서 온 질문 꼬리)",
    url: "https://www.coupang.com/vp/products/1271064981?itemId=2743467546&vendorItemId=70733487961&q=%EA%B3%84%EB%9E%80&sourceType=search&rank=7",
    isTopFrame: true,
    expected: allow,
  },
  {
    note: "새 창 요청 → 쿠팡 밖",
    url: "https://evil.example/y",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "outside-coupang" },
  },
  {
    note: "새 창 요청 → coupang://",
    url: "coupang://cart",
    isTopFrame: true,
    expected: { kind: "cancel", reason: "coupang-app-scheme" },
  },
  // 쿠팡 밖 iframe은 막지 않음 (화면 안 조각)
  {
    note: "쿠팡 밖 iframe",
    url: "https://ads.example/frame",
    isTopFrame: false,
    expected: allow,
  },
];
