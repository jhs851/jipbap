/**
 * 연결 코드의 남은 시간 (design-v3 35.2). 응답의 expiresAt에서 센다 (폰 시계로 10분을 세지 않는다).
 */

/** 1분 남음 이하면 "곧 끝남" */
const SOON_SECONDS = 60;

/** 남은 초 (0 아래로 내려가지 않는다). 소수점은 올린다: 0.4초 남았으면 아직 0:01 */
export function remainingSeconds(expiresAt: string, now: number): number {
  const left = (Date.parse(expiresAt) - now) / 1000;
  return Number.isFinite(left) ? Math.max(0, Math.ceil(left)) : 0;
}

/** "9:41 남음", 1분 이하면 "곧 끝남 · 0:59 남음" */
export function remainingText(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = String(seconds % 60).padStart(2, "0");
  const time = `${minutes}:${rest} 남음`;
  return isSoon(seconds) ? `곧 끝남 · ${time}` : time;
}

export function isSoon(seconds: number): boolean {
  return seconds <= SOON_SECONDS;
}

/** VoiceOver: "9분 41초 남음" (1분 이하면 앞에 "곧 끝남,") */
export function remainingVoice(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  const time = minutes === 0 ? `${rest}초 남음` : `${minutes}분 ${rest}초 남음`;
  return isSoon(seconds) ? `곧 끝남, ${time}` : time;
}

/** 네 자리마다 띄운다 (`4821 0937`) */
export function groupedCode(code: string): string {
  return code.replace(/(\d{4})(?=\d)/g, "$1 ");
}

/** VoiceOver는 한 자씩 읽는다 ("4 8 2 1 0 9 3 7") */
export function spelledCode(code: string): string {
  return code.split("").join(" ");
}
