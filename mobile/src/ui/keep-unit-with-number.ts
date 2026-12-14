/**
 * 숫자와 띄어 쓴 라틴 단위 사이 빈칸을 줄 바꿈 없는 빈칸(U+00A0)으로 바꾼다: "100 g", "30 g", "100 ml" (design-v3 60.4, 2026-12-14 F3-65 캡처에서 `100` / `g당으로`로 끊김).
 * 보이는 글자에만 쓴다. 접근성 라벨·문구 상수·jest 대조 글자에는 넣지 않는다 (keep-hangul-attached.ts와 같다).
 * 쓰는 곳은 그 규칙을 적은 알림 줄뿐이다 (다른 곳의 `1,102 kcal`은 지금처럼 빈칸에서 갈려도 된다).
 */
const DIGIT_SPACE_UNIT = /([0-9]) (?=[A-Za-z])/g;

export function keepUnitWithNumber(text: string): string {
  return text.replace(DIGIT_SPACE_UNIT, "$1 ");
}
