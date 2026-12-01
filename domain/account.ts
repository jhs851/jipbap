/**
 * v3 계정의 값 규칙 (B3-01·B3-03, docs/v3-auth-design.md 3장). 순수 함수만 둔다.
 */

/** 이메일은 앞뒤 공백을 떼고 소문자로 저장·비교한다 (`A@x.com `과 `a@x.com`은 같다, B3-01 3번). */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * 로그인한 사용자의 id (B3-02, 설계 1.7). 입구(data/access.ts의 resolveApiAccess)만 만든다.
 * data/ 함수가 이 타입을 받으면, 입구를 거치지 않은 글자를 사용자 id로 넘길 수 없다.
 */
export type UserId = string & { readonly __brand: "UserId" };
