/**
 * 주소에 든 id(`/api/.../{ingredientId}`)를 읽는다 (docs/api-v2.md 2.1·2.3).
 * 양의 정수를 10진 숫자로만 적은 값(예: "12")만 받는다. "abc", "0", "1.5", "-3", "12abc", "1e3"은 null이다.
 * 부르는 쪽이 null을 400 invalid_input으로 돌려준다. 그런 재료가 있는지는 data/ 함수가 판단한다.
 */
const POSITIVE_INTEGER = /^[1-9][0-9]*$/;

export function readPathId(value: string): number | null {
  if (!POSITIVE_INTEGER.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}
