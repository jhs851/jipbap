import { useEffect, useState } from "react";
import { Alert, Keyboard } from "react-native";
import { ConsentSheetFrame } from "../ai/consent-sheet-frame";
import { useAuth } from "../auth/auth-context";
import { OFFLINE } from "../auth/auth-messages";
import {
  AI_SHEET,
  BODY_CONSENT_FAILED,
  BODY_OUTDATED_ALERT,
} from "../body-profile/body-consent-messages";
import { agreeToBodyConsent } from "../body-profile/body-consent-requests";
import { useBodyConsent } from "../body-profile/use-body-consent";
import { haptic } from "../theme/tokens";
import { SheetCloseButton } from "../ui/sheet-close-button";

type BodyAiConsentContentProps = {
  /** 동의 성공: 원래 모양으로 돌아와 같은 말을 다시 보낸다 */
  onAgreed: () => void;
  /** 동의하지 않음·닫기 */
  onDeclined: () => void;
  /** 그사이 ①을 거둠 (403 body_consent_required) */
  onStorageConsentMissing: () => void;
  /** AI가 꺼졌거나 AI 동의가 필요해짐 (45.5 표의 그 줄) */
  onAiRejected: (reason: "ai_disabled" | "ai_consent_required") => void;
  /** 업데이트 경고창 뒤 원래 모양으로 */
  onClosed: () => void;
};

/**
 * 말로 시키기 시트 안에서 ② 몸 정보 AI 전송 동의 내용으로 바뀐 모양 (docs/design-v3/17-body-consent.md 47.3-2, 20-talk-body.md 50.2).
 * 머리 제목 **몸 정보 AI 전송 동의**, 스크롤 영역은 47.3-1의 1~7번, 아래 막대는 없다. 머리 오른쪽 닫기는 **동의하지 않음**과 같다
 * (대화를 끝내지 않는다). 바뀌는 움직임 없음, 키보드는 내려간다.
 * 시트 안 직접 자식이 [머리, 스크롤]이 되도록 ConsentSheetFrame을 그대로 돌려준다.
 */
export function BodyAiConsentContent({
  onAgreed,
  onDeclined,
  onStorageConsentMissing,
  onAiRejected,
  onClosed,
}: BodyAiConsentContentProps) {
  const consent = useBodyConsent();
  const { refreshMe } = useAuth();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const ai = consent?.ai ?? null;

  useEffect(() => {
    Keyboard.dismiss();
  }, []);

  async function agree() {
    if (busy || ai === null || ai.version === null) return;
    setBusy(true);
    setFailure(null);
    const result = await agreeToBodyConsent("body_ai", ai.version);
    if (result === "offline" || result === "failed") {
      setBusy(false);
      haptic.error();
      setFailure(result === "offline" ? OFFLINE : BODY_CONSENT_FAILED);
      return;
    }
    if (result === "success") {
      await refreshMe();
      haptic.success();
      onAgreed();
      return;
    }
    void refreshMe();
    switch (result) {
      case "outdated":
        onClosed();
        Alert.alert(BODY_OUTDATED_ALERT.title, BODY_OUTDATED_ALERT.body, [
          { text: BODY_OUTDATED_ALERT.ok },
        ]);
        return;
      case "ai_disabled":
      case "ai_consent_required":
        onAiRejected(result);
        return;
      case "body_consent_required":
        haptic.error();
        onStorageConsentMissing();
        return;
    }
  }

  return (
    <ConsentSheetFrame
      testID="talk-body-ai-consent"
      sheetTitle={AI_SHEET.sheetTitle}
      icon="sparkles"
      title={
        ai?.status === "outdated" ? AI_SHEET.outdatedTitle : AI_SHEET.title
      }
      body={AI_SHEET.body}
      rows={AI_SHEET.rows}
      note={AI_SHEET.note}
      agreeLabel={AI_SHEET.agreeInTalk}
      busy={busy}
      failure={failure}
      onAgree={() => void agree()}
      onDisagree={onDeclined}
      headerTrailing={<SheetCloseButton disabled={busy} onPress={onDeclined} />}
    />
  );
}
