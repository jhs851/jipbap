import {
  canSaveInApp,
  type PanelState,
  panelStateOf,
  type SaveTarget,
  saveBarOf,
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
});

describe("55.14-3 안 A: 한 줄 막대의 글 덩어리와 단추", () => {
  const PAGE = { href: PRODUCT, productName: NAME };
  const target = (
    saved: SaveTarget["saved"],
    amount: SaveTarget["amount"] = { kind: "unit", unit: "g" },
  ): SaveTarget => ({
    ingredientId: 1,
    name: "목살",
    searchUrl: SEARCH,
    saved,
    amount,
  });
  const bar = (
    state: PanelState,
    saved: SaveTarget["saved"],
    extra: {
      removing?: boolean;
      removeFailed?: boolean;
      amount?: SaveTarget["amount"];
    } = {},
  ) =>
    saveBarOf({
      state,
      target: target(saved, extra.amount),
      removing: extra.removing ?? false,
      removeFailed: extra.removeFailed ?? false,
    });

  it("저장한 상품이 없으면: 여는 중·상품 화면이 아님·읽는 중은 단추 없음 (누를 수 없는 저장 단추를 두지 않는다)", () => {
    expect(bar({ kind: "opening" }, null)).toEqual({
      content: { kind: "progress", text: "쿠팡 화면을 여는 중…" },
      action: null,
    });
    expect(bar({ kind: "not-product" }, null)).toEqual({
      content: {
        kind: "statement",
        text: "상품을 눌러 상품 화면을 열면 저장할 수 있습니다.",
      },
      action: null,
    });
    expect(bar({ kind: "reading" }, null).action).toBeNull();
  });

  it('저장한 상품이 있으면 같은 세 상태에 "…"(고치기 없음)', () => {
    for (const state of [
      { kind: "opening" },
      { kind: "not-product" },
      { kind: "reading" },
    ] as const) {
      expect(bar(state, SAVED).action).toEqual({ kind: "menu", fix: false });
    }
  });

  it('상품 화면: 지금 보는 상품 + 이 상품 저장 / 다른 상품 + 이 상품으로 바꾸기("…" 없음)', () => {
    expect(bar({ kind: "new", page: PAGE }, null)).toEqual({
      content: {
        kind: "product",
        label: "지금 보는 상품",
        name: NAME,
        spoken: `지금 보는 상품, ${NAME}`,
      },
      action: { kind: "save" },
    });
    expect(bar({ kind: "other", page: PAGE }, SAVED)).toEqual({
      content: {
        kind: "product",
        label: "저장한 상품과 다른 상품",
        name: NAME,
        spoken: `저장한 상품과 다른 상품, ${NAME}`,
      },
      action: { kind: "change" },
    });
  });

  it('같은 상품: 라벨에 1개의 양, "…"에 고치기 (분량 없음·단위 없음이면 고치기 없음)', () => {
    expect(bar({ kind: "same", page: PAGE }, SAVED)).toEqual({
      content: {
        kind: "product",
        label: "저장한 상품 · 1개 500 g",
        name: NAME,
        spoken: `저장한 상품, 1개 500 g, ${NAME}`,
      },
      action: { kind: "menu", fix: true },
    });
    const noAmount = bar({ kind: "same", page: PAGE }, SAVED, {
      amount: { kind: "no_amount" },
    });
    expect(noAmount.content).toMatchObject({
      label: "저장한 상품 · 1개의 양 없음",
    });
    expect(noAmount.action).toEqual({ kind: "menu", fix: false });
    expect(
      bar({ kind: "same", page: PAGE }, SAVED, { amount: { kind: "unitless" } })
        .content,
    ).toMatchObject({ label: "저장한 상품 · 수량은 직접" });
  });

  it("이름을 읽지 못함: 실패 줄 + 새로 고치기", () => {
    expect(bar({ kind: "name-unread" }, SAVED)).toEqual({
      content: {
        kind: "failure",
        text: "상품 이름을 읽지 못해 저장할 수 없습니다.",
      },
      action: { kind: "reload" },
    });
  });

  it('지우는 중은 단추 없음, 지우기 실패는 "…"(다시 지우기) — 다른 상품·이름을 읽지 못함은 제 단추가 먼저', () => {
    expect(
      bar({ kind: "same", page: PAGE }, SAVED, { removing: true }),
    ).toEqual({
      content: { kind: "progress", text: "저장한 상품을 지우는 중…" },
      action: null,
    });
    expect(bar({ kind: "not-product" }, SAVED, { removeFailed: true })).toEqual(
      {
        content: {
          kind: "failure",
          text: "지우지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
        },
        action: { kind: "menu", fix: false },
      },
    );
    expect(
      bar({ kind: "other", page: PAGE }, SAVED, { removeFailed: true }).action,
    ).toEqual({ kind: "change" });
  });
});
