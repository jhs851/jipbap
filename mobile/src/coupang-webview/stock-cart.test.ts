import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import { allCartEntryOf } from "./all-cart-entry";
import { cartExcludedOf, cartRunItemsOf } from "./cart-run-items";
import { excludedLineOf } from "./cart-run-text";
import {
  PRODUCT,
  STOCK_ID,
  stockCartExample,
  withItems,
} from "./testing/stock-cart-example";

// F3-73 (바-11, design-v2 20.15 "단추"·"빠지는 품목의 셈", design-v3 54.2·54.19): 단추 대상·재고 확인 줄·빠지는 품목의 셈
const ON = { state: "on", consentVersion: "2026-12-09" } as const;
const OLIVE_CARTED = new Set<number>([STOCK_ID.oliveOil]);

function itemsOf(list = stockCartExample()): ShoppingItemView[] {
  return list.categories.flatMap((category) => [...category.items]);
}

const homeOf = (item: ShoppingItemView) => item.haveAtHome;
const names = (items: readonly ShoppingItemView[]) =>
  items.map((item) => item.name);

function entryOf(items: ShoppingItemView[], carted = OLIVE_CARTED) {
  return allCartEntryOf({
    autoCart: ON,
    items,
    haveAtHomeOf: homeOf,
    cartedToday: carted,
  });
}

function lineOf(
  items: ShoppingItemView[],
  carted = OLIVE_CARTED,
  zeroStockRows = 0,
) {
  const base = cartExcludedOf({
    items,
    haveAtHomeOf: homeOf,
    cartedToday: carted,
  });
  return excludedLineOf(
    { ...base, stock: base.stock + zeroStockRows, skipped: 0 },
    true,
  );
}

const atHome = (ids: number[]) => (item: ShoppingItemView) =>
  ids.includes(item.ingredientId) ? { ...item, haveAtHome: true } : item;
const noProduct = (ids: number[]) => (item: ShoppingItemView) =>
  ids.includes(item.ingredientId) ? { ...item, coupangProduct: null } : item;

describe("allCartEntryOf — 단추 n과 재고 확인 줄 m (54.2)", () => {
  it("계산 예: n = 2(목살·두부), m = 김치·단백질 파우더 — n에 m을 세지 않는다", () => {
    const entry = entryOf(itemsOf());
    expect(entry).toMatchObject({ kind: "on", empty: null });
    if (entry.kind !== "on") throw new Error();
    expect(names(entry.targets)).toEqual(["목살", "두부"]);
    expect(names(entry.stockTargets)).toEqual(["김치", "단백질 파우더"]);
  });

  it("목살·두부 집에 있음 → n = 0, m = 2, 누를 수 있음(empty null)", () => {
    const entry = entryOf(
      itemsOf(withItems(stockCartExample(), atHome([1, 2]))),
    );
    if (entry.kind !== "on") throw new Error();
    expect(entry.targets).toHaveLength(0);
    expect(names(entry.stockTargets)).toEqual(["김치", "단백질 파우더"]);
    expect(entry.empty).toBeNull();
  });

  it("목살·두부 오늘 담음 → '모두 담았습니다'로 막히지 않는다", () => {
    const entry = entryOf(itemsOf(), new Set([1, 2, STOCK_ID.oliveOil]));
    if (entry.kind !== "on") throw new Error();
    expect(entry.targets).toHaveLength(0);
    expect(entry.stockTargets).toHaveLength(2);
    expect(entry.empty).toBeNull();
  });

  it("상시 재고 상품만 저장한 계정 → 누를 수 있음", () => {
    const entry = entryOf(
      itemsOf(withItems(stockCartExample(), noProduct([1, 2]))),
    );
    if (entry.kind !== "on") throw new Error();
    expect(entry.targets).toHaveLength(0);
    expect(entry.stockTargets).toHaveLength(2);
    expect(entry.empty).toBeNull();
  });

  it("n = 0·m = 0 이유 셋은 상시 재고까지 넣어 판단한다 (54.19 ③-1·③-2)", () => {
    const stockOnly = withItems(stockCartExample(), noProduct([1, 2]));
    const allHomeButOlive = withItems(
      stockOnly,
      atHome([STOCK_ID.kimchi, STOCK_ID.powder]),
    );
    expect(entryOf(itemsOf(allHomeButOlive))).toMatchObject({
      empty: "all-carted",
      targets: [],
      stockTargets: [],
    });
    const allHome = withItems(allHomeButOlive, atHome([STOCK_ID.oliveOil]));
    expect(entryOf(itemsOf(allHome))).toMatchObject({ empty: "nothing" });
    const noneSaved = withItems(
      stockCartExample(),
      noProduct([
        1,
        2,
        STOCK_ID.kimchi,
        STOCK_ID.powder,
        STOCK_ID.gochujang,
        STOCK_ID.oliveOil,
      ]),
    );
    expect(entryOf(itemsOf(noneSaved))).toMatchObject({ empty: "no-saved" });
  });

  it("꺼짐·문구 버전 없는 동의 전이면 재고 확인 줄이 있어도 단추가 없다 (13번)", () => {
    for (const autoCart of [
      { state: "off", consentVersion: null },
      { state: "consent_required", consentVersion: null },
      null,
    ] as const) {
      expect(
        allCartEntryOf({
          autoCart,
          items: itemsOf(),
          haveAtHomeOf: homeOf,
          cartedToday: OLIVE_CARTED,
        }),
      ).toEqual({ kind: "none" });
    }
  });
});

