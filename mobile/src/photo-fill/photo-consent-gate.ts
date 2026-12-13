/**
 * 사진으로 채우기에서 연 AI 동의 시트의 결과를 레시피 폼에 돌려주는 작은 저장소 (design-v3 33.1 표 셋째 줄, 60.5, 60.7).
 * 동의 시트는 탭 Stack의 다른 화면이라 폼과 부모·자식이 아니다 (recipe-form-registry.ts와 같은 방식).
 * - 폼: waitForPhotoConsent()로 기다린 뒤 시트를 연다
 * - 시트: 동의에 성공했으면 markPhotoConsentAgreed(), 사라질 때 settlePhotoConsent()
 *   (시트 화면은 닫힘 움직임이 시작될 때 사라진다. 60.2 "동의 시트가 닫힌 뒤에 뜬다"는 폼이 SHEET_CLOSE_MS를 기다려 맞춘다)
 * 아래로 쓸어 닫음·동의하지 않음은 동의하지 않은 것이다.
 */

let waiting: ((agreed: boolean) => void) | null = null;
let agreed = false;

export function waitForPhotoConsent(): Promise<boolean> {
  // 앞에 기다리던 것이 남았으면(있을 수 없지만) 동의하지 않은 것으로 끝낸다
  waiting?.(false);
  agreed = false;
  return new Promise((resolve) => {
    waiting = resolve;
  });
}

export function markPhotoConsentAgreed(): void {
  agreed = true;
}

export function settlePhotoConsent(): void {
  const resolve = waiting;
  waiting = null;
  const result = agreed;
  agreed = false;
  resolve?.(result);
}
