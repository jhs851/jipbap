import { router, useLocalSearchParams, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { TALK_PATHS, tabOfPath } from "../assistant/assistant-tab";
import { useAuth } from "../auth/auth-context";
import { OFFLINE } from "../auth/auth-messages";
import {
  markPhotoConsentAgreed,
  settlePhotoConsent,
} from "../photo-fill/photo-consent-gate";
import { haptic } from "../theme/tokens";
import { agreeToAiConsent } from "./ai-consent-requests";
import {
  AGREE_AND_ENABLE,
  AGREE_AND_USE,
  CONSENT_BODY,
  CONSENT_FAILED,
  CONSENT_NOTE,
  CONSENT_ROWS,
  CONSENT_SHEET_TITLE,
  CONSENT_TITLE,
} from "./ai-messages";
import { ConsentSheetFrame } from "./consent-sheet-frame";
import { showAiAlert } from "./show-ai-alert";

/**
 * AI 사용 동의 시트 (docs/design-v3/03-ai-consent.md 33장). 탭마다 자기 Stack의 `ai-consent` 화면이다.
 * - 대화 막대에서 왔으면(`from=bar`) 동의하면 이 시트를 대화 시트로 바꾼다. 설정에서 왔으면 닫기만 한다 (33.1)
 * - 레시피 폼의 사진으로 채우기에서 왔으면(`from=photo`) 닫고, 닫혀 사라질 때 폼에 결과를 알린다 → 폼이 액션 시트를 띄우거나
 *   같은 사진을 다시 보낸다 (33.1 표 셋째 줄, 60.5, photo-consent-gate.ts)
 * - 동의하지 않음·아래로 쓸기: 아무것도 보내지 않고 닫는다. 진동 없음 (33.3)
 * - 모양은 ①·② 시트와 같은 부품 (ConsentSheetFrame)
 */
export function AiConsentSheet() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const fromSettings = from === "settings";
  const fromPhoto = from === "photo";
  const tab = tabOfPath(usePathname());
  const { refreshMe } = useAuth();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  // 사진으로 채우기에서 왔으면 닫혀 사라질 때 알린다 (동의하지 않음·아래로 쓸기는 동의하지 않은 것)
  useEffect(() => {
    if (!fromPhoto) return;
    return () => settlePhotoConsent();
  }, [fromPhoto]);

  async function agree() {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    const result = await agreeToAiConsent();
    if (result === "success") {
      await refreshMe();
      setBusy(false);
      haptic.success();
      if (fromPhoto) markPhotoConsentAgreed();
      if (fromSettings || fromPhoto) router.back();
      else router.replace(TALK_PATHS[tab]);
      return;
    }
    setBusy(false);
    if (result === "outdated" || result === "disabled") {
      // 시트를 닫고 경고창 (33.3). 상태는 서버에서 다시 읽는다
      router.back();
      showAiAlert(result);
      void refreshMe();
      return;
    }
    haptic.error();
    setFailure(result === "offline" ? OFFLINE : CONSENT_FAILED);
  }

  return (
    <ConsentSheetFrame
      testID="ai-consent-sheet"
      sheetTitle={CONSENT_SHEET_TITLE}
      icon="sparkles"
      title={CONSENT_TITLE}
      body={CONSENT_BODY}
      rows={CONSENT_ROWS}
      note={CONSENT_NOTE}
      agreeLabel={fromSettings ? AGREE_AND_ENABLE : AGREE_AND_USE}
      busy={busy}
      failure={failure}
      onAgree={() => void agree()}
      onDisagree={() => router.back()}
    />
  );
}
