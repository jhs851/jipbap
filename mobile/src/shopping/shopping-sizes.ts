import { size, space } from "../theme/tokens";

/** 품목 칸 첫 줄 최소 높이 (3.3: 32). 1.15 토큰 목록에 이 쓰임새의 이름이 없다 (보고에 적었다) */
export const FIRST_LINE_MIN_HEIGHT = 32;

/** 이름 시작점 = 체크 24 + 12 (3.3 "이름 시작점에서", 3.5 집에 있음 칸의 알림 자리 36) */
export const NAME_INDENT = size.check + space.sm;

/** 품목 칸 기본 높이 = 12 + 32 + 8 + 50 + 12 = 114 (3.3, 3.7 뼈대) */
export const ITEM_ROW_HEIGHT =
  space.sm + FIRST_LINE_MIN_HEIGHT + space.xs + size.buttonLarge + space.sm;
