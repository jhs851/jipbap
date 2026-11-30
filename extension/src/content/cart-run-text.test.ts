import { describe, expect, it } from "vitest";
import type { CartRunView } from "../messages.ts";
import {
  cartAmountText,
  cartEmptyReason,
  cartExcludedLine,
  cartFailText,
  cartProgressCount,
  cartResultTitle,
  cartTally,
} from "./cart-run-text.ts";

const none = { home: 0, stock: 0, noProduct: 0, already: 0 };

function run(outcomes: CartRunView["items"][number]["outcome"][]): CartRunView {
  return {
    weekStart: "2026-12-07",
    state: "finished",
    index: 0,
    excluded: none,
    items: outcomes.map((outcome, i) => ({
      ingredientId: i + 1,
      name: `품목${i + 1}`,
      quantity: 1,
      unit: "개",
      bundle: null,
      outcome,
    })),
  };
}

describe("모두 담기 글 (design-v2 20.13-3)", () => {
  it("빠지는 품목: 0인 것은 적지 않고, 저장하지 않은 품목이 있을 때만 안내 문장", () => {
    expect(
      cartExcludedLine({ home: 2, stock: 6, noProduct: 5, already: 2 }, true),
    ).toBe(
      "빠지는 품목: 재고 확인 6, 상품을 저장하지 않은 품목 5, 집에 있음 2, 이미 담은 품목 2. 상품을 저장하지 않은 품목은 품목을 눌러 직접 담아 주세요.",
    );
    expect(cartExcludedLine({ ...none, stock: 6 }, true)).toBe(
      "빠지는 품목: 재고 확인 6.",
    );
    expect(cartExcludedLine({ ...none, noProduct: 1 }, false)).toBe(
      "빠지는 품목: 상품을 저장하지 않은 품목 1.",
    );
    expect(cartExcludedLine(none, true)).toBeNull();
  });

  it("대상이 0일 때: 모두 담았으면 / 저장한 상품이 없으면", () => {
    expect(cartEmptyReason({ ...none, already: 3 })).toBe(
      "오늘 담을 품목을 모두 담았습니다.",
    );
    expect(cartEmptyReason({ ...none, noProduct: 3 })).toBe(
      "상품을 저장한 품목이 없습니다. 품목의 … > 지금 보는 상품으로 저장을 먼저 해 주세요.",
    );
  });

  it("결과 첫 줄: 실패·남음은 있을 때만", () => {
    expect(cartResultTitle(cartTally(run([{ kind: "added" }])))).toBe(
      "1개 담음",
    );
    expect(
      cartResultTitle(
        cartTally(
          run([
            { kind: "added" },
            { kind: "failed", reason: "quantity_mismatch" },
            { kind: "remaining", reason: "after_failure" },
            { kind: "remaining", reason: "after_failure" },
          ]),
        ),
      ),
    ).toBe("1개 담음 · 1개 실패 · 2개 남음");
  });

  it("묶음 옵션 (20.13-3, 규칙 보강): 품목 단위로, 묶음이면 k × n/k", () => {
    expect(cartAmountText(4, "개", null)).toBe("4개");
    expect(cartAmountText(4, "모", null)).toBe("4모");
    expect(cartAmountText(4, "개", { size: 4, unit: "개" })).toBe(
      "4개 묶음 1개",
    );
    expect(cartAmountText(4, "모", { size: 2, unit: "모" })).toBe(
      "2모 묶음 2개",
    );
    expect(
      cartFailText("bundle_not_selected", 4, { size: 2, unit: "모" }),
    ).toBe(
      "2모 묶음 옵션을 고르지 못해 담지 않았습니다. 옵션과 수량을 직접 골라 담아 주세요.",
    );
  });

  it("진행 수는 1부터", () => {
    expect(cartProgressCount({ ...run([null, null, null]), index: 1 })).toBe(
      "2 / 3",
    );
  });
});
