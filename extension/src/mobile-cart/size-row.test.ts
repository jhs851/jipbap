import { describe, expect, it } from "vitest";
import { isSizeRowSelected, readSizeRows } from "./size-row.ts";

/**
 * F3-62 옵션 표의 크기 줄 읽기 (★ 팀 기본값 6). vitest에는 문서가 없어, 읽는 자리(줄·이름 칸·골라짐)만 흉내 낸 목록을 넘긴다.
 * 실제 문서에서 읽고 누르는 것은 Playwright(e2e/mobile-cart)가 두 폭으로 본다.
 */
function table(names: readonly string[], selected: string | null): ParentNode {
  const rows = names.map((name) => ({
    querySelector: (selector: string) =>
      selector === ".option-table-list__option-name"
        ? { textContent: name }
        : null,
    classList: {
      contains: (token: string) =>
        token === "option-table-list__option--selected" && name === selected,
    },
  }));
  return {
    querySelectorAll: (selector: string) =>
      selector === ".option-table-list__option" ? rows : [],
  } as unknown as ParentNode;
}

const egg = { itemUnit: "개", cartUnit: "개" } as const;
const loin = { itemUnit: "g", cartUnit: "개" } as const;

describe("F3-62 옵션 표의 크기 줄", () => {
  it("모든 줄이 '{크기} × 1개'면 크기 줄 — 실제 상품 1271064981", () => {
    expect(
      readSizeRows(
        table(["15구 × 1개", "30구 × 1개", "60구 × 1개"], "15구 × 1개"),
        egg,
      ),
    ).toEqual([
      { name: "15구", size: 15, selected: true },
      { name: "30구", size: 30, selected: false },
      { name: "60구", size: 60, selected: false },
    ]);
  });

  it("g 품목은 탭 이름 규칙 그대로 (kg → g), 곱하기 글자와 띄어쓰기는 여러 꼴", () => {
    expect(
      readSizeRows(
        table(["200g x 1개", "1kg×1개", " 500 g * 1 개 "], null),
        loin,
      ),
    ).toEqual([
      { name: "200g", size: 200, selected: false },
      { name: "1kg", size: 1000, selected: false },
      { name: "500 g", size: 500, selected: false },
    ]);
  });

  it.each([
    ["30구 × 2개가 섞임 (3번 예)", ["15구 × 1개", "30구 × 2개"]],
    [
      "같은 크기 다른 묶음 (F3-44 15번 ④)",
      ["15구 × 1개", "15구 × 2개", "30구 × 1개"],
    ],
    ["앞에 크기가 없는 묶음 줄", ["1개", "2개"]],
    ["크기 줄과 묶음 줄이 섞임", ["15구 × 1개", "2개"]],
    ["앞 글자가 크기로 읽히지 않음", ["빨강 × 1개", "파랑 × 1개"]],
    ["단위가 품목과 다름 (개 품목에 g)", ["200g × 1개", "1kg × 1개"]],
    ["같은 크기 줄이 둘", ["15구 × 1개", "15구 × 1개"]],
    ["줄이 없음", []],
  ])("%s → 크기 줄이 아니다 (지금 동작)", (_, names) => {
    expect(readSizeRows(table(names, names[0] ?? null), egg)).toEqual([]);
  });

  it("묶음 이름처럼 읽히는 앞 글자('2개 × 1개')는 ★3과 같이 크기가 아니다", () => {
    expect(readSizeRows(table(["1개 × 1개", "2개 × 1개"], null), egg)).toEqual(
      [],
    );
  });

  it("골라진 크기 줄을 다시 읽는다 (담기 직전 확인)", () => {
    const root = table(["15구 × 1개", "30구 × 1개"], "30구 × 1개");
    expect(isSizeRowSelected(root, 30, egg)).toBe(true);
    expect(isSizeRowSelected(root, 15, egg)).toBe(false);
    // 크기 줄이 아니게 바뀐 화면에서는 골라졌다고 보지 않는다
    expect(
      isSizeRowSelected(
        table(["30구 × 1개", "30구 × 2개"], "30구 × 1개"),
        30,
        egg,
      ),
    ).toBe(false);
  });
});
