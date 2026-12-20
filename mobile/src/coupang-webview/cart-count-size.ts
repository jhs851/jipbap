import { font, size, space } from "../theme/tokens";

/**
 * 담기 확인 품목 줄의 −·+·개수 칸 크기 (design-v3 54.5 "글자 크기에 따라 커지는 칸"). 값은 최소값이고 글자 배율 한도는 없다.
 * - side (H) = max(44, ⌈title3 줄 높이 25 × 배율⌉): −·+는 H × H, 개수 칸 높이도 H
 * - width (W) = max(52, ⌈body 17 × 배율 × 1.2⌉ + 8 × 2): 폭이 같은 숫자 두 자리(약 0.6 em씩)
 * - maxWidth (W3) = max(52, ⌈body 17 × 배율 × 1.8⌉ + 8 × 3): 칸 폭 상한(숫자 세 자리). 칸은 W ~ W3에서 글자에 맞추고 넘는 입력은 칸 안 가로 스크롤.
 *   + 8 × 3 = 안쪽 여백 8 × 2 + iOS 입력 칸이 글자 옆에 더 두는 폭과 여유 8. SE에서 잰 `100` 칸 폭(상한 없이) 49 / 60.5 / 129에
 *   ⌈1.8 em⌉ + 16(= 이전 식 50 / 58 / 126)이 모자라 `10`만 보였다 (BUG-QA310-1).
 * 배율은 React Native 표 값: 기본 44 / 52 / 55, 가장 큰 일반(1.353) 44 / 52 / 66, AX5(3.571) 90 / 89 / 134.
 */
export function cartCountSizeOf(fontScale: number): {
  side: number;
  width: number;
  maxWidth: number;
} {
  return {
    side: Math.max(size.hit, Math.ceil(font.title3.lineHeight * fontScale)),
    width: Math.max(
      size.cartCount,
      Math.ceil(font.body.fontSize * fontScale * 1.2) + space.xs * 2,
    ),
    maxWidth: Math.max(
      size.cartCount,
      Math.ceil(font.body.fontSize * fontScale * 1.8) + space.xs * 3,
    ),
  };
}
