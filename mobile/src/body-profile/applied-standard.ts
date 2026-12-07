/**
 * 추천 기준을 저장한 뒤 설정 화면이 칼로리·단백질 칸을 새 값으로 덮게 하는 표시 (v2 5.1 "다시 나타날 때" 예외, design-v3 48.4).
 * 저장하지 않은 입력이 있어도 이 두 칸만 덮는다. 설정 화면이 서버 값을 다시 읽어 맞출 때 한 번 꺼내고 비운다.
 */
let pending = false;

export function markStandardApplied(): void {
  pending = true;
}

export function takeStandardApplied(): boolean {
  const marked = pending;
  pending = false;
  return marked;
}
