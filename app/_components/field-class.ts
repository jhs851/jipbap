/**
 * 입력 칸과 선택 칸의 모양 (docs/design.md 1.6): 높이 48, 바탕 surface, 테두리 1px line-strong, 모서리 12, 글자 body.
 * 오류가 있으면 테두리가 2px danger가 된다. 안쪽은 왼쪽 12, 오른쪽 48(단위나 화살표 자리. 단위가 없는 칸도 같다).
 * 단위 글자와 화살표(chevron-down 20px)는 칸 오른쪽 끝에서 12 떨어진 자리에 세로 가운데로 놓는다 (쓰는 쪽에서 right-3).
 * 안내 글자(placeholder)는 ink-muted (1.3). 입력한 글자 색은 쓰는 쪽에서 붙인다 (선택 칸은 처음 값일 때 ink-muted다).
 * 설정과 레시피 폼이 같이 쓴다 (4.3: 화면마다 다른 자리에 글자를 놓지 않는다).
 */
const BASE =
  "h-12 w-full min-w-0 rounded-control bg-surface pr-12 pl-3 text-body tabular-nums placeholder:text-ink-muted disabled:text-ink-disabled";

export function fieldClass(hasError: boolean): string {
  return `${BASE} ${hasError ? "border-2 border-danger" : "border border-line-strong"}`;
}
