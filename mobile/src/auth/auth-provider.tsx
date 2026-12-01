import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { onUnauthenticated, sessionCookie } from "../api/session-link";
import { haptic } from "../theme/tokens";
import {
  AuthContext,
  type AuthSession,
  type AuthValue,
  type SignedOutNotice,
} from "./auth-context";
import { ENDED_NOTICES } from "./auth-messages";
import { clearLocalAccountData } from "./clear-local-account-data";
import {
  clearKnownStatus,
  readKnownStatus,
  writeKnownStatus,
} from "./known-status-storage";
import { fetchMe } from "./me-request";
import {
  readOnboardingNeeded,
  writeOnboardingNeeded,
} from "./onboarding-storage";
import { signInEmail } from "./sign-in-email";
import { signOutOnServer } from "./sign-out-on-server";
import { signInWithProvider } from "./social-sign-in";
import {
  rememberTypedPassword,
  takeTypedPassword,
} from "./typed-password-memory";

/**
 * 로그인 상태를 정하고 바꾸는 곳 (docs/design-v3/01-account-entry.md 31.2·31.7, F3-01).
 *
 * - 앱을 열 때: 기기에 세션이 없으면 서버를 부르지 않고 바로 로그인 첫 화면. 세션이 있고 마지막으로 안 상태가 승인됨이면
 *   기다리지 않고 바로 탭 화면을 열고 /api/me는 뒤에서 읽는다. 그 밖이면 /api/me를 읽은 뒤 화면을 정한다 (그동안 시작 화면).
 * - /api/me 결과마다 상태를 기기에 적어 둔다 (마지막으로 안 상태).
 * - 앱 요청 어디서든 401 `unauthenticated`가 오면 이 기기의 값(세션, 기억해 둔 값, 위젯, 알림)을 지우고 로그인 첫 화면 +
 *   마지막으로 안 상태로 짐작한 안내(31.7). 입력하던 값은 화면이 바뀌며 버려진다.
 * - 로그아웃: 서버 로그아웃은 보내 보되 실패해도 같은 정리를 하고 로그인 첫 화면 (31.6).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  // 마지막으로 안 상태가 승인됨이면 첫 그림부터 탭 화면이다 (31.2). 기다렸다 바꾸면 위젯·알림으로 연 주소를 잃는다
  const [session, setSession] = useState<AuthSession>(() =>
    readKnownStatus() === "approved"
      ? {
          kind: "signed-in",
          status: "approved",
          me: null,
          onboarding: readOnboardingNeeded(),
        }
      : { kind: "booting" },
  );
  // 같은 401이 여러 요청에서 잇달아 와도 한 번만 정리한다
  const ending = useRef(false);
  // 계정 지우기 뒤 결과를 몰라 다시 읽는 동안 401이 오면 31.7 안내 대신 이 완료 문구 (31.10 4번)
  const deletionNotice = useRef<SignedOutNotice | null>(null);

  async function applyMe(): Promise<"ok" | "failed"> {
    const me = await fetchMe();
    if (me === null) return "failed";
    if (!me.mustChangePassword) takeTypedPassword();
    // 승인 대기에서 승인으로 바뀐 것을 이 아이폰이 봤다 → 온보딩 (34.3). 관리자(심바)는 이미 쓰던 데이터가 있어 뺀다
    const becameApproved =
      me.status === "approved" &&
      readKnownStatus() === "pending" &&
      me.role !== "admin";
    if (becameApproved) writeOnboardingNeeded(true);
    writeKnownStatus(me.status);
    setSession({
      kind: "signed-in",
      status: me.status,
      me,
      onboarding:
        me.status === "approved" && (becameApproved || readOnboardingNeeded()),
    });
    return "ok";
  }

  async function endSession(notice: SignedOutNotice | null) {
    takeTypedPassword();
    await clearLocalAccountData(queryClient);
    setSession({ kind: "signed-out", notice });
    ending.current = false;
  }

  // 앱을 열 때 (31.2)
  // biome-ignore lint/correctness/useExhaustiveDependencies: 앱이 뜰 때 한 번만 정한다
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cookie = await sessionCookie();
      if (cancelled) return;
      if (cookie === "") {
        clearKnownStatus();
        setSession({ kind: "signed-out", notice: null });
        return;
      }
      if (readKnownStatus() === "approved") {
        void applyMe();
        return;
      }
      const result = await applyMe();
      if (!cancelled && result === "failed") {
        setSession((current) =>
          current.kind === "booting"
            ? { kind: "me-failed", retrying: false }
            : current,
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // 앱 요청 어디서든 401 → 로그인 첫 화면 + 짐작한 안내 (31.7)
  // biome-ignore lint/correctness/useExhaustiveDependencies: 듣는 함수는 한 번 단다
  useEffect(
    () =>
      onUnauthenticated(() => {
        if (ending.current) return;
        ending.current = true;
        const known = readKnownStatus();
        if (known !== null) haptic.warning();
        void endSession(
          known === null
            ? null
            : { kind: "notice", text: ENDED_NOTICES[known] },
        );
      }),
    [],
  );

  const value: AuthValue = {
    session,
    signInWithEmail: async (email, password) => {
      const result = await signInEmail(email, password);
      if (result.kind !== "success") return result;
      // 임시 비밀번호로 들어왔으면 새 비밀번호 화면이 이 값을 칸에 채운다 (31.8). 아니면 바로 잊는다
      rememberTypedPassword(password);
      const me = await applyMe();
      return me === "ok" ? result : { kind: "failed" };
    },
    signInWithProvider: async (provider, onSending) => {
      const result = await signInWithProvider(provider, onSending);
      if (result.kind !== "success") return result;
      const me = await applyMe();
      return me === "ok" ? result : { kind: "failed" };
    },
    refreshMe: async () => {
      if (session.kind === "me-failed") {
        setSession({ kind: "me-failed", retrying: true });
      }
      const result = await applyMe();
      if (result === "failed") {
        setSession((current) =>
          current.kind === "me-failed"
            ? { kind: "me-failed", retrying: false }
            : current,
        );
      }
      return result;
    },
    finishOnboarding: () => {
      writeOnboardingNeeded(false);
      setSession((current) =>
        current.kind === "signed-in"
          ? { ...current, onboarding: false }
          : current,
      );
    },
    signOut: async (notice) => {
      ending.current = true;
      await signOutOnServer();
      await endSession(notice ?? null);
    },
    finishDeletion: async (notice, gone) => {
      if (gone === "yes") {
        ending.current = true;
        await endSession(notice);
        return "deleted";
      }
      deletionNotice.current = notice;
      const me = await fetchMe();
      if (me !== null) {
        deletionNotice.current = null;
        return "still-signed-in";
      }
      // 401이었으면 위의 듣는 함수가 완료 문구로 정리했다. 그 밖의 실패는 지워졌는지 모른다
      const ended = deletionNotice.current === null;
      deletionNotice.current = null;
      return ended ? "deleted" : "still-signed-in";
    },
    dismissNotice: () =>
      setSession((current) =>
        current.kind === "signed-out" && current.notice !== null
          ? { kind: "signed-out", notice: null }
          : current,
      ),
  };

  return <AuthContext value={value}>{children}</AuthContext>;
}
