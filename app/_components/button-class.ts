/**
 * 버튼 모양 (docs/design.md 1.6). 높이는 쓰는 곳마다 달라서(44, 48) 여기에 넣지 않고 쓰는 쪽에서 붙인다.
 *
 * - 누를 수 없는 버튼(disabled): 바탕 surface-muted, 글자 ink-disabled
 * - 처리 중인 버튼(disabled + aria-busy): 모양은 그대로 두고 누르지 못하게만 한다 (1.6)
 */
const BASE =
  "pressable inline-flex items-center justify-center gap-2 rounded-control disabled:not-aria-busy:bg-surface-muted disabled:not-aria-busy:text-ink-disabled";

/** 주 버튼: 바탕 accent, 글자 on-accent 16px 굵기 700, 높이 48 */
export const PRIMARY_BUTTON = `${BASE} h-12 bg-accent font-bold text-body text-on-accent`;

/** 보조 버튼: 바탕 surface-muted, 글자 ink label, 테두리 없음 (높이 44 또는 48은 쓰는 쪽에서) */
export const SECONDARY_BUTTON = `${BASE} bg-surface-muted text-ink text-label`;
