/**
 * ② 시트(설정에서)의 결과를 몸 정보 화면 ② 묶음의 알림 줄로 건네는 값 (design-v3 47.4: 성공하면 묶음 안 완료 알림 줄
 * **동의했습니다.**, ai_consent_required면 묶음 안 실패 알림 줄). 시트가 닫힌 뒤 화면이 나타날 때 한 번 꺼내고 비운다.
 */
export type BodyAiNotice = { kind: "done" | "failure"; text: string };

let pending: BodyAiNotice | null = null;

export function leaveBodyAiNotice(notice: BodyAiNotice): void {
  pending = notice;
}

export function takeBodyAiNotice(): BodyAiNotice | null {
  const notice = pending;
  pending = null;
  return notice;
}
