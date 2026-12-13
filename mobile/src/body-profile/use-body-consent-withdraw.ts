import { useState } from "react";
import { Alert } from "react-native";
import type { BodyConsentKind } from "../../../domain/body-consent.ts";
import { logStatusOf } from "../ai/log-consent-status";
import { useAuth } from "../auth/auth-context";
import { OFFLINE } from "../auth/auth-messages";
import { clearHealthApp } from "../health-app/health-app-store";
import { haptic } from "../theme/tokens";
import {
  AI_WITHDRAW_ALERT,
  AI_WITHDRAWN,
  STORAGE_WITHDRAW_ALERT,
  STORAGE_WITHDRAWN,
  WITHDRAW_FAILED,
} from "./body-consent-messages";
import { withdrawBodyConsent } from "./body-consent-requests";

export type WithdrawNotice = {
  kind: BodyConsentKind;
  tone: "done" | "failure";
  text: string;
};

/**
 * 몸 정보 동의 거두기 (design-v3 47.4): 경고창 → DELETE → `/api/me` 다시 읽기.
 * - 처리 중에는 몸 정보 화면의 다른 단추·뒤로 가기를 막는다 (`withdrawing`)
 * - ① 성공: 완료 알림 줄은 빈 상태 맨 위에. ② 성공·실패와 ① 실패: 그 묶음 안 아래
 * - 실패하면 화면 값은 그대로 (F3-28 5번), 진동 error
 * - ① 거두기 성공 때 건강 앱 기기 값을 지운다 (51.5: 다시 동의하고 가져오면 365일을 다시 읽는다)
 */
export function useBodyConsentWithdraw() {
  const { session, refreshMe } = useAuth();
  // 말로 시키기 기록이 남아 있으면 ① 거두기 경고창 셋째 문장이 다르다 (47.4, F3-70 8번)
  const logKept =
    logStatusOf(session.kind === "signed-in" ? session.me : null) !== "none";
  const [withdrawing, setWithdrawing] = useState<BodyConsentKind | null>(null);
  const [notice, setNotice] = useState<WithdrawNotice | null>(null);

  function confirm(kind: BodyConsentKind) {
    setNotice(null);
    const alert =
      kind === "body_storage" ? STORAGE_WITHDRAW_ALERT : AI_WITHDRAW_ALERT;
    const body =
      kind === "body_storage" && logKept
        ? STORAGE_WITHDRAW_ALERT.bodyLogKept
        : alert.body;
    Alert.alert(alert.title, body, [
      { text: alert.cancel, style: "cancel" },
      {
        text: alert.withdraw,
        style: "destructive",
        onPress: () => void withdraw(kind),
      },
    ]);
  }

  async function withdraw(kind: BodyConsentKind) {
    setWithdrawing(kind);
    const result = await withdrawBodyConsent(kind);
    if (result === "success") {
      if (kind === "body_storage") clearHealthApp();
      await refreshMe();
      setWithdrawing(null);
      haptic.success();
      setNotice({
        kind,
        tone: "done",
        text: kind === "body_storage" ? STORAGE_WITHDRAWN : AI_WITHDRAWN,
      });
      return;
    }
    setWithdrawing(null);
    haptic.error();
    setNotice({
      kind,
      tone: "failure",
      text: result === "offline" ? OFFLINE : WITHDRAW_FAILED,
    });
  }

  return { withdrawing, notice, setNotice, confirm, logKept };
}
