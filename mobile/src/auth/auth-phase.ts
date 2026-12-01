import type { AuthSession } from "./auth-context";

/**
 * 어느 화면 묶음을 보일지 (design-v3 31.2 표, 검사 순서는 서버와 같다: 비밀번호 바꾸기 → 신청서 → 승인 대기 → 승인됨).
 * approved만 탭 화면(앱)이고 나머지는 로그인 묶음이다.
 */
export type AuthPhase =
  | "booting"
  | "signed-out"
  | "me-failed"
  | "new-password"
  | "incomplete"
  | "pending"
  | "approved";

export function authPhaseOf(session: AuthSession): AuthPhase {
  if (session.kind !== "signed-in") return session.kind;
  if (session.me?.mustChangePassword === true) return "new-password";
  return session.status;
}
