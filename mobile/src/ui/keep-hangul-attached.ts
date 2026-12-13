/**
 * 붙어 쓴 한글이 앞 글자와 갈리지 않게 하는 보이는 글자 (design-v3 58.12 3차 fe 1번, 57.8 fe 1번).
 *
 * 아라비아 숫자(`0`–`9`)나 라틴 글자(`A`–`Z`·`a`–`z`) 바로 뒤에 한글 음절(`가`–`힣`)이 띄어쓰기 없이 붙은 자리마다
 * U+2060 WORD JOINER(줄 바꿈 금지)를 넣는다: "1인분", "3개의", "150 g입니다", "kcal로".
 * 보이는 글자에만 쓴다. 접근성 라벨·VoiceOver에 읽히는 글자·문구 상수·jest 대조 글자에는 넣지 않는다.
 * 띄어쓰기 뒤 단위(`1,102 kcal`)는 지금처럼 띄어쓰기에서 갈려도 된다.
 */
const BEFORE_HANGUL = /([0-9A-Za-z])(?=[가-힣])/g;

export function keepHangulAttached(text: string): string {
  return text.replace(BEFORE_HANGUL, "$1⁠");
}
