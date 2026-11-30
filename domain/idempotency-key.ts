/**
 * 쓰기 요청의 Idempotency-Key 머리글 (레시피 추가, docs/api-v2.md 5.3). 값과 검사만 둔다.
 *
 * 앱은 레시피 추가 폼마다 키 하나를 만들고, 저장에 성공할 때까지 같은 키로 보낸다. 시간 초과로 끝났는데 서버에는 저장된 경우
 * 다시 저장해도 같은 레시피가 두 개 생기지 않는다 (서버는 처음 만든 결과를 그대로 돌려준다).
 */

/** 머리글 이름. 대소문자는 가리지 않는다. */
export const IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";

/** 키를 기억하는 시간. 그 뒤 같은 키는 새 요청으로 본다. */
export const IDEMPOTENCY_KEY_TTL_HOURS = 24;

/** 받는 키: 8~200자의 영문·숫자·`-`·`_`·`.`·`:` (UUID 등). */
const KEY_PATTERN = /^[A-Za-z0-9._:-]{8,200}$/;

/** 머리글 값을 읽는다. 없으면 null, 모양이 틀리면 "invalid"다. */
export function readIdempotencyKey(
  value: string | null,
): string | null | "invalid" {
  if (value === null) return null;
  const key = value.trim();
  return KEY_PATTERN.test(key) ? key : "invalid";
}
