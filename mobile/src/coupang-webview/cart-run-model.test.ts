import type { MobileCartPart } from "../../../extension/src/mobile-cart/mobile-cart-step.ts";
import {
  type CartRunItem,
  type CartRunRow,
  cartedIdsOf,
  type ItemEnd,
  itemResultOf,
  remainWhyOf,
  stopReasonOf,
  tallyOf,
} from "./cart-run-model";
import {
  excludedLineOf,
  resultRowLabelOf,
  resultRowOf,
  resultTitleOf,
} from "./cart-run-text";

function itemOf(overrides: Partial<CartRunItem> = {}): CartRunItem {
  return {
    ingredientId: 1,
    name: "등심",
    count: 5,
    original: 5,
    cartUnit: "개",
    itemUnit: "g",
    unitAmount: 200,
    productUrl: "https://www.coupang.com/vp/products/7001",
    productId: "7001",
    ...overrides,
  };
}

const part = (
  size: number | null,
  count: number,
  result: MobileCartPart["result"] = "added",
  bundle: MobileCartPart["bundle"] = null,
): MobileCartPart => ({ size, count, bundle, result });

function done(
  parts: MobileCartPart[],
  extra: Partial<ItemEnd> & {
    sizeNotChosen?: boolean;
    notTried?: ItemEnd["plan"];
  } = {},
): ItemEnd {
  return {
    outcome: {
      kind: "done",
      parts,
      sizeNotChosen: extra.sizeNotChosen ?? false,
      notTried: extra.notTried ?? [],
    },
    plan: extra.plan ?? [],
    sizeNames: extra.sizeNames ?? [
      { size: 1000, name: "1kg" },
      { size: 200, name: "200g" },
    ],
    noCartParts: extra.noCartParts ?? false,
  };
}

function rowOf(
  item: CartRunItem,
  end: ItemEnd,
  why: "stopped" | "left_app" = "stopped",
) {
  return resultRowOf(item, itemResultOf(end, why));
}

