import { Pressable, StyleSheet, Text } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

type TextButtonRowProps = {
  label: string;
  onPress: () => void;
  testID?: string;
  /** 글자 색: 기본 accent, 지우기처럼 되돌릴 수 없는 동작은 danger (design-v3 31.6 신청 취소) */
  tone?: "accent" | "danger";
  /** 누를 수 없음 (다른 처리 중): 글자 inkDisabled (v2 1.7) */
  disabled?: boolean;
  /** 처리 중: 이 글자로 바뀌고 누를 수 없다 ("지우는 중…", 31.10) */
  busyLabel?: string;
  busy?: boolean;
  /** VoiceOver 힌트 (누르면 무엇이 되는지 이름만으로 모자랄 때, design-v3 51.3) */
  accessibilityHint?: string;
};

/**
 * 묶음 안의 글자 버튼 칸 (docs/design-v2.md 11.5 "글자 버튼 칸"): 칸 전체가 단추, 글자 `body` `accent` 왼쪽 정렬.
 * 누르는 동안 칸 바탕이 surfaceMuted (1.7 "목록 칸 전체가 누르는 곳이면").
 */
export function TextButtonRow({
  label,
  onPress,
  testID,
  tone = "accent",
  disabled = false,
  busyLabel,
  busy = false,
  accessibilityHint,
}: TextButtonRowProps) {
  const colors = useColors();
  const inactive = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[
          styles.label,
          { color: inactive ? colors.inkDisabled : colors[tone] },
        ]}
      >
        {busy ? (busyLabel ?? label) : label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    justifyContent: "center",
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  label: { ...font.body },
});
