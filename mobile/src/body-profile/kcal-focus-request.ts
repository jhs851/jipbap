/**
 * 추천 기준 화면의 **기준 직접 넣기** (design-v3 48.1 이동 표 끝 줄): 온보딩·설정 첫 화면으로 돌아가 **칼로리** 칸에 커서를 둔다.
 * 돌아간 화면이 나타날 때 한 번 꺼내고 비운다.
 */
let pending = false;

export function requestKcalFocus(): void {
  pending = true;
}

export function takeKcalFocus(): boolean {
  const requested = pending;
  pending = false;
  return requested;
}
