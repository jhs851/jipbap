import { createContext, use } from "react";
import type { AccountStatus } from "../../../domain/account.ts";
import type { MeView } from "../../../domain/api-responses.ts";
import type { SocialProvider } from "./auth-messages";
import type { SocialSignInResult } from "./social-sign-in";

/**
 * 앱이 아는 로그인 상태 (docs/design-v3/01-account-entry.md 31.2 표).
 * - booting: 기기의 세션 값을 읽는 중, 또는 세션은 있고 /api/me를 기다리는 중 (시스템 시작 화면이 남는다)
 * - signed-out: 로그인 첫 화면. notice는 31.7 안내(401로 끝났을 때)나 완료 문구(신청 취소 뒤)
 * - me-failed: 세션은 있는데 /api/me를 읽지 못함 (마지막으로 안 상태가 승인됨이 아닐 때). 오류 화면 + 다시 시도 + 로그아웃
 * - signed-in: status로 화면을 정한다. me가 null이면 "마지막으로 안 상태가 승인됨"이라 /api/me를 기다리지 않고 연 것이다
 */
export type AuthSession =
  | { kind: "booting" }
  | { kind: "signed-out"; notice: SignedOutNotice | null }
  | { kind: "me-failed"; retrying: boolean }
  | {
      kind: "signed-in";
      status: AccountStatus;
      me: MeView | null;
      /** 승인 직후 온보딩을 아직 마치지 않음 (34.3) */
      onboarding?: boolean;
    };

export type SignedOutNotice = {
  kind: "notice" | "done" | "failure";
  text: string;
};

export type EmailSignInResult =
  | { kind: "success" }
  | { kind: "invalid" }
  | { kind: "temporary-expired" }
  | { kind: "too-many"; retryAfterSeconds: number | null }
  | { kind: "offline" }
  | { kind: "failed" };

export type AuthValue = {
  session: AuthSession;
  signInWithEmail: (
    email: string,
    password: string,
  ) => Promise<EmailSignInResult>;
  /**
   * Apple·Google 로그인 (31.3). 성공하면 /api/me를 읽어 화면을 정한다 (처음이면 신청서, 신청자면 승인 대기, 승인됐으면 식단).
   * onSending은 시스템 창이 끝나고 서버에 보내기 시작할 때
   */
  signInWithProvider: (
    provider: SocialProvider,
    onSending?: () => void,
  ) => Promise<SocialSignInResult>;
  /** /api/me를 다시 읽어 화면을 정한다. 결과: 읽었는지 */
  refreshMe: () => Promise<"ok" | "failed">;
  /** 로그아웃 (31.6): 서버 요청은 보내 보되 실패해도 로그인 첫 화면으로 */
  signOut: (notice?: SignedOutNotice) => Promise<void>;
  /** 온보딩을 마치거나 건너뜀 (34.3): 표시를 지우고 탭 화면으로 */
  finishOnboarding: () => void;
  /** 로그인 첫 화면의 안내를 치운다 (단추를 누르거나 다른 화면으로 들어갈 때, 31.7) */
  dismissNotice: () => void;
  /**
   * 계정을 지운 뒤 (31.10 4번): 기기의 값을 지우고 로그인 첫 화면 + 완료 문구.
   * gone이 "maybe"면 결과를 몰라 /api/me를 다시 읽고, 401이면 지워진 것으로 보고 같은 완료 문구로 간다.
   */
  finishDeletion: (
    notice: SignedOutNotice,
    gone: "yes" | "maybe",
  ) => Promise<"deleted" | "still-signed-in">;
};

export const AuthContext = createContext<AuthValue | null>(null);

export function useAuth(): AuthValue {
  const value = use(AuthContext);
  if (value === null) throw new Error("AuthProvider 안에서만 쓴다.");
  return value;
}
