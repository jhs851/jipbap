/**
 * 한 대화 화면에서 지운 뒤 목록으로 돌아가 보일 완료 알림 줄 (design-v3 46.4 "목록 맨 위 알림 줄 자리에 완료").
 * 화면 사이에 한 번 건네는 값이라 목록이 나타날 때 꺼내고 비운다.
 */
let pending: string | null = null;

export function leaveDoneNotice(text: string): void {
  pending = text;
}

export function takeDoneNotice(): string | null {
  const text = pending;
  pending = null;
  return text;
}
