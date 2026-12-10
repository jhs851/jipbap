import { CART_INJECT_SOURCE } from "./generated/cart-inject";
import { SAVE_INJECT_SOURCE } from "./generated/save-inject";

/**
 * F3-46 3번 (399행 Q-W3 B): 주입 파일을 그대로 돌려, 상품 화면이 아닌 주소에서는 `location.href` 하나만 읽고
 * 그 밖의 전역(document·window·저장소·쿠키·메시지 통로)에 한 번도 닿지 않는지 본다. 전역은 닿으면 기록하는 대역이다.
 */
function runInjected(source: string, href: string) {
  const touched: string[] = [];
  const posted: string[] = [];
  /** 주입 파일이 걸어 둔 다음 확인 (돌리지 않고 센다) */
  const scheduled: number[] = [];
  const watch = (name: string, target: object = {}): object =>
    new Proxy(target, {
      get(object, key) {
        touched.push(`${name}.${String(key)}`);
        return Reflect.get(object, key);
      },
      set(object, key, value) {
        touched.push(`${name}.${String(key)}=`);
        return Reflect.set(object, key, value);
      },
    });
  const location = new Proxy(
    { href },
    {
      get(object, key) {
        if (key !== "href") touched.push(`location.${String(key)}`);
        return Reflect.get(object, key);
      },
    },
  );
  const sandbox: Record<string, unknown> = {
    location,
    // 상품 이름 h1 하나만 있고 덮개는 없는 문서 (F3-51: 저장 파일이 이름을 읽는다, SB3-03 10번 2: 덮개를 찾는다)
    document: watch("document", {
      querySelector: () => null,
      querySelectorAll: () => [{ textContent: " 가짜 상품 " }],
    }),
    localStorage: watch("localStorage"),
    sessionStorage: watch("sessionStorage"),
    indexedDB: watch("indexedDB"),
    navigator: watch("navigator"),
    fetch: watch("fetch", () => undefined),
    XMLHttpRequest: watch("XMLHttpRequest", () => undefined),
    setTimeout,
    JSON,
  };
  const ReactNativeWebView = {
    postMessage: (data: string) => posted.push(data),
  };
  sandbox.window = new Proxy(
    {
      location,
      ReactNativeWebView,
      addEventListener: () => undefined,
      setTimeout: (_run: () => void, ms: number) => scheduled.push(ms),
    },
    {
      get(object, key) {
        touched.push(`window.${String(key)}`);
        return Reflect.get(object, key);
      },
    },
  );
  // 주입 파일이 쓸 수 있는 전역을 모두 대역으로 가린 채 돌린다
  const names = Object.keys(sandbox);
  new Function(...names, source)(...names.map((name) => sandbox[name]));
  return { touched, posted, scheduled };
}

const SEARCH = "https://www.coupang.com/np/search?q=%EB%91%90%EB%B6%80";

const NOT_PRODUCT = [
  "https://login.coupang.com/login/login.pang",
  "https://login.coupang.com/login/login.pang?rtnUrl=https%3A%2F%2Fwww.coupang.com%2Fvp%2Fproducts%2F1",
  "https://cart.coupang.com/cartView.pang",
  "https://checkout.coupang.com/order?vp/products/1",
  "https://www.coupang.com/",
  "https://m.coupang.com/vp/products/1",
  "https://www.coupang.com.evil.example/vp/products/1",
  "about:blank",
];

describe("F3-46 3번: 주소 가드 — 상품 화면이 아니면 아무것도 읽거나 보내지 않는다", () => {
  it.each([
    ...NOT_PRODUCT.flatMap((href) => [
      ["담기", href],
      ["저장", href],
    ]),
    // 검색 화면은 담기 파일만 아무것도 하지 않는다 (저장 파일은 덮개 X를 찾는다, 아래)
    ["담기", SEARCH],
  ])(
    "%s 주입 파일, %s → location.href 말고 닿은 곳 0, 메시지 0",
    (kind, href) => {
      const { touched, posted } = runInjected(
        kind === "담기" ? CART_INJECT_SOURCE : SAVE_INJECT_SOURCE,
        href,
      );
      expect(touched).toEqual([]);
      expect(posted).toEqual([]);
    },
  );

  it("(대조) 상품 화면이면 담기 파일은 준비 메시지를, 저장 파일은 주소를 보낸다", () => {
    const href = "https://www.coupang.com/vp/products/7311127161?itemId=1";
    const cart = runInjected(CART_INJECT_SOURCE, href);
    expect(cart.posted.map((data) => JSON.parse(data))).toEqual([
      { v: 1, kind: "cart-ready", href },
    ]);
    const save = runInjected(SAVE_INJECT_SOURCE, href);
    expect(save.posted.map((data) => JSON.parse(data))).toEqual([
      { v: 1, kind: "save-page", href, productName: "가짜 상품" },
    ]);
    // 저장 파일이 상품 화면의 document에서 닿는 곳은 덮개 찾기(SB3-03 10번 2)와 상품 이름 h1 찾기뿐이다 (F3-51 3번)
    expect(save.touched.filter((key) => key.startsWith("document"))).toEqual([
      "document.querySelector",
      "document.querySelectorAll",
    ]);
  });

  it("저장 파일, 검색 화면 → 덮개 X만 찾고(없으면 0.2초 뒤 다시) 메시지 0, 상품 이름은 읽지 않는다 (SB3-03 10번 2)", () => {
    const { touched, posted, scheduled } = runInjected(
      SAVE_INJECT_SOURCE,
      SEARCH,
    );
    expect(posted).toEqual([]);
    expect(touched.filter((key) => key.startsWith("document"))).toEqual([
      "document.querySelector",
    ]);
    expect(scheduled).toEqual([200]);
  });
});