describe("cartRunItemsOf — 재고 확인 줄 (54.5)", () => {
  it("일반 줄 먼저(계산값), 그 뒤 재고 확인 줄(0, 계산값 없음, 단위 개, 1개의 양 없음)", () => {
    const entry = entryOf(itemsOf());
    if (entry.kind !== "on") throw new Error();
    const items = cartRunItemsOf(entry.targets, entry.stockTargets);
    expect(
      items.map(({ name, count, original, stockCheck }) => ({
        name,
        count,
        original,
        stockCheck,
      })),
    ).toEqual([
      { name: "목살", count: 2, original: 2, stockCheck: false },
      { name: "두부", count: 4, original: 4, stockCheck: false },
      { name: "김치", count: 0, original: 0, stockCheck: true },
      { name: "단백질 파우더", count: 0, original: 0, stockCheck: true },
    ]);
    // 단백질 파우더는 단위가 스쿱이어도 담는 단위는 개, 1개의 양을 쓰지 않는다 (★33)
    expect(items[3]).toMatchObject({
      cartUnit: "개",
      itemUnit: null,
      unitAmount: null,
      productUrl: PRODUCT.powder,
      productId: "7004",
      savedName: "단백질 파우더 상품",
    });
  });

  it("상시 재고를 대상(targets)으로 받아도 일반 줄로 만들지 않는다", () => {
    const stockItem = itemsOf().find((item) => item.name === "김치");
    if (stockItem === undefined) throw new Error();
    expect(cartRunItemsOf([stockItem], [])).toEqual([]);
  });
});

describe("cartExcludedOf — 빠지는 품목의 셈 (20.15 표, 54.19)", () => {
  it("계산 예: 재고 확인 4(김치·단백질 파우더 0인 줄 2 + 다진마늘, 소금·후추 2), 집에 있음 1, 이미 담은 품목 1, 뒤 안내 없음", () => {
    const items = itemsOf();
    expect(
      cartExcludedOf({
        items,
        haveAtHomeOf: homeOf,
        cartedToday: OLIVE_CARTED,
      }),
    ).toEqual({ stock: 2, noProduct: 0, home: 1, already: 1 });
    expect(lineOf(items, OLIVE_CARTED, 2)).toBe(
      "빠지는 품목: 재고 확인 4, 집에 있음 1, 이미 담은 품목 1.",
    );
    // 김치를 올리면 재고 확인 3 (3번)
    expect(lineOf(items, OLIVE_CARTED, 1)).toBe(
      "빠지는 품목: 재고 확인 3, 집에 있음 1, 이미 담은 품목 1.",
    );
  });

  it("6번: 고추장 체크를 풀면 0인 줄이 되어 재고 확인 5, 이미 담은 품목 1", () => {
    const items = itemsOf(
      withItems(stockCartExample(), (item) =>
        item.ingredientId === STOCK_ID.gochujang
          ? { ...item, haveAtHome: false }
          : item,
      ),
    );
    expect(lineOf(items, OLIVE_CARTED, 3)).toBe(
      "빠지는 품목: 재고 확인 5, 이미 담은 품목 1.",
    );
  });

  it("11번 둘째·셋째·넷째 경우", () => {
    expect(
      lineOf(
        itemsOf(withItems(stockCartExample(), atHome([1, 2]))),
        OLIVE_CARTED,
        2,
      ),
    ).toBe("빠지는 품목: 재고 확인 4, 집에 있음 3, 이미 담은 품목 1.");
    expect(lineOf(itemsOf(), new Set([1, 2, STOCK_ID.oliveOil]), 2)).toBe(
      "빠지는 품목: 재고 확인 4, 집에 있음 1, 이미 담은 품목 3.",
    );
    expect(
      lineOf(
        itemsOf(withItems(stockCartExample(), noProduct([1, 2]))),
        OLIVE_CARTED,
        2,
      ),
    ).toBe(
      "빠지는 품목: 재고 확인 4, 상품을 저장하지 않은 품목 2, 집에 있음 1, 이미 담은 품목 1. 상품을 저장하지 않은 품목은 장보기 품목의 쿠팡 버튼으로 열어 직접 담아 주세요.",
    );
  });

  it("상품을 저장하지 않은 상시 재고는 집에 있음이어도 재고 확인에 센다 (① 차례)", () => {
    const items = itemsOf(
      withItems(stockCartExample(), atHome([STOCK_ID.garlic])),
    );
    expect(
      cartExcludedOf({
        items,
        haveAtHomeOf: homeOf,
        cartedToday: OLIVE_CARTED,
      }),
    ).toEqual({ stock: 2, noProduct: 0, home: 1, already: 1 });
  });

  it("'확인 필요'로 끝난 상시 재고(담은 기록에 있음)는 이미 담은 품목", () => {
    const items = itemsOf();
    expect(
      cartExcludedOf({
        items,
        haveAtHomeOf: homeOf,
        cartedToday: new Set([STOCK_ID.oliveOil, STOCK_ID.kimchi]),
      }),
    ).toMatchObject({ already: 2 });
  });
});
