/**
 * E2E용 고정 계정 (v3, 개발 전용). **운영 비밀이 아니다.** E2E용 로컬 DB(db/e2e/local-target.ts의 주소, 이 PC 안 메모리 DB)에만 만든다.
 * 앱 Maestro·쿠팡 확장 E2E·qa는 이 이메일과 비밀번호로 로그인한다 (docs/api-v3.md 4.4).
 * 운영·개발 Supabase에는 이 계정을 만들지 않는다. 같은 값을 운영 계정에 쓰지 않는다.
 */
export const E2E_ACCOUNT = {
  email: "e2e@example.com",
  /** 개발 전용, 운영 비밀 아님 */
  password: "e2e-dev-password-1234",
  name: "E2E",
} as const;

/**
 * E2E 초기화가 로그인 라이브러리를 부를 때 쓰는 서명 키와 주소. 개발 전용, 운영 비밀 아님.
 * 비밀번호 해시(scrypt)는 이 값과 상관없으므로, E2E 앱 서버가 다른 BETTER_AUTH_SECRET으로 떠도 위 비밀번호로 로그인된다.
 */
export const E2E_AUTH_SECRET = "e2e-dev-only-secret-not-for-production-01";
export const E2E_AUTH_BASE_URL = "http://localhost:3000";
