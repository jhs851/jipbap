import { useState } from "react";
import { Alert } from "react-native";
import type { MeView } from "../../../domain/api-responses.ts";
import { haptic } from "../theme/tokens";
import { type SignedOutNotice, useAuth } from "./auth-context";
import {
  DELETE_FAILED,
  DELETE_OFFLINE,
  DELETE_REAUTH_REQUIRED,
  DELETE_WRONG_PASSWORD,
  PASSWORD_CONFIRM_BODY,
  PASSWORD_CONFIRM_TITLE,
  REAUTH_TITLE,
  reauthBody,
  type SocialProvider,
} from "./auth-messages";
import { deleteAccount } from "./delete-account";
import { signInWithProvider } from "./social-sign-in";

type ConfirmCopy = {
  title: string;
  body: string;
  keep: string;
  destroy: string;
};

/**
 * 계정 지우기 흐름 (docs/design-v3/01-account-entry.md 31.10): 확인 경고창 → 본인 확인 → 지우기 → 결과.
 * - 본인 확인: Apple·Google이 있으면 그 수단으로 다시 로그인(10분 안의 새 세션), 이메일만 있으면 비밀번호 칸 경고창.
 * - 창을 닫거나 취소하면 아무것도 하지 않는다 (문구 없음).
 * - 성공하면 기기의 값을 지우고 로그인 첫 화면 + 쓰는 곳의 완료 문구. 실패하면 지워진 것처럼 보이지 않는다 (F3-04 5번).
 */
export function useAccountDeletion({
  me,
  confirm,
  done,
}: {
  me: MeView | null;
  confirm: ConfirmCopy;
  done: SignedOutNotice;
}) {
  const { finishDeletion } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const social: SocialProvider | null =
    me?.providers.find(
      (provider): provider is SocialProvider =>
        provider === "apple" || provider === "google",
    ) ?? null;

  async function run(password?: string) {
    setDeleting(true);
    setFailure(null);
    const result = await deleteAccount(password);
    if (result === "success") {
      haptic.success();
      await finishDeletion(done, "yes");
      return;
    }
    if (result === "failed") {
      const outcome = await finishDeletion(done, "maybe");
      if (outcome === "deleted") return;
    }
    setDeleting(false);
    haptic.error();
    setFailure(
      result === "wrong-password"
        ? DELETE_WRONG_PASSWORD
        : result === "reauth-required"
          ? DELETE_REAUTH_REQUIRED
          : result === "offline"
            ? DELETE_OFFLINE
            : DELETE_FAILED,
    );
  }

  function verifyThenDelete() {
    if (social !== null) {
      Alert.alert(REAUTH_TITLE, reauthBody(social), [
        { text: "취소", style: "cancel" },
        {
          text: "계속",
          onPress: async () => {
            const signIn = await signInWithProvider(social);
            if (signIn.kind === "success") await run();
            else if (signIn.kind !== "canceled") {
              haptic.error();
              setFailure(DELETE_REAUTH_REQUIRED);
            }
          },
        },
      ]);
      return;
    }
    Alert.prompt(
      PASSWORD_CONFIRM_TITLE,
      PASSWORD_CONFIRM_BODY,
      [
        { text: "취소", style: "cancel" },
        {
          text: "지우기",
          style: "destructive",
          onPress: (password?: string) => {
            if (password === undefined || password === "") return;
            void run(password);
          },
        },
      ],
      "secure-text",
    );
  }

  function start() {
    if (deleting) return;
    Alert.alert(confirm.title, confirm.body, [
      { text: confirm.keep, style: "cancel" },
      {
        text: confirm.destroy,
        style: "destructive",
        onPress: verifyThenDelete,
      },
    ]);
  }

  return { start, deleting, failure };
}
