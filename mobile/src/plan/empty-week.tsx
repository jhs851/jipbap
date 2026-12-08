import type { ReactNode, Ref } from "react";
import { type HostInstance, StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { PrimaryButton } from "../ui/primary-button";

type EmptyWeekProps = {
  past: boolean;
  /** 다른 저장이 진행 중이면 누를 수 없다 (2.7) */
  disabled: boolean;
  /** 짜는 중: 처리 중 표시 + "짜는 중…" (2.7) */
  regenerating: boolean;
  /** 새로 짜기: 확인 없이 바로 (2.7) */
  onRegenerate: () => void;
  /** 새로 짜기 버튼 아래 기억해 둔 일정 묶음 (17.1). 없으면 undefined */
  remembered?: ReactNode;
  /** 새로 짜기 버튼 (기억을 모두 지운 뒤 VoiceOver 포커스, 17.3) */
  regenerateRef?: Ref<HostInstance>;
};

/**
 * 식단 없는 주의 빈 화면 (docs/design-v2.md 2.10). 요약·끼니 자리에 온다.
 * 이번·미래 주는 주 버튼 "새로 짜기", 과거 주는 버튼이 없다.
 */
export function EmptyWeek({
  past,
  disabled,
  regenerating,
  onRegenerate,
  remembered,
  regenerateRef,
}: EmptyWeekProps) {
  const colors = useColors();
  return (
    <View style={styles.container} testID="empty-week">
      <Text
        lineBreakStrategyIOS="hangul-word"
        accessibilityRole="header"
        style={[styles.title, { color: colors.ink }]}
      >
        {past ? "이 주에는 식단이 없습니다" : "이 주는 아직 식단이 없습니다"}
      </Text>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.body, { color: colors.inkMuted }]}
      >
        {past
          ? "지난 주는 보기 전용이라 새로 짤 수 없습니다."
          : "새로 짜기를 누르면 일주일 식단이 만들어집니다."}
      </Text>
      {!past && (
        <View style={styles.button}>
          <PrimaryButton
            ref={regenerateRef}
            label="새로 짜기"
            busyLabel="짜는 중…"
            busy={regenerating}
            disabled={disabled}
            onPress={onRegenerate}
          />
        </View>
      )}
      {remembered}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    paddingHorizontal: space.md,
    paddingVertical: space.xl,
    gap: space.xs,
  },
  title: { ...font.title2, textAlign: "center" },
  body: { ...font.body, textAlign: "center" },
  button: { alignSelf: "stretch", marginTop: space.lg - space.xs },
});
