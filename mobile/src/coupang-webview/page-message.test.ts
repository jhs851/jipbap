import { CART_INJECT_SOURCE } from "./generated/cart-inject";
import { SAVE_INJECT_SOURCE } from "./generated/save-inject";
import {
  acceptPageMessage,
  PRODUCT_PAGE_PATTERN,
  productIdOfPage,
} from "./page-message";

const PRODUCT = "https://www.coupang.com/vp/products/7311127161?itemId=1";
const cart = { kind: "cart", productId: "7311127161" } as const;
const save = { kind: "save" } as const;
const json = (value: unknown) => JSON.stringify(value);

const outcome = {
  v: 1,
  kind: "cart-outcome",
  runId: "r1",
  outcome: {
    kind: "done",
    openedName: "목우촌 국내산 소고기 실속 등심 구이용 (냉장), 1kg, 1개",
    parts: [{ size: 1000, count: 1, bundle: null, result: "added" }],
    sizeNotChosen: false,
    notTried: [],
  },
  plan: [{ size: 1000, count: 1 }],
  sizeNames: [{ size: 1000, name: "1kg" }],
  noCartParts: false,
};

describe("F3-46 3번 완화: 앱은 상품 화면 프레임의 검사된 메시지만 받는다", () => {
  it("앱의 상품 화면 식이 주입 파일 맨 앞 가드와 같다", () => {
    const guard =
      /^\(function \(\) \{\n {2}if \(!(\/.+?\/)\.test\(location\.href\)(?:\) return;| && )/;
    for (const source of [CART_INJECT_SOURCE, SAVE_INJECT_SOURCE]) {
      const injected = guard.exec(source)?.[1];
      expect(injected).toBe(
        PRODUCT_PAGE_PATTERN.toString().replace("(\\d+)", "\\d+"),
      );
    }
  });

  it("담기: 그 품목의 상품 화면에서 온 결과를 받는다", () => {
    expect(
      acceptPageMessage({ data: json(outcome), url: PRODUCT }, cart),
    ).toEqual(outcome);
  });

  it.each([
    ["로그인 화면", "https://login.coupang.com/login/login.pang"],
    ["장바구니", "https://cart.coupang.com/cartView.pang"],
    ["결제", "https://checkout.coupang.com/order"],
    ["다른 상품", "https://www.coupang.com/vp/products/999"],
    [
      "비슷한 호스트",
      "https://www.coupang.com.evil.example/vp/products/7311127161",
    ],
    ["빈 주소 (#4054)", ""],
  ])("담기: %s 프레임에서 온 메시지는 버린다", (_name, url) => {
    expect(acceptPageMessage({ data: json(outcome), url }, cart)).toBeNull();
  });

  it.each([
    ["JSON 아님", "added"],
    ["모르는 종류", json({ v: 1, kind: "cart-click", runId: "r1" })],
    ["판 다름", json({ ...outcome, v: 2 })],
    ["모르는 칸 (누르기 지시)", json({ ...outcome, press: "#cart" })],
    [
      "결과 값이 모름",
      json({
        ...outcome,
        outcome: {
          ...outcome.outcome,
          parts: [{ size: null, count: 1, bundle: null, result: "paid" }],
        },
      }),
    ],
    [
      "저장 메시지를 담기 웹뷰로",
      json({ v: 1, kind: "save-page", href: PRODUCT }),
    ],
  ])("담기: %s → 버린다", (_name, data) => {
    expect(acceptPageMessage({ data, url: PRODUCT }, cart)).toBeNull();
  });

  it("담기: cart-ready의 주소가 보낸 프레임과 다른 상품이면 버린다", () => {
    const data = json({
      v: 1,
      kind: "cart-ready",
      href: "https://www.coupang.com/vp/products/999",
    });
    expect(acceptPageMessage({ data, url: PRODUCT }, cart)).toBeNull();
  });

  it("저장: 어느 상품 화면이든 save-page를 받고, 상품 화면이 아닌 프레임은 버린다", () => {
    const data = json({
      v: 1,
      kind: "save-page",
      href: PRODUCT,
      productName: "곰곰 무항생제 신선한 왕란 30구",
    });
    expect(acceptPageMessage({ data, url: PRODUCT }, save)).toEqual({
      v: 1,
      kind: "save-page",
      href: PRODUCT,
      productName: "곰곰 무항생제 신선한 왕란 30구",
    });
    expect(
      acceptPageMessage(
        { data, url: "https://www.coupang.com/np/search?q=a" },
        save,
      ),
    ).toBeNull();
    expect(
      acceptPageMessage({ data: json(outcome), url: PRODUCT }, save),
    ).toBeNull();
  });

  it("저장: 이름을 읽지 못한 save-page(null)와 다시 읽은 save-name을 받는다 (F3-51)", () => {
    const unread = json({
      v: 1,
      kind: "save-page",
      href: PRODUCT,
      productName: null,
    });
    expect(acceptPageMessage({ data: unread, url: PRODUCT }, save)).toEqual({
      v: 1,
      kind: "save-page",
      href: PRODUCT,
      productName: null,
    });
    const reread = json({
      v: 1,
      kind: "save-name",
      href: PRODUCT,
      productName: "다시 읽은 이름",
    });
    expect(acceptPageMessage({ data: reread, url: PRODUCT }, save)).toEqual({
      v: 1,
      kind: "save-name",
      href: PRODUCT,
      productName: "다시 읽은 이름",
    });
    // 담기 웹뷰는 저장 메시지를 받지 않고, 이름이 없는 옛 모양·다른 상품 주소는 버린다
    expect(acceptPageMessage({ data: reread, url: PRODUCT }, cart)).toBeNull();
    expect(
      acceptPageMessage(
        {
          data: json({ v: 1, kind: "save-page", href: PRODUCT }),
          url: PRODUCT,
        },
        save,
      ),
    ).toBeNull();
    expect(
      acceptPageMessage(
        {
          data: json({
            v: 1,
            kind: "save-name",
            href: "https://www.coupang.com/vp/products/999",
            productName: "다른 상품",
          }),
          url: PRODUCT,
        },
        save,
      ),
    ).toBeNull();
  });

  it("너무 긴 메시지는 읽지 않는다", () => {
    expect(
      acceptPageMessage({ data: "x".repeat(100_001), url: PRODUCT }, cart),
    ).toBeNull();
  });

  it.each([
    [PRODUCT, "7311127161"],
    ["https://www.coupang.com/vp/products/1#x", "1"],
    ["https://www.coupang.com/vp/products/1abc", null],
    ["https://m.coupang.com/vp/products/1", null],
  ])("상품 번호 %s → %s", (href, id) => {
    expect(productIdOfPage(href)).toBe(id);
  });
});
