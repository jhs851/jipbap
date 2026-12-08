import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { SAVE_FAILED } from "../plan/plan-messages";
import { font, fontScale, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { SecondaryButton } from "../ui/secondary-button";
import { ApplyGuideWarning } from "./apply-guide-warning";
import { RECOMMENDATION_CHANGED_GUIDE } from "./assistant-body-messages";
import {
  APPLYING,
  applyGuide,
  applyLabel,
  CANCEL,
  NOTHING_INCLUDED,
  REJECTED_CHANGED,
  REJECTED_OTHER,
  RESEND,
  unchosenGuide,
} from "./assistant-messages";
import {
  APPLY_CONVERSATION_ENDED,
  APPLY_REJECTED_CHANGED,
  NEW_CONVERSATION,
} from "./conversation-messages";
import type { ApplyState } from "./use-assistant-session";

export type AssistantApplyControlsProps = {
  includedCount: number;
  unchosenCount: number;
  applyState: ApplyState;
  onCancel: () => void;
  onApply: () => void;
  onResend: () => void;
  /**
   * 대화 중의 적용 (design-v3 45.6): 거절 문구가 다르고, 대화가 끝났거나 남은 횟수가 없으면 **새 대화로**.
   * 한 문장 일은 null.
   */
  conversation: { canResend: boolean; onNewConversation: () => void } | null;
};

/**
 * 적용 막대의 안 내용 (docs/design-v2.md 16.7, 16.8): 안내 한 줄(footnote, 가운데) → 8 → **취소** | **적용 (n)** (폭 1 : 2).
 * 넣은 줄이 없거나 고르지 않은 줄이 있으면 적용을 누를 수 없다. 거절되면 안내가 바뀌고, 목록을 만든 뒤 바뀜이면
 * 적용 대신 **다시 보내기**. 글자 배율 1.5 이상이면 두 버튼을 위아래로 쌓는다 (적용이 위, 16.9).
 * 한 문장 일은 시트 아래의 적용 막대(assistant-apply-bar), 대화는 아래 막대의 ③ 자리(design-v3 45.4)에 들어간다.
 */
export function AssistantApplyControls({
  includedCount,
  unchosenCount,
  applyState,
  onCancel,
  onApply,
  onResend,
  conversation,
}: AssistantApplyControlsProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const applying = applyState.kind === "applying";
  const blocked = includedCount === 0 || unchosenCount > 0;
  // 하루 기준 계산이 바뀜도 다시 보내기 (design-v3 50.3, changed_since_proposal과 같은 동작)
  const resend =
    applyState.kind === "rejected" &&
    (applyState.changed || applyState.standardChanged);
  const ended = applyState.kind === "ended";

  function guide() {
    if (applyState.kind === "failed") {
      return <NoticeLine kind="failure" text={SAVE_FAILED} />;
    }
    if (ended) {
      return <ApplyGuideWarning text={APPLY_CONVERSATION_ENDED} />;
    }
    if (applyState.kind === "rejected") {
      const changedText =
        conversation === null ? REJECTED_CHANGED : APPLY_REJECTED_CHANGED;
      // 목록을 만든 뒤 바뀜이 함께 있으면 그 안내가 이긴다 (50.3)
      const text = applyState.changed
        ? changedText
        : applyState.standardChanged
          ? RECOMMENDATION_CHANGED_GUIDE
          : REJECTED_OTHER;
      return <ApplyGuideWarning text={text} />;
    }
    if (includedCount > 0 && unchosenCount > 0) {
      return <ApplyGuideWarning text={unchosenGuide(unchosenCount)} icon />;
    }
    return (
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.guide, { color: colors.inkMuted }]}
      >
        {includedCount === 0 ? NOTHING_INCLUDED : applyGuide(includedCount)}
      </Text>
    );
  }

  function primary() {
    if (
      conversation !== null &&
      (ended || (resend && !conversation.canResend))
    ) {
      return (
        <PrimaryButton
          label={NEW_CONVERSATION}
          onPress={conversation.onNewConversation}
        />
      );
    }
    if (resend) return <PrimaryButton label={RESEND} onPress={onResend} />;
    return (
      <PrimaryButton
        label={applyLabel(includedCount)}
        busyLabel={APPLYING}
        busy={applying}
        disabled={blocked}
        onPress={onApply}
      />
    );
  }

  const cancel = (
    <SecondaryButton label={CANCEL} onPress={onCancel} disabled={applying} />
  );

  return (
    <View style={styles.controls}>
      {guide()}
      <View style={[styles.buttons, stacked && styles.stacked]}>
        {stacked ? (
          <>
            {primary()}
            {cancel}
          </>
        ) : (
          <>
            <View style={styles.cancel}>{cancel}</View>
            <View style={styles.apply}>{primary()}</View>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { gap: space.xs },
  guide: { ...font.footnote, textAlign: "center" },
  buttons: { flexDirection: "row", gap: space.xs },
  stacked: { flexDirection: "column" },
  cancel: { flex: 1 },
  apply: { flex: 2 },
});
