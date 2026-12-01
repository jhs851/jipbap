/**
 * v3 계정의 값 규칙 (B3-01·B3-03, docs/v3-auth-design.md 3장). 순수 함수만 둔다.
 */

/** 이메일은 앞뒤 공백을 떼고 소문자로 저장·비교한다 (`A@x.com `과 `a@x.com`은 같다, B3-01 3번). */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
