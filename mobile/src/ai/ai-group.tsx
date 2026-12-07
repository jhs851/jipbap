import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { useAuth } from "../auth/auth-context";
import { OFFLINE } from "../auth/auth-messages";
import { HISTORY_TITLE } from "../talk-history/history-messages";
import { haptic, size, space } from "../theme/tokens";
import { FormGroup } from "../ui/form-group";
import { type NoticeKind, NoticeLine } from "../ui/notice-line";
import { PushRow } from "../ui/push-row";
import { TextButtonRow } from "../ui/text-button-row";
import { ValueRow } from "../ui/value-row";
import { consentHref } from "./ai-consent-paths";
import { withdrawAiConsent } from "./ai-consent-requests";
import {
  AGREE_AND_ENABLE,
  AI_FOOTER,
  AI_GROUP_HEADER,
  AI_ROW_LABEL,
  AI_VALUE,
  WITHDRAW,
  WITHDRAW_ALERT,
  WITHDRAW_FAILED,
  WITHDRAWING,
  WITHDRAWN,
} from "./ai-messages";
import { showAiAlert } from "./show-ai-alert";
import { useAiState } from "./use-ai-state";

type Notice = { kind: NoticeKind; text: string };

/**
 * 설정의 "AI" 묶음 (docs/design-v2/07-assistant.md 14.5, 옛 "AI 잠금" 묶음). 자리는 설정 맨 아래.
 * 위쪽 **저장** 단추와 상관없이 따로 동작한다. 설정 탭이 나타날 때 `/api/me`를 다시 읽는다 (14.2).
 * - 칸 1 다음에 **대화 기록** (세 상태 모두, design-v3 46.1)
 * - 꺼짐: 값 **꺼짐**만
 * - 동의 전: 값 **동의 전** + **동의하고 켜기** → 동의 시트(33장, 동의해도 대화 시트는 열지 않음)
 * - 켜짐: 값 **켜짐** + **동의 거두기** → 경고창 → `DELETE /api/me/ai-consent`
 * 아직 `/api/me`를 읽지 못했으면 칸 1 자리 뼈대.
 */
export function AiGroup() {
  const ai = useAiState();
  const { refreshMe } = useAuth();
  const [withdrawing, setWithdrawing] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  // refreshMe는 그릴 때마다 새 함수라 ref로 잡는다 (나타날 때 한 번만 읽게)
  const refreshRef = useRef(refreshMe);
  refreshRef.current = refreshMe;
  useFocusEffect(
    useCallback(() => {
      void refreshRef.current();
      return () => setNotice(null);
    }, []),
  );

  function confirmWithdraw() {
    Alert.alert(WITHDRAW_ALERT.title, WITHDRAW_ALERT.body, [
      { text: WITHDRAW_ALERT.cancel, style: "cancel" },
      {
        text: WITHDRAW_ALERT.withdraw,
        style: "destructive",
        onPress: () => void withdraw(),
      },
    ]);
  }

  async function withdraw() {
    setWithdrawing(true);
    setNotice(null);
    const result = await withdrawAiConsent();
    if (result === "success") {
      await refreshMe();
      setWithdrawing(false);
      haptic.success();
      setNotice({ kind: "done", text: WITHDRAWN });
      return;
    }
    setWithdrawing(false);
    haptic.error();
    setNotice({
      kind: "failure",
      text: result === "offline" ? OFFLINE : WITHDRAW_FAILED,
    });
  }

  if (ai === "unknown") {
    return (
      <FormGroup
        header={AI_GROUP_HEADER}
        skeletonHeight={size.row}
        testID="settings-ai"
      />
    );
  }

  const state = ai === "outdated" ? "required" : ai;
  return (
    <FormGroup
      header={AI_GROUP_HEADER}
      footer={AI_FOOTER[state]}
      testID="settings-ai"
    >
      <ValueRow
        label={AI_ROW_LABEL}
        value={AI_VALUE[state]}
        valueTone={state === "enabled" ? "ink" : "inkMuted"}
      />
      {/* 대화 기록 (design-v3 46.1): 세 상태 모두. 꺼진 사람도 꺼지기 전 기록을 보고 지운다 */}
      <PushRow
        label={HISTORY_TITLE}
        value=""
        accessibilityLabel={HISTORY_TITLE}
        onPress={() => {
          setNotice(null);
          router.push("/settings/conversations");
        }}
        testID="settings-conversations"
      />
      {state === "required" && (
        <TextButtonRow
          label={AGREE_AND_ENABLE}
          onPress={() => {
            setNotice(null);
            if (ai === "outdated") showAiAlert("outdated");
            else router.push(consentHref("settings", "settings"));
          }}
        />
      )}
      {state === "enabled" && (
        <TextButtonRow
          label={WITHDRAW}
          tone="danger"
          busy={withdrawing}
          busyLabel={WITHDRAWING}
          onPress={confirmWithdraw}
        />
      )}
      {notice !== null && (
        <View style={styles.notice}>
          <NoticeLine kind={notice.kind} text={notice.text} />
        </View>
      )}
    </FormGroup>
  );
}

const styles = StyleSheet.create({
  notice: { paddingHorizontal: space.md, paddingVertical: space.xs },
});
