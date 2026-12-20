import { cartCountSizeOf } from "./cart-count-size";
import { rowScrollDeltaOf } from "./use-fit-row-above-keyboard";

// design-v3 54.5 "글자 크기에 따라 커지는 칸"·"키보드 위에 맞추는 것은 칸이 아니라 줄의 아래 끝이다" (F3-73, D3-40 7번 확정)
describe("cartCountSizeOf — −·+·개수 칸 (최소값, 배율 한도 없음, 칸 폭 상한 W3)", () => {
  // 배율은 React Native RCTAccessibilityManager 표 값 (54.5 표, 2026-12-21 3.12에서 고침)
  it.each([
    ["기본", 1, 44, 52, 55, 148],
    ["가장 큰 일반(xxxLarge)", 1.353, 44, 52, 66, 148],
    ["AX5", 3.571, 90, 89, 134, 277],
  ])(
    "%s (배율 %s): H %s, W %s, W3 %s, 묶음 %s",
    (_, scale, side, width, maxWidth, group) => {
      const box = cartCountSizeOf(scale);
      expect(box).toEqual({ side, width, maxWidth });
      expect(box.side * 2 + box.width + 4 * 2).toBe(group);
    },
  );

  it("AX5 묶음 최대 폭(칸이 W3까지 넓어졌을 때) 322는 카드 폭 343 안에 든다", () => {
    const box = cartCountSizeOf(3.571);
    expect(box.side * 2 + box.maxWidth + 4 * 2).toBe(322);
    expect(box.side * 2 + box.maxWidth + 4 * 2).toBeLessThanOrEqual(343);
  });

  // BUG-QA310-1: SE에서 상한 없이 잰 `100` 칸 폭 (안쪽 여백 포함). W3가 이보다 작으면 완료 뒤 `10`만 보인다
  it.each([
    ["기본", 1, 49],
    ["가장 큰 일반(xxxLarge)", 1.353, 60.5],
    ["AX5", 3.571, 129],
  ])(
    "%s (배율 %s): 세 자리 `100`(잰 폭 %s)이 W3 안에 여유 있게 든다",
    (_, scale, measured) => {
      expect(cartCountSizeOf(scale).maxWidth - measured).toBeGreaterThanOrEqual(
        4,
      );
    },
  );
});

describe("rowScrollDeltaOf — 줄 아래 끝을 완료 막대 위 8에", () => {
  it("이미 그보다 위면 움직이지 않는다", () => {
    expect(rowScrollDeltaOf(500, 520)).toBe(0);
    expect(rowScrollDeltaOf(512, 520)).toBe(0);
  });
  it("아래면 그만큼 올린다 (오류 줄이 생겨 줄이 길어진 때도 같은 셈)", () => {
    expect(rowScrollDeltaOf(560, 520)).toBe(48);
  });
});
