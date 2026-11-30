import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { SAVE_FAILED } from "../plan/plan-messages";
import { font, fontScale, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { SecondaryButton } from "../ui/secondary-button";
import { ApplyGuideWarning } from "./apply-guide-warning";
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
import type { ApplyState } from "./use-assistant-session";

type AssistantApplyBarProps = {
  includedCount: number;
  unchosenCount: number;
  applyState: ApplyState;
  onCancel: () => void;
  onApply: () => void;
  onResend: () => void;
};

/**
 * 적용 막대 (docs/design-v2.md 16.7, 16.8): 시트 아래(안전 영역 위)에 붙어 늘 보인다. 위 구분선 line.
 * 안내 한 줄(footnote, 가운데) → 8 → **취소** | **적용 (n)** (폭 1 : 2). 넣은 줄이 없거나 고르지 않은 줄이 있으면
 * 적용을 누를 수 없다. 거절되면 안내가 바뀌고, 목록을 만든 뒤 바뀜이면 적용 대신 **다시 보내기**.
 * 글자 배율 1.5 이상이면 두 버튼을 위아래로 쌓는다 (적용이 위, 16.9).
 */
export function AssistantApplyBar({
  includedCount,
  unchosenCount,
  applyState,
  onCancel,
  onApply,
  onResend,
}: AssistantApplyBarProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const applying = applyState.kind === "applying";
  const blocked = includedCount === 0 || unchosenCount > 0;
  const resend = applyState.kind === "rejected" && applyState.changed;

  function guide() {
    if (applyState.kind === "failed") {
      return <NoticeLine kind="failure" text={SAVE_FAILED} />;
    }
    if (applyState.kind === "rejected") {
      return (
        <ApplyGuideWarning text={resend ? REJECTED_CHANGED : REJECTED_OTHER} />
      );
    }
    if (includedCount > 0 && unchosenCount > 0) {
      return <ApplyGuideWarning text={unchosenGuide(unchosenCount)} icon />;
    }
    return (
      <Text style={[styles.guide, { color: colors.inkMuted }]}>
        {includedCount === 0 ? NOTHING_INCLUDED : applyGuide(includedCount)}
      </Text>
    );
  }

  const primary = resend ? (
    <PrimaryButton label={RESEND} onPress={onResend} />
  ) : (
    <PrimaryButton
      label={applyLabel(includedCount)}
      busyLabel={APPLYING}
      busy={applying}
      disabled={blocked}
      onPress={onApply}
    />
  );
  const cancel = (
    <SecondaryButton label={CANCEL} onPress={onCancel} disabled={applying} />
  );

  return (
    <View
      style={[styles.bar, { borderTopColor: colors.line }]}
      testID="assistant-apply-bar"
    >
      {guide()}
      <View style={[styles.buttons, stacked && styles.stacked]}>
        {stacked ? (
          <>
            {primary}
            {cancel}
          </>
        ) : (
          <>
            <View style={styles.cancel}>{cancel}</View>
            <View style={styles.apply}>{primary}</View>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.md,
    paddingTop: space.xs,
    gap: space.xs,
  },
  guide: { ...font.footnote, textAlign: "center" },
  buttons: { flexDirection: "row", gap: space.xs },
  stacked: { flexDirection: "column" },
  cancel: { flex: 1 },
  apply: { flex: 2 },
});
