/**
 * 낱말 뒤 조사를 받침에 맞춘다 ("제육볶음 + 밥을", "셰이크 2스쿱 + 사과를").
 * 끝 글자가 한글이 아니면(영문·숫자·기호) 받침을 알 수 없어 "을(를)"처럼 둘 다 적는다.
 */
type Pair = readonly [withFinal: string, withoutFinal: string];

export const TOPIC: Pair = ["은", "는"];
export const OBJECT: Pair = ["을", "를"];
export const SUBJECT: Pair = ["이", "가"];

export function withParticle(word: string, [withFinal, withoutFinal]: Pair) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return `${word}${withFinal}(${withoutFinal})`;
  return `${word}${code % 28 !== 0 ? withFinal : withoutFinal}`;
}
