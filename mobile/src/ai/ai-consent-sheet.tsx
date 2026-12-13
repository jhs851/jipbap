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
  AGREE_AND_CONTINUE,
  AGREE_AND_ENABLE,
  AGREE_AND_USE,
  CONSENT_BODY,
  CONSENT_FAILED,
  CONSENT_NOTE,
  CONSENT_ROWS,
  CONSENT_SHEET_TITLE,
  CONSENT_TITLE,
  RECONSENT_BODY,
  RECONSENT_BODY_PHOTO,
  RECONSENT_CHANGED_ROW,
  RECONSENT_TITLE,
} from "./ai-messages";
import { ConsentSheetFrame } from "./consent-sheet-frame";
import { consentSheetKindOf } from "./consent-sheet-kind";
import { CONTINUE, LOG_ONLY_FAILED } from "./log-consent-messages";
import { agreeToLogConsent } from "./log-consent-requests";
import { LogConsentSection } from "./log-consent-section";
import { isLogTextOutdated, logConsentOf } from "./log-consent-status";
import { showAiAlert } from "./show-ai-alert";

/** 기록 동의만 실패한 줄 (33.3) */
function logOnlyFailedLine(reason: "offline" | "outdated" | "failed"): string {
  const f = LOG_ONLY_FAILED;
  if (reason === "outdated") return `${f.first} ${f.outdated} ${f.last}`;
  if (reason === "offline") {
    return `${f.first} ${f.second} ${f.offline} ${f.last}`;
  }
  return `${f.first} ${f.second} ${f.last}`;
}

/**
 * AI 사용 동의 시트 (docs/design-v3/03-ai-consent.md 33장). 탭마다 자기 Stack의 `ai-consent` 화면이다.
 * - 대화 막대에서 왔으면(`from=bar`) 동의하면 이 시트를 대화 시트로 바꾼다. 설정에서 왔으면 닫기만 한다 (33.1)
 * - 레시피 폼의 사진으로 채우기에서 왔으면(`from=photo`) 닫고, 닫혀 사라질 때 폼에 결과를 알린다 → 폼이 액션 시트를 띄우거나
 *   같은 사진을 다시 보낸다 (33.1 표 셋째 줄, 60.5, photo-consent-gate.ts)
 * - 동의하지 않음·아래로 쓸기: 아무것도 보내지 않고 닫는다. 진동 없음 (33.3)
 * - 모양은 ①·② 시트와 같은 부품 (ConsentSheetFrame)
 * - 다시 동의 판 (design-v3 60.7): 제목·설명이 바뀌고 맨 위에 "바뀐 것" 칸. 판 1의 주 버튼은 "동의하고 계속"
 * - 6-1 말로 시키기 기록 (33.2 6-1, 33.3, 33.9): 서버가 기록 동의 버전을 줄 때만. 켜고 동의하면 AI 동의가 성공한 뒤 기록 동의를 보낸다.
 *   기록 동의만 실패하면 시트를 열어 둔 채 AI 동의는 된 상태로 바꾸고 주 버튼을 **계속**으로 (보조 버튼 없음).
 *   이미 켠 사람은 스위치 대신 "켜짐" (이 시트에서 끄지 않는다, DELETE 없음)
 */
