import { useEffect, useRef, useState } from "react";
import { Alert, type HostInstance, View } from "react-native";
import { useAuth } from "../auth/auth-context";
import { OFFLINE } from "../auth/auth-messages";
import { useSettingsReveal } from "../settings/settings-reveal-context";
import { haptic, size } from "../theme/tokens";
import { FormGroup } from "../ui/form-group";
import { type NoticeKind, NoticeLine } from "../ui/notice-line";
import {
  LOG_AI_DISABLED_FOOTER_LEAD,
  LOG_AI_OFF_AGREED_FOOTER_LEAD,
  LOG_AI_REQUIRED_FOOTER_LEAD,
  LOG_APP_OUTDATED,
  LOG_DISABLE_ALERT,
  LOG_DISABLE_FAILED,
  LOG_DISABLED_DONE,
  LOG_ENABLE_FAILED,
  LOG_ENABLE_NEEDS_AI_CONSENT,
  LOG_OUTDATED_FOOTER_LEAD,
  LOG_OUTDATED_LABEL_NOTE,
  LOG_SETTINGS_FOOTER,
  LOG_SWITCH_LABEL,
  LOG_UPDATE_ALERT,
} from "./log-consent-messages";
import { agreeToLogConsent, withdrawLogConsent } from "./log-consent-requests";
import { isLogTextOutdated, logConsentOf } from "./log-consent-status";
import { LogSwitchRow } from "./log-switch-row";
import { showAiAlert } from "./show-ai-alert";
import { useAiState } from "./use-ai-state";

type Notice = { kind: NoticeKind; text: string };

/** 처리 중인 일: 켜는 중이면 켜짐 모양, 끄는 중이면 꺼짐 모양으로 누를 수 없다 */
type Pending = "enabling" | "disabling" | null;

/**
 * 설정의 말로 시키기 기록 묶음 (docs/design-v2/07-assistant.md 14.5 "말로 시키기 기록 묶음", design-v3 33.9 6·7).
 * AI 묶음 아래 24, 머리말 없는 묶음 하나 (스위치 칸) + 알림 줄 + 꼬리말(기록 문구 2026-12-11, 앞에 상태별 문장).
 * 서버가 기록 동의 버전을 주지 않으면(칸 없음·version null) 묶음이 없다 (33.9 "보이는 때"). /api/me를 아직 못 읽었으면 칸 자리 뼈대.
 * - 켜기: 바로 POST (꼬리말이 곧 동의 문구). 성공은 알림 줄·진동 없음
 * - 끄기: 경고창 → DELETE. 먼저 꺼진 것처럼 보이지 않는다 (지우기는 서버 응답 뒤에만 "지웠습니다")
 * - AI가 꺼졌거나 동의 전이면 켤 수 없고, 이미 켠 사람은 끌 수만 있다
 */
export function LogConsentGroup() {
  const { session, refreshMe } = useAuth();
  const ai = useAiState();
  const me = session.kind === "signed-in" ? session.me : null;
  const log = logConsentOf(me);
  const [pending, setPending] = useState<Pending>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const noticeRef = useRef<HostInstance>(null);
  // 화면이 주는 함수는 그릴 때마다 새것이라 ref로 잡는다 (알림이 바뀔 때만 움직이게)
  const settingsReveal = useSettingsReveal();
  const reveal = useRef(settingsReveal);
  reveal.current = settingsReveal;

  // 알림 줄이 생기면 대화 막대 밑에 걸리지 않게 보이는 자리로 (v2 14.5 "알림 줄 자리")
  useEffect(() => {
    if (notice === null) return;
    const frame = requestAnimationFrame(() => {
      if (noticeRef.current !== null) reveal.current?.(noticeRef.current);
    });
    return () => cancelAnimationFrame(frame);
  }, [notice]);

  if (me === null) {
    return (
      <FormGroup
        footer={LOG_SETTINGS_FOOTER}
        skeletonHeight={size.row}
        testID="settings-log"
      />
    );
  }
  if (log === null) return null;

  const aiOn = ai === "enabled";
  const agreed = log.status === "agreed";
  const appOutdated = !agreed && isLogTextOutdated(log.version);
  const leads: string[] = [];
  if (!aiOn && agreed) leads.push(LOG_AI_OFF_AGREED_FOOTER_LEAD);
  if (!aiOn && !agreed) {
    leads.push(
      ai === "disabled"
        ? LOG_AI_DISABLED_FOOTER_LEAD
        : LOG_AI_REQUIRED_FOOTER_LEAD,
    );
  }
  if (log.status === "outdated") leads.push(LOG_OUTDATED_FOOTER_LEAD);
  const footer = [...leads, LOG_SETTINGS_FOOTER].join(" ");
  const labelNote = appOutdated
    ? LOG_APP_OUTDATED
    : aiOn && log.status === "outdated"
      ? LOG_OUTDATED_LABEL_NOTE
      : undefined;
  const value =
    pending === "enabling" ? true : pending === "disabling" ? false : agreed;
  const disabled = pending !== null || (!agreed && (!aiOn || appOutdated));

  async function enable() {
    setNotice(null);
    setPending("enabling");
    const result = await agreeToLogConsent();
    if (result === "success") {
      await refreshMe();
      setPending(null);
      return;
    }
    setPending(null);
    if (result === "ai_disabled") {
      showAiAlert("disabled");
      void refreshMe();
      return;
    }
    if (result === "outdated") {
      Alert.alert(LOG_UPDATE_ALERT.title, LOG_UPDATE_ALERT.body, [
        { text: LOG_UPDATE_ALERT.ok },
      ]);
      return;
    }
    haptic.error();
    if (result === "ai_consent_required") void refreshMe();
    setNotice({
      kind: "failure",
      text:
        result === "offline"
          ? OFFLINE
          : result === "ai_consent_required"
            ? LOG_ENABLE_NEEDS_AI_CONSENT
            : LOG_ENABLE_FAILED,
    });
  }

  function confirmDisable() {
    setNotice(null);
    Alert.alert(LOG_DISABLE_ALERT.title, LOG_DISABLE_ALERT.body, [
      { text: LOG_DISABLE_ALERT.cancel, style: "cancel" },
      {
        text: LOG_DISABLE_ALERT.disable,
        style: "destructive",
        onPress: () => void disable(),
      },
    ]);
  }

  async function disable() {
    setPending("disabling");
    const result = await withdrawLogConsent();
    // 시간이 넘었으면 서버에서는 꺼졌을 수 있어 실패여도 다시 읽어 그 상태로 그린다 (14.5, 1.17)
    await refreshMe();
    setPending(null);
    if (result === "success") {
      haptic.success();
      setNotice({ kind: "done", text: LOG_DISABLED_DONE });
      return;
    }
    haptic.error();
    setNotice({
      kind: "failure",
      text: result === "offline" ? OFFLINE : LOG_DISABLE_FAILED,
    });
  }

  return (
    <FormGroup
      footer={footer}
      testID="settings-log"
      notice={
        notice !== null && (
          <View ref={noticeRef}>
            <NoticeLine kind={notice.kind} text={notice.text} />
          </View>
        )
      }
    >
      <LogSwitchRow
        value={value}
        disabled={disabled}
        labelNote={labelNote}
        accessibilityLabel={LOG_SWITCH_LABEL}
        onValueChange={(next) => {
          if (next) void enable();
          else confirmDisable();
        }}
        testID="settings-log-switch"
      />
    </FormGroup>
  );
}
