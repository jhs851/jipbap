import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import type { BodyConsentKind } from "../../../domain/body-consent.ts";
import { ConsentSheetFrame } from "../ai/consent-sheet-frame";
import { showAiAlert } from "../ai/show-ai-alert";
import { useAuth } from "../auth/auth-context";
import { OFFLINE } from "../auth/auth-messages";
import { haptic } from "../theme/tokens";
import {
  AI_AGREED,
  AI_CONSENT_FIRST,
  AI_SHEET,
  BODY_CONSENT_FAILED,
  BODY_OUTDATED_ALERT,
  STORAGE_SHEET,
} from "./body-consent-messages";
import { leaveBodyAiNotice } from "./body-consent-notice";
import { BODY_PROFILE_PATH, storageConsentHref } from "./body-consent-paths";
import { agreeToBodyConsent } from "./body-consent-requests";
import { bodyInputHref } from "./body-profile-paths";
import { useBodyConsent } from "./use-body-consent";

type BodyConsentSheetProps = {
  kind: BodyConsentKind;
  /** 온보딩(로그인 묶음)에서 연 ① 시트 */
  onboarding?: boolean;
};

/**
 * 몸 정보 동의 시트 둘 (docs/design-v3/17-body-consent.md 47.2 ①, 47.3-1 ② 설정에서). 모양은 AI 동의 시트와 같은 부품이다.
 * - 보내는 버전은 `/api/me`의 version (47.1). version이 null이면 입구가 숨어 이 시트가 열리지 않는다
 * - 다시 동의 전(outdated)이면 제목만 "바뀐 내용에 다시 동의해 주세요"
 * - 동의하지 않음·쓸어 닫음: 아무것도 보내지 않고 닫는다. 진동 없음
 * - ① 성공: 설정 칸에서 왔으면(`from=entry`) 몸 정보 화면 + 입력 화면으로, 온보딩이면 입력 화면으로, 몸 정보 화면·입력 화면에서 왔으면 닫기만.
 * - ② 성공·거절: 닫고 몸 정보 화면 ② 묶음의 알림 줄로 알린다 (47.4)
 */
export function BodyConsentSheet({
  kind,
  onboarding = false,
}: BodyConsentSheetProps) {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const consent = useBodyConsent();
  const { refreshMe } = useAuth();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const state =
    consent === null
      ? null
      : consent[kind === "body_storage" ? "storage" : "ai"];
  const text = kind === "body_storage" ? STORAGE_SHEET : AI_SHEET;

  async function agree() {
    if (busy || state === null || state.version === null) return;
    setBusy(true);
    setFailure(null);
    const result = await agreeToBodyConsent(kind, state.version);
    if (result === "offline" || result === "failed") {
      setBusy(false);
      haptic.error();
      setFailure(result === "offline" ? OFFLINE : BODY_CONSENT_FAILED);
      return;
    }
    if (result === "success") {
      await refreshMe();
      setBusy(false);
      haptic.success();
      router.back();
      if (kind === "body_ai") {
        leaveBodyAiNotice({ kind: "done", text: AI_AGREED });
      } else if (onboarding && from !== "screen") {
        // 온보딩: 입력 화면이 온보딩 위로 밀어 들어온다 (47.2 표 첫 줄)
        router.push(bodyInputHref("onboarding"));
      } else if (from === "entry") {
        // 설정 칸에서: 몸 정보 화면과 입력 화면이 함께 (입력 화면이 보이고, 뒤로 가면 몸 정보 화면. 47.2 표 둘째 줄)
        router.push(BODY_PROFILE_PATH);
        router.push(bodyInputHref("settings"));
      }
      // 몸 정보 화면·입력 화면에서 연 시트(from=screen)는 닫기만. 누른 동작은 그 화면이 이어서 한다 (47.2 셋째·넷째 줄)
      return;
    }
    setBusy(false);
    router.back();
    void refreshMe();
    switch (result) {
      case "outdated":
        Alert.alert(BODY_OUTDATED_ALERT.title, BODY_OUTDATED_ALERT.body, [
          { text: BODY_OUTDATED_ALERT.ok },
        ]);
        return;
      case "ai_disabled":
        showAiAlert("disabled");
        return;
      case "ai_consent_required":
        haptic.error();
        leaveBodyAiNotice({ kind: "failure", text: AI_CONSENT_FIRST });
        return;
      case "body_consent_required":
        // 그사이 ①을 거둠: ① 시트 (47.4, 47.2 넷째 줄)
        router.push(storageConsentHref("screen"));
        return;
    }
  }

  return (
    <ConsentSheetFrame
      testID={
        kind === "body_storage"
          ? "body-storage-consent-sheet"
          : "body-ai-consent-sheet"
      }
      sheetTitle={text.sheetTitle}
      icon={kind === "body_storage" ? "heart.text.square" : "sparkles"}
      title={state?.status === "outdated" ? text.outdatedTitle : text.title}
      body={text.body}
      rows={text.rows}
      note={text.note}
      agreeLabel={text.agree}
      busy={busy}
      failure={failure}
      onAgree={() => void agree()}
      onDisagree={() => router.back()}
    />
  );
}
