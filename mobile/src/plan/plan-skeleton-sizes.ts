import { font, size, space } from "../theme/tokens";

/**
 * 덩어리 자리 뼈대의 높이 (docs/design-v2.md 1.6 "로딩 뼈대의 크기", 2.10): 실제 덩어리의 계산식 그대로.
 * 글자 줄 높이에는 글자 배율을 곱한다.
 */
export function daySummarySkeletonHeight(fontScale: number): number {
  // 고른 하루 요약 세 줄: title3 줄 + 4 + subheadline 줄 + 4 + subheadline 줄 (25 + 4 + 20 + 4 + 20 = 73, 13.9)
  return (
    (font.title3.lineHeight + font.subheadline.lineHeight * 2) * fontScale +
    space.xxs * 2
  );
}

/** 끼니 묶음: 끼니 칸 3개 (76 × 3 = 228) */
export const MEAL_GROUP_SKELETON_HEIGHT = size.mealRow * 3;
