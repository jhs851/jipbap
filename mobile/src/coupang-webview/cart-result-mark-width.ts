import { font, size, space } from "../theme/tokens";

/**
 * ④ 결과 줄의 상태 글자 칸 폭 (design-v3 54.12 "④ 상태 글자 칸", BUG-RA-7):
 * max(size.resultMark 20, ⌈subheadline 15 × 배율⌉ + space.xxs 4). 기본 크기 20 그대로, AX5(3.571) 58.
 * 최소값이다 — 글자를 자르지 않는다.
 */
export function resultMarkWidthOf(fontScale: number): number {
  return Math.max(
    size.resultMark,
    Math.ceil(font.subheadline.fontSize * fontScale) + space.xxs,
  );
}
