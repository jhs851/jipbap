import { font, size, space } from "../theme/tokens";

/**
 * 담기 확인 품목 줄의 −·+·개수 칸 크기 (design-v3 54.5 "글자 크기에 따라 커지는 칸"). 값은 최소값이고 글자 배율 한도는 없다.
 * - side (H) = max(44, ⌈title3 줄 높이 25 × 배율⌉): −·+는 H × H, 개수 칸 높이도 H
 * - width (W) = max(52, ⌈body 17 × 배율 × 1.2⌉ + 8 × 2): 폭이 같은 숫자 두 자리(약 0.6 em씩)
 * 기본·가장 큰 일반 크기(약 1.35)에서는 44 / 52, AX5(약 3.12)에서는 78 / 80.
 */
export function cartCountSizeOf(fontScale: number): {
  side: number;
  width: number;
} {
  return {
    side: Math.max(size.hit, Math.ceil(font.title3.lineHeight * fontScale)),
    width: Math.max(
      size.cartCount,
      Math.ceil(font.body.fontSize * fontScale * 1.2) + space.xs * 2,
    ),
  };
}
