/**
 * 입력 칸과 선택 칸의 모양 (docs/design.md 1.6): 높이 48, 바탕 surface, 테두리 1px line-strong, 모서리 12, 글자 body.
 * 오류가 있으면 테두리가 2px danger가 된다. 오른쪽 48px은 단위(kcal, g)나 화살표 자리다.
 * 글자 색은 쓰는 쪽에서 붙인다 (선택 칸은 고르기 전의 처음 값이 ink-muted다, 1.3).
 */
const BASE =
  "h-12 w-full min-w-0 rounded-control bg-surface pr-12 pl-3 text-body tabular-nums";

export function fieldClass(hasError: boolean): string {
  return `${BASE} ${hasError ? "border-2 border-danger" : "border border-line-strong"}`;
}
