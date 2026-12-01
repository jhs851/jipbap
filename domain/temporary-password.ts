/**
 * 임시 비밀번호의 값 규칙 (v3 B3-19, docs/v3-auth-design.md 7장). 순수 함수만 둔다.
 *
 * - 12자. 심바가 화면에서 읽어 전하므로 헷갈리는 글자 0·O·1·l은 쓰지 않는다.
 * - 무작위 수는 부르는 쪽이 넘긴다(서버는 node:crypto의 randomInt). 테스트는 정해 둔 수로 같은 결과를 본다.
 * - 쓸 수 있는 시간: 만든 시각 + 24시간 정각부터 못 쓴다 (B3-19 3번).
 */

export const TEMPORARY_PASSWORD_LENGTH = 12;

/** 영문 대·소문자와 숫자에서 0·O·1·l을 뺀 글자 (58자). */
export const TEMPORARY_PASSWORD_ALPHABET =
  "ABCDEFGHIJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/** 임시 비밀번호를 쓸 수 있는 시간. */
export const TEMPORARY_PASSWORD_TTL_MS = 24 * 60 * 60 * 1000;

/** randomInt(max)는 0 이상 max 미만의 고른 정수를 돌려준다. */
export function generateTemporaryPassword(
  randomInt: (max: number) => number,
): string {
  let password = "";
  for (let i = 0; i < TEMPORARY_PASSWORD_LENGTH; i += 1) {
    password += TEMPORARY_PASSWORD_ALPHABET[
      randomInt(TEMPORARY_PASSWORD_ALPHABET.length)
    ] as string;
  }
  return password;
}

/** 만든 시각으로 끝나는 시각. */
export function temporaryPasswordExpiresAt(issuedAt: Date): Date {
  return new Date(issuedAt.getTime() + TEMPORARY_PASSWORD_TTL_MS);
}

/** 그 시각에 임시 비밀번호가 끝났는가. 끝나는 시각 정각부터 끝났다. */
export function isTemporaryPasswordExpired(
  expiresAt: Date,
  now: Date,
): boolean {
  return now.getTime() >= expiresAt.getTime();
}