export function AiConsentSheet() {
  const { from, variant } = useLocalSearchParams<{
    from?: string;
    variant?: string;
  }>();
  const fromSettings = from === "settings";
  const fromPhoto = from === "photo";
  const tab = tabOfPath(usePathname());
  const { session, refreshMe } = useAuth();
  // 판은 연 때 정한다 (동의 뒤 /api/me를 다시 읽어도 시트 글이 바뀌지 않게). 사진에서 열었으면 부른 쪽이 정하고,
  // 대화 막대·설정에서 열었으면 옛 버전에 동의한 적이 있는지로 판 2를 고른다 (60.7 "언제 나오나" 셋째 줄)
  const [kind] = useState(() =>
    consentSheetKindOf(
      variant,
      session.kind === "signed-in" ? session.me : null,
    ),
  );
  // 기록 동의도 연 때의 값으로 그린다 (AI 동의 뒤 /api/me를 다시 읽어도 칸이 바뀌지 않게)
  const [log] = useState(() =>
    logConsentOf(session.kind === "signed-in" ? session.me : null),
  );
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [logOn, setLogOn] = useState(false);
  /** AI 동의는 저장했고 기록 동의만 실패한 뒤 (33.3) */
  const [aiAgreed, setAiAgreed] = useState(false);
  /** 서버가 이 앱의 기록 문구 버전을 받지 않았다 (400): 스위치를 켤 수 없다 */
  const [logRejected, setLogRejected] = useState(false);
  const logAppOutdated = log !== null && isLogTextOutdated(log.version);
  const logSwitchShown = log !== null && log.status !== "agreed";

  // 사진으로 채우기에서 왔으면 사라질 때 알린다 (동의하지 않음·아래로 쓸기는 동의하지 않은 것).
  // 화면은 닫힘 움직임이 시작될 때 사라지므로, 액션 시트를 닫힘이 끝난 뒤 띄우는 일은 폼 쪽(use-photo-fill.ts)이 맡는다
  useEffect(() => {
    if (!fromPhoto) return;
    return () => settlePhotoConsent();
  }, [fromPhoto]);

  function finish() {
    haptic.success();
    if (fromPhoto) markPhotoConsentAgreed();
    if (fromSettings || fromPhoto) router.back();
    else router.replace(TALK_PATHS[tab]);
  }

  /** AI 동의가 된 뒤 기록 동의 (33.3). 성공이면 true */
  async function sendLog(): Promise<boolean> {
    const result = await agreeToLogConsent();
    if (result === "success") return true;
    if (result === "ai_disabled") {
      // 그사이 꺼짐: 시트를 닫고 v2 14.3 경고창
      setBusy(false);
      router.back();
      showAiAlert("disabled");
      void refreshMe();
      return false;
    }
    setBusy(false);
    setAiAgreed(true);
    setLogOn(false);
    if (result === "outdated") setLogRejected(true);
    haptic.error();
    setFailure(
      logOnlyFailedLine(
        result === "offline" || result === "outdated" ? result : "failed",
      ),
    );
    return false;
  }

  async function agree() {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    if (aiAgreed) {
      // **계속**: 스위치가 켜져 있으면 기록 동의만 다시, 꺼져 있으면 보내지 않고 닫는다
      if (logOn && !(await sendLog())) return;
      await refreshMe();
      setBusy(false);
      finish();
      return;
    }
    const result = await agreeToAiConsent();
    if (result === "success") {
      if (logSwitchShown && logOn && !(await sendLog())) {
        void refreshMe();
        return;
      }
      await refreshMe();
      setBusy(false);
      finish();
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
      title={kind === "consent" ? CONSENT_TITLE : RECONSENT_TITLE}
      body={
        kind === "consent"
          ? CONSENT_BODY
          : kind === "reconsent-photo"
            ? RECONSENT_BODY_PHOTO
            : RECONSENT_BODY
      }
      rows={
        kind === "consent"
          ? CONSENT_ROWS
          : [RECONSENT_CHANGED_ROW, ...CONSENT_ROWS]
      }
      note={CONSENT_NOTE}
      agreeLabel={
        aiAgreed
          ? CONTINUE
          : kind === "reconsent-photo"
            ? AGREE_AND_CONTINUE
            : fromSettings
              ? AGREE_AND_ENABLE
              : AGREE_AND_USE
      }
      busy={busy}
      failure={failure}
      onAgree={() => void agree()}
      onDisagree={() => router.back()}
      disagreeHidden={aiAgreed}
      beforeActions={
        log !== null && (
          <LogConsentSection
            alreadyOn={log.status === "agreed"}
            value={logOn}
            disabled={busy || logAppOutdated || logRejected}
            appOutdated={logAppOutdated}
            onValueChange={(next) => {
              setFailure(null);
              setLogOn(next);
            }}
          />
        )
      }
    />
  );
}
