import { fontScale, size } from "../theme/tokens";

/** 안전 영역 안 높이가 이 값보다 낮으면 "높이가 낮은 창"이다 (design-v3 31.3: SE 647, Duo 접은 화면 644·편 화면 635) */
const COMPACT_BELOW_HEIGHT = 700;

/**
 * 로그인 첫 화면 앱 아이콘 그림의 크기 (design-v3 31.3 표). 큰 글자가 먼저다.
 * - 글자 배율 1.5 이상: `size.appIconSmall` 64
 * - 안전 영역 안 높이 700 미만: `size.appIconCompact` 80
 * - 그 밖: `size.appIcon` 112
 */
export function appIconSize(innerHeight: number, scale: number): number {
  if (scale >= fontScale.stackAt) return size.appIconSmall;
  if (innerHeight < COMPACT_BELOW_HEIGHT) return size.appIconCompact;
  return size.appIcon;
}
