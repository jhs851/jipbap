import type { MobileCartPart } from "../../../extension/src/mobile-cart/mobile-cart-step.ts";
import {
  type CartRunItem,
  type CartRunRow,
  cartedIdsOf,
  firstNamesOf,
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
    stockCheck: false,
    cartUnit: "개",
    itemUnit: "g",
    unitAmount: 200,
    productUrl: "https://www.coupang.com/vp/products/7001",
    productId: "7001",
    savedName: "목우촌 국내산 소고기 등심 구이용 (냉장), 200g, 1개",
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
    openedName?: string;
  } = {},
): ItemEnd {
  return {
    outcome: {
      kind: "done",
      openedName:
        extra.openedName ??
        "목우촌 국내산 소고기 등심 구이용 (냉장), 200g, 1개",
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
  return resultRowOf(item, itemResultOf(end, why, item.savedName));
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
      outcome: { kind: "stopped", done: [part(30, 1)], openedName: null },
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
      outcome: { kind: "stopped", done: [], openedName: null },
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
      "저장한 이름",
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
      "저장한 이름",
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
      result: itemResultOf(done([part(1000, 1)]), "stopped", "저장한 이름"),
    },
    {
      item: itemOf({ ingredientId: 2 }),
      result: itemResultOf(
        done([part(1000, 1), part(200, 1, "unconfirmed")]),
        "stopped",
        "저장한 이름",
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
        "저장한 이름",
      ),
    },
  ];

  it("첫 줄: 담음·실패·남음", () => {
    expect(tallyOf(rows)).toEqual({
      added: 1,
      failed: 3,
      remaining: 1,
      soldOut: 0,
    });
    expect(resultTitleOf(tallyOf(rows))).toBe("1개 담음 · 3개 실패 · 1개 남음");
    expect(
      resultTitleOf({ added: 2, failed: 0, remaining: 0, soldOut: 0 }),
    ).toBe("2개 담음");
    // 품절 (2026-12-11, 글은 designer 확인 전)
    expect(
      resultTitleOf({ added: 2, failed: 0, remaining: 0, soldOut: 1 }),
    ).toBe("2개 담음 · 1개 품절");
  });

  it("같은 날 다시 담지 않을 것: 담음·일부 담음·앱을 떠난 사이 누름 (담은 것 없는 실패와 남음은 아님)", () => {
    expect(cartedIdsOf(rows)).toEqual([1, 2, 4]);
  });

  it("담겼는지 확인하지 못함만 있어도 기억한다", () => {
    expect(
      cartedIdsOf([
        {
          item: itemOf({ ingredientId: 9 }),
          result: itemResultOf(
            done([part(null, 1, "unconfirmed")]),
            "stopped",
            "저장한 이름",
          ),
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

describe("F3-50 — 열린 상품 확인 줄 (54.8 결과 줄에 더하는 것)", () => {
  const otherEnd: ItemEnd = {
    outcome: { kind: "other_product", openedName: "아크릴 호실 문패" },
    plan: [],
    sizeNames: [],
    noCartParts: false,
  };
  const unreadEnd: ItemEnd = {
    outcome: { kind: "other_product", openedName: null },
    plan: [],
    sizeNames: [],
    noCartParts: false,
  };

  it("2번: 저장한 상품과 다른 상품이 열림 — 실패, 열린 이름 그대로와 다시 저장 안내, 회를 멈춤", () => {
    const item = itemOf({ name: "목살", savedName: "돼지 목살 구이용 500g" });
    const result = itemResultOf(otherEnd, "stopped", item.savedName);
    expect(result).toEqual({
      kind: "other_product",
      openedName: "아크릴 호실 문패",
    });
    expect(stopReasonOf(result)).toBe("failure");
    const row = resultRowOf(item, result);
    expect(row).toEqual({
      mark: "failed",
      line: "목살 저장한 상품과 다른 상품이 열려 담지 않았습니다.",
      extras: [
        { text: "열린 상품: 아크릴 호실 문패", tone: "danger" },
        {
          text: "상품이 바뀌었으면 장보기에서 저장한 상품 바꾸기로 다시 저장해 주세요.",
          tone: "inkMuted",
        },
      ],
    });
    expect(resultRowLabelOf(item, row)).toBe(
      "목살, 실패, 저장한 상품과 다른 상품이 열려 담지 않았습니다., 열린 상품, 아크릴 호실 문패, 상품이 바뀌었으면 장보기에서 저장한 상품 바꾸기로 다시 저장해 주세요.",
    );
  });

  it("4번: 이름을 읽지 못함 — 실패, 직접 확인 안내", () => {
    const item = itemOf({ name: "목살" });
    const result = itemResultOf(unreadEnd, "stopped", item.savedName);
    expect(result).toEqual({ kind: "name_unread" });
    expect(stopReasonOf(result)).toBe("failure");
    expect(resultRowOf(item, result)).toEqual({
      mark: "failed",
      line: "목살 상품 이름을 읽지 못해 담지 않았습니다.",
      extras: [
        { text: "상품 화면에서 직접 확인하고 담아 주세요.", tone: "inkMuted" },
      ],
    });
  });

  it("5번 (A-1): 이름 없이 저장한 상품을 담음 — 담음 + 처음 담음 줄(크기를 고르지 못함보다 먼저), 이름 기억 대상", () => {
    const item = itemOf({
      ingredientId: 7,
      name: "계란",
      savedName: null,
      itemUnit: "개",
      unitAmount: 15,
      productUrl: "https://www.coupang.com/vp/products/7005",
    });
    const result = itemResultOf(
      done([part(30, 1)], {
        openedName: "곰곰 무항생제 신선한 왕란 30구",
        sizeNotChosen: true,
        sizeNames: [{ size: 30, name: "30구" }],
      }),
      "stopped",
      item.savedName,
    );
    const row = resultRowOf(item, result);
    expect(row).toEqual({
      mark: "added",
      line: "계란 · 30구 1개",
      extras: [
        {
          text: "처음 담은 상품: 곰곰 무항생제 신선한 왕란 30구. 맞는 상품인지 장바구니에서 확인해 주세요.",
          tone: "warn",
        },
        {
          text: "크기를 고르지 못해 열린 화면 그대로 담았습니다.",
          tone: "warn",
        },
      ],
    });
    expect(resultRowLabelOf(item, row)).toBe(
      "계란, 담음, 30구 1개, 처음 담은 상품, 곰곰 무항생제 신선한 왕란 30구, 맞는 상품인지 장바구니에서 확인해 주세요., 크기를 고르지 못해 열린 화면 그대로 담았습니다.",
    );
    expect(firstNamesOf([{ item, result }])).toEqual([
      {
        ingredientId: 7,
        url: "https://www.coupang.com/vp/products/7005",
        productName: "곰곰 무항생제 신선한 왕란 30구",
      },
    ]);
  });

  it("이름이 저장된 상품은 처음 담음이 아니고 기억하지 않는다", () => {
    const item = itemOf();
    const result = itemResultOf(
      done([part(1000, 1)]),
      "stopped",
      item.savedName,
    );
    expect(result).toMatchObject({ kind: "added", firstName: null });
    expect(firstNamesOf([{ item, result }])).toEqual([]);
  });

  it("셈: 다른 상품·이름 못 읽음은 실패, 처음 담음은 담음. 같은 날 기억은 담은 것만", () => {
    const rows: CartRunRow[] = [
      {
        item: itemOf({ ingredientId: 1 }),
        result: { kind: "other_product", openedName: "아크릴 호실 문패" },
      },
      { item: itemOf({ ingredientId: 2 }), result: { kind: "name_unread" } },
      {
        item: itemOf({ ingredientId: 3, savedName: null }),
        result: itemResultOf(done([part(1000, 1)]), "stopped", null),
      },
    ];
    expect(tallyOf(rows)).toEqual({
      added: 1,
      failed: 2,
      remaining: 0,
      soldOut: 0,
    });
    expect(cartedIdsOf(rows)).toEqual([3]);
  });
});

describe("품절 건너뛰기 (stack-v2 E.15.18 (바)) — 결과·셈·결과 줄", () => {
  const soldOutEnd: ItemEnd = {
    outcome: { kind: "sold_out", openedName: "국산콩 두부 300g" },
    plan: [],
    sizeNames: [],
    // 품절 화면은 칸·담기 단추가 없어도 품절 신호가 먼저다 (막힘으로 보지 않음)
    noCartParts: true,
  };
  const tofu = itemOf({
    ingredientId: 9,
    name: "두부",
    cartUnit: "모",
    itemUnit: "모",
    unitAmount: 1,
    savedName: "국산콩 두부 300g",
  });

  it("품절은 그 품목만 건너뛰고 회를 멈추지 않는다", () => {
    const result = itemResultOf(soldOutEnd, "stopped", tofu.savedName);
    expect(result).toEqual({ kind: "sold_out" });
    expect(stopReasonOf(result)).toBeNull();
  });

  it("경계: 품절 신호 없이 칸·단추만 없는 화면은 지금처럼 막힘으로 회를 멈춘다", () => {
    const result = itemResultOf(
      done([part(null, 2, "quantity_not_found")], { noCartParts: true }),
      "stopped",
      tofu.savedName,
    );
    expect(result).toEqual({ kind: "blocked" });
    expect(stopReasonOf(result)).toBe("blocked");
  });

  it("결과 줄: '{품목} · 품절이라 담지 않음' + 검색으로 찾기 덧붙임 줄, 표시는 '–', 읽는 말은 '건너뜀' (design-v3 54.8)", () => {
    const row = resultRowOf(tofu, { kind: "sold_out" });
    expect(row).toEqual({
      mark: "skipped",
      line: "두부 · 품절이라 담지 않음",
      extras: [
        {
          text: "다른 상품은 장보기의 검색으로 찾기에서 골라 담아 주세요.",
          tone: "inkMuted",
        },
      ],
    });
    expect(resultRowLabelOf(tofu, row)).toBe(
      "두부, 건너뜀, 품절이라 담지 않음, 다른 상품은 장보기의 검색으로 찾기에서 골라 담아 주세요.",
    );
  });

  it("셈과 첫 줄: 품절은 담음·실패·남음 어디에도 들지 않고 맨 끝 '{n}개 품절'", () => {
    const rows: CartRunRow[] = [
      {
        item: itemOf({ ingredientId: 1 }),
        result: itemResultOf(done([part(1000, 1)]), "stopped", "저장한 이름"),
      },
      { item: tofu, result: { kind: "sold_out" } },
      {
        item: itemOf({ ingredientId: 3 }),
        result: itemResultOf(done([part(1000, 1)]), "stopped", "저장한 이름"),
      },
    ];
    expect(tallyOf(rows)).toEqual({
      added: 2,
      failed: 0,
      remaining: 0,
      soldOut: 1,
    });
    expect(resultTitleOf(tallyOf(rows))).toBe("2개 담음 · 1개 품절");
    expect(
      resultTitleOf({ added: 1, failed: 1, remaining: 1, soldOut: 2 }),
    ).toBe("1개 담음 · 1개 실패 · 1개 남음 · 2개 품절");
    expect(
      resultTitleOf({ added: 0, failed: 0, remaining: 0, soldOut: 1 }),
    ).toBe("0개 담음 · 1개 품절");
  });

  it("품절 품목은 오늘 담은 기록에 넣지 않는다 (같은 날 다시 '모두 담기'에 남는다)", () => {
    const rows: CartRunRow[] = [
      {
        item: itemOf({ ingredientId: 1 }),
        result: itemResultOf(done([part(1000, 1)]), "stopped", "저장한 이름"),
      },
      { item: tofu, result: { kind: "sold_out" } },
    ];
    expect(cartedIdsOf(rows)).toEqual([1]);
    expect(firstNamesOf(rows)).toEqual([]);
  });
});

// F3-62 6번: 옵션 표의 크기 줄로 고른 결과도 54.8 크기 줄 표기 (`계란 · 30구 1개`). 담기 쪽 모양은 e2e webview-inject F3-62와 같다
describe("F3-62 6번 — 옵션 표 크기 줄의 결과 줄", () => {
  const egg = itemOf({
    name: "계란",
    itemUnit: "개",
    unitAmount: 15,
    savedName: "곰곰 무항생제 신선한 대란, 15구",
    productUrl: "https://www.coupang.com/vp/products/7011",
    productId: "7011",
  });
  const names = [
    { size: 30, name: "30구" },
    { size: 15, name: "15구" },
  ];

  it("계산 예 자: 담을 개수 2 → 계란 · 30구 1개", () => {
    const row = rowOf(
      egg,
      done([part(30, 1)], {
        openedName: "곰곰 무항생제 신선한 대란, 15구",
        plan: [{ size: 30, count: 1 }],
        sizeNames: [{ size: 30, name: "30구" }],
      }),
    );
    expect(row).toEqual({ mark: "added", line: "계란 · 30구 1개", extras: [] });
    expect(resultRowLabelOf(egg, row)).toBe("계란, 담음, 30구 1개");
  });

  it("계산 예 차: 담을 개수 3 → 계란 · 30구 1개 + 15구 1개", () => {
    const row = rowOf(
      egg,
      done([part(30, 1), part(15, 1)], {
        openedName: "곰곰 무항생제 신선한 대란, 15구",
        plan: [
          { size: 30, count: 1 },
          { size: 15, count: 1 },
        ],
        sizeNames: names,
      }),
    );
    expect(row.line).toBe("계란 · 30구 1개 + 15구 1개");
  });
});