describe("F3-48 12번 — 결과 줄 (design-v2 20.15 담은 모양·실패 이유, 54.8)", () => {
  it("크기를 쓰지 않음: {개수}{수량 단위}", () => {
    const row = rowOf(
      itemOf({ name: "목살", itemUnit: null }),
      done([part(null, 5)]),
    );
    expect(row).toEqual({ mark: "added", line: "목살 · 5개", extras: [] });
  });

  it("크기 둘: 쿠팡 탭 이름 그대로, 큰 것부터 ' + '", () => {
    const row = rowOf(itemOf(), done([part(1000, 1), part(200, 1)]));
    expect(row.line).toBe("등심 · 1kg 1개 + 200g 1개");
  });

  it("묶음 옵션(계산 예 카)과 크기 안의 묶음", () => {
    const tofu = itemOf({
      name: "두부",
      cartUnit: "모",
      itemUnit: "모",
      unitAmount: 1,
    });
    expect(
      rowOf(
        tofu,
        done([part(null, 4, "added", { size: 2, unit: "모" })], {
          sizeNames: [],
        }),
      ).line,
    ).toBe("두부 · 2모 묶음 2개");
    const egg = itemOf({ name: "계란", itemUnit: "구", unitAmount: 15 });
    expect(
      rowOf(
        egg,
        done([part(30, 2, "added", { size: 2, unit: "개" }), part(15, 1)], {
          sizeNames: [
            { size: 30, name: "30구" },
            { size: 15, name: "15구" },
          ],
        }),
      ).line,
    ).toBe("계란 · 30구 2개 묶음 1개 + 15구 1개");
  });

  it("크기를 고르지 못함: 담음 + warn 덧붙임", () => {
    const row = rowOf(
      itemOf({ name: "목살" }),
      done([part(null, 5)], { sizeNotChosen: true }),
    );
    expect(row.extras).toEqual([
      { text: "크기를 고르지 못해 열린 화면 그대로 담았습니다.", tone: "warn" },
    ]);
  });

  it("일부 담음 — 실패로 멈춤: 담은 크기·확인 필요 크기 + {크기}: 이유", () => {
    const row = rowOf(
      itemOf(),
      done([part(1000, 1), part(200, 1, "button_not_found")]),
    );
    expect(row).toEqual({
      mark: "failed",
      line: "등심 · 1kg 1개 담음 · 200g 1개 확인 필요",
      extras: [
        {
          text: "200g: 장바구니 담기 단추를 찾지 못해 담지 않았습니다. 품절이거나 로그인이 필요할 수 있습니다.",
          tone: "danger",
        },
      ],
    });
  });

  it("담은 것 없는 실패: {품목} {이유}, 크기 실패면 앞에 {크기}:", () => {
    expect(
      rowOf(
        itemOf({ name: "목살", itemUnit: null }),
        done([part(null, 3, "quantity_mismatch")]),
      ).line,
    ).toBe("목살 수량이 3개로 들어가지 않아 담지 않았습니다.");
    expect(
      rowOf(itemOf(), done([part(200, 1, "size_not_selected")])).line,
    ).toBe(
      "등심 200g: 크기 탭을 눌렀지만 골라지지 않아 담지 않았습니다. 크기와 수량을 직접 골라 담아 주세요.",
    );
  });

  it("일부 담고 멈추기: 남은 크기는 계획에서, 덧붙임 '멈춤'", () => {
    const egg = itemOf({ name: "계란", itemUnit: "구", unitAmount: 15 });
    const end: ItemEnd = {
      outcome: { kind: "stopped", done: [part(30, 1)] },
      plan: [
        { size: 30, count: 1 },
        { size: 15, count: 1 },
      ],
      sizeNames: [
        { size: 30, name: "30구" },
        { size: 15, name: "15구" },
      ],
      noCartParts: false,
    };
    expect(rowOf(egg, end)).toEqual({
      mark: "remaining",
      line: "계란 · 30구 1개 담음 · 15구 1개 확인 필요",
      extras: [{ text: "멈춤", tone: "inkMuted" }],
    });
    expect(rowOf(egg, end, "left_app").extras[0]?.text).toBe("앱을 떠나 멈춤");
  });

  it("누르기 전 멈춤은 남음 '멈춤'", () => {
    const end: ItemEnd = {
      outcome: { kind: "stopped", done: [] },
      plan: [],
      sizeNames: [],
      noCartParts: false,
    };
    expect(rowOf(itemOf({ name: "두부" }), end).line).toBe("두부 멈춤");
  });

  it("F3-48 7번: 수량 칸도 담기 단추도 없는 화면이면 '쿠팡이 막음'", () => {
    const result = itemResultOf(
      done([part(null, 1, "quantity_not_found")], { noCartParts: true }),
      "stopped",
    );
    expect(result).toEqual({ kind: "blocked" });
    expect(stopReasonOf(result)).toBe("blocked");
    expect(resultRowOf(itemOf({ name: "목살" }), result).line).toBe(
      "목살 쿠팡이 상품 화면을 보여 주지 않아 담지 않았습니다.",
    );
  });

  it("수량 칸은 없지만 담기 단추가 있으면 보통 실패", () => {
    const result = itemResultOf(
      done([part(null, 1, "quantity_not_found")]),
      "stopped",
    );
    expect(result.kind).toBe("failed");
    expect(stopReasonOf(result)).toBe("failure");
  });

  it("54.8 새 줄: 앱을 떠난 사이·화면 열리지 않음·인터넷·남은 품목", () => {
    const item = itemOf({ name: "목살" });
    expect(resultRowOf(item, { kind: "left_unknown" }).line).toBe(
      "목살 앱을 떠난 사이 담겼는지 확인하지 못했습니다. 장바구니에서 확인해 주세요.",
    );
    expect(resultRowOf(item, { kind: "webview_failed" }).line).toBe(
      "목살 앱 안 쿠팡 화면이 열리지 않아 담지 않았습니다.",
    );
    expect(resultRowOf(item, { kind: "offline" }).line).toBe(
      "목살 인터넷 연결이 끊겨 담지 않았습니다.",
    );
    expect(
      resultRowOf(item, { kind: "remaining", why: remainWhyOf("blocked") })
        .line,
    ).toBe("목살 실패에서 멈춤");
    expect(
      resultRowOf(item, { kind: "remaining", why: remainWhyOf("left_app") })
        .line,
    ).toBe("목살 앱을 떠나 멈춤");
  });

  it("VoiceOver는 한 줄로: 상태 글자 대신 담음·실패·남음", () => {
    const item = itemOf();
    const row = rowOf(item, done([part(1000, 1), part(200, 1)]));
    expect(resultRowLabelOf(item, row)).toBe(
      "등심, 담음, 1kg 1개, 더하기 200g 1개",
    );
  });
});

