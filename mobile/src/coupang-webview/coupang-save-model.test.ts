import {
  canSaveInApp,
  currentSavedLineOf,
  panelStateOf,
  savedAmountLineOf,
} from "./coupang-save-model";

// F3-51 (design-v3 55.0·55.4): 저장 입구가 보이는 사람, 아래 판 일곱 상태, 판의 저장한 상품 줄
const SEARCH = "https://www.coupang.com/np/search?q=%EB%AA%A9%EC%82%B4";
const PRODUCT = "https://www.coupang.com/vp/products/7001?itemId=1";
const SAME_OTHER_TAB = "https://www.coupang.com/vp/products/7001?itemId=2";
const OTHER = "https://www.coupang.com/vp/products/7009";
const NAME = "곰곰 국내산 돼지 목살 구이용 500g";
const SAVED = { url: PRODUCT, unitAmount: 500, productName: NAME };

describe("F3-51 1·6번: 저장 입구는 자동 담기가 켜진 사람만 (동의 전 포함)", () => {
  it.each([
    [{ state: "on", consentVersion: "2026-12-09" }, true],
    [{ state: "consent_required", consentVersion: "2026-12-09" }, true],
    [{ state: "consent_required", consentVersion: null }, false],
    [{ state: "off", consentVersion: "2026-12-09" }, false],
    [null, false],
  ] as const)("%j → %s", (autoCart, expected) => {
    expect(canSaveInApp(autoCart)).toBe(expected);
  });
});

describe("55.4 아래 판 상태", () => {
  const base = {
    url: PRODUCT,
    loading: false,
    page: null,
    pageWaitOver: false,
    saved: null,
  };

  it("여는 중: 처음(주소 없음)·싣는 중", () => {
    expect(panelStateOf({ ...base, url: null })).toEqual({ kind: "opening" });
    expect(panelStateOf({ ...base, loading: true })).toEqual({
      kind: "opening",
    });
  });

  it("상품 화면이 아님: 검색 결과·장바구니 (F3-51 2번)", () => {
    expect(panelStateOf({ ...base, url: SEARCH })).toEqual({
      kind: "not-product",
    });
    expect(
      panelStateOf({ ...base, url: "https://cart.coupang.com/cartView.pang" }),
    ).toEqual({ kind: "not-product" });
  });

  it("이름을 읽는 중 → 기다림이 지나면 이름을 읽지 못함", () => {
    expect(panelStateOf(base)).toEqual({ kind: "reading" });
    expect(panelStateOf({ ...base, pageWaitOver: true })).toEqual({
      kind: "name-unread",
    });
  });

  it("이름 없이 온 save-page는 이름을 읽지 못함 (F3-51 4번)", () => {
    expect(
      panelStateOf({ ...base, page: { href: PRODUCT, productName: null } }),
    ).toEqual({ kind: "name-unread" });
  });

  it("다른 상품의 save-page는 쓰지 않는다 (아직 읽는 중)", () => {
    expect(
      panelStateOf({ ...base, page: { href: OTHER, productName: NAME } }),
    ).toEqual({ kind: "reading" });
  });

  it("저장한 상품 없음 / 다른 상품 / 같은 상품(크기 탭이 달라도 같은 상품 번호)", () => {
    const page = { href: PRODUCT, productName: NAME };
    expect(panelStateOf({ ...base, page })).toEqual({ kind: "new", page });
    expect(
      panelStateOf({
        ...base,
        page,
        saved: { ...SAVED, url: OTHER },
      }),
    ).toEqual({ kind: "other", page });
    expect(
      panelStateOf({
        ...base,
        url: SAME_OTHER_TAB,
        page: { href: SAME_OTHER_TAB, productName: NAME },
        saved: SAVED,
      }).kind,
    ).toBe("same");
  });

  it("save-page가 싣기 끝보다 먼저 와도 쓴다", () => {
    expect(
      panelStateOf({
        ...base,
        loading: true,
        page: { href: PRODUCT, productName: NAME },
      }).kind,
    ).toBe("new");
  });
});

describe("55.4 판의 저장한 상품 줄", () => {
  const g = { kind: "unit", unit: "g" } as const;

  it("같은 상품: 1개 500 g / 1개의 양 없음 / 수량은 직접", () => {
    expect(savedAmountLineOf(g, 500)).toBe("1개 500 g");
    expect(savedAmountLineOf({ kind: "no_amount" }, null)).toBe(
      "1개의 양 없음",
    );
    expect(savedAmountLineOf({ kind: "unitless" }, null)).toBe("수량은 직접");
    expect(savedAmountLineOf({ kind: "unit", unit: "모" }, 1)).toBe("1개 1모");
  });

  it("다른 상품: 저장한 이름(없으면 이름 없음) · 1개의 양 (분량 없음·단위 없음이면 뺌)", () => {
    expect(currentSavedLineOf(g, SAVED)).toBe(
      `지금 저장한 상품: ${NAME} · 1개 500 g`,
    );
    expect(currentSavedLineOf(g, { ...SAVED, productName: null })).toBe(
      "지금 저장한 상품: 이름 없음 · 1개 500 g",
    );
    expect(
      currentSavedLineOf({ kind: "no_amount" }, { ...SAVED, unitAmount: null }),
    ).toBe(`지금 저장한 상품: ${NAME}`);
  });
});
