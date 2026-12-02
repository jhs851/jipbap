/**
 * 낱말 뒤 조사를 받침에 맞춘다 ("제육볶음 + 밥을", "셰이크 2스쿱 + 사과를").
 * 끝이 숫자면 한국어 읽기의 받침으로 고른다 ("셰이크 2를"). 그 밖(영문·기호)이면 받침을 알 수 없어 "을(를)"처럼 둘 다 적는다.
 */
type Pair = readonly [withFinal: string, withoutFinal: string];

export const TOPIC: Pair = ["은", "는"];
export const OBJECT: Pair = ["을", "를"];
export const SUBJECT: Pair = ["이", "가"];

/** 숫자를 한국어로 읽을 때 받침이 있는가 (영·일·삼·육·칠·팔: 있음, 이·사·오·구: 없음, design-v2 1.13 "이름 뒤 조사") */
const DIGIT_HAS_FINAL: Record<string, boolean> = {
  "0": true,
  "1": true,
  "2": false,
  "3": true,
  "4": false,
  "5": false,
  "6": true,
  "7": true,
  "8": true,
  "9": false,
};

export function withParticle(word: string, [withFinal, withoutFinal]: Pair) {
  const last = word.charAt(word.length - 1);
  const digit = DIGIT_HAS_FINAL[last];
  if (digit !== undefined) {
    return `${word}${digit ? withFinal : withoutFinal}`;
  }
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return `${word}${withFinal}(${withoutFinal})`;
  return `${word}${code % 28 !== 0 ? withFinal : withoutFinal}`;
}