describe("F3-48 4·9번 — 셈과 담은 기록", () => {
  const rows: CartRunRow[] = [
    {
      item: itemOf({ ingredientId: 1 }),
      result: itemResultOf(done([part(1000, 1)]), "stopped"),
    },
    {
      item: itemOf({ ingredientId: 2 }),
      result: itemResultOf(
        done([part(1000, 1), part(200, 1, "unconfirmed")]),
        "stopped",
      ),
    },
    {
      item: itemOf({ ingredientId: 3 }),
      result: { kind: "remaining", why: "after_failure" },
    },
    { item: itemOf({ ingredientId: 4 }), result: { kind: "left_unknown" } },
    {
      item: itemOf({ ingredientId: 5 }),
      result: itemResultOf(
        done([part(null, 2, "quantity_mismatch")]),
        "stopped",
      ),
    },
  ];

  it("첫 줄: 담음·실패·남음", () => {
    expect(tallyOf(rows)).toEqual({ added: 1, failed: 3, remaining: 1 });
    expect(resultTitleOf(tallyOf(rows))).toBe("1개 담음 · 3개 실패 · 1개 남음");
    expect(resultTitleOf({ added: 2, failed: 0, remaining: 0 })).toBe(
      "2개 담음",
    );
  });

  it("같은 날 다시 담지 않을 것: 담음·일부 담음·앱을 떠난 사이 누름 (담은 것 없는 실패와 남음은 아님)", () => {
    expect(cartedIdsOf(rows)).toEqual([1, 2, 4]);
  });

  it("담겼는지 확인하지 못함만 있어도 기억한다", () => {
    expect(
      cartedIdsOf([
        {
          item: itemOf({ ingredientId: 9 }),
          result: itemResultOf(done([part(null, 1, "unconfirmed")]), "stopped"),
        },
      ]),
    ).toEqual([9]);
  });
});

describe("빠지는 품목 줄 (54.5 3번, 54.8 2번)", () => {
  it("0인 것은 적지 않고, 확인에서만 앱 안내를 붙인다", () => {
    const excluded = {
      stock: 6,
      noProduct: 5,
      home: 2,
      already: 2,
      skipped: 1,
    };
    expect(excludedLineOf(excluded, true)).toBe(
      "빠지는 품목: 재고 확인 6, 상품을 저장하지 않은 품목 5, 집에 있음 2, 이미 담은 품목 2, 이번에 뺌 1. 상품을 저장하지 않은 품목은 장보기 품목의 쿠팡 버튼으로 열어 직접 담아 주세요.",
    );
    expect(excludedLineOf({ ...excluded, stock: 0, noProduct: 0 }, false)).toBe(
      "빠지는 품목: 집에 있음 2, 이미 담은 품목 2, 이번에 뺌 1.",
    );
    expect(
      excludedLineOf(
        { stock: 0, noProduct: 0, home: 0, already: 0, skipped: 0 },
        true,
      ),
    ).toBeNull();
  });
});
