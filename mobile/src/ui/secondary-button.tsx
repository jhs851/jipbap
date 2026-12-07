import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { font, radius, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "./fade-pressable";
import { SfSymbol, type SfSymbolName } from "./sf-symbol";

type SecondaryButtonProps = {
  label: string;
  onPress: () => void;
  /** 처리 중이면 이 글자와 처리 중 표시가 보이고 누를 수 없다 (1.7 "처리 중인 버튼") */
  busyLabel?: string;
  busy?: boolean;
  /** 누를 수 없음: 글자 inkDisabled, 바탕 surfaceMuted 그대로 (1.7) */
  disabled?: boolean;
  /** 글자 앞 아이콘 (확장 연결의 "복사했습니다" 앞 checkmark, design-v3 35.2) */
  icon?: SfSymbolName;
  /** 다른 단추에 높이를 맞출 때의 최소 높이 (로그인 첫 화면의 로그인 단추 셋, design-v3 31.3). 50보다 작으면 50 */
  minHeight?: number;
  /** 글자 색: 기본 accent, 되돌릴 수 없는 동작은 danger (design-v3 49.3 **이 기록 지우기**) */
  tone?: "accent" | "danger";
};

/** 보조 버튼: 폭 전체, 높이 50, 바탕 surfaceMuted, 글자 accent headline (docs/design-v2.md 1.7). */
export function SecondaryButton({
  label,
  onPress,
  busyLabel,
  busy = false,
  disabled = false,
  icon,
  minHeight,
  tone = "accent",
}: SecondaryButtonProps) {
  const colors = useColors();
  const inactive = busy || disabled;
  const labelColor = disabled ? colors.inkDisabled : colors[tone];
  return (
    <FadePressable
      accessibilityRole="button"
      accessibilityLabel={busy ? busyLabel : label}
      accessibilityState={{ busy, disabled: inactive }}
      disabled={inactive}
      onPress={onPress}
      style={[
        styles.button,
        minHeight !== undefined && {
          minHeight: Math.max(size.buttonLarge, minHeight),
        },
        { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <View style={styles.row}>
        {busy && <ActivityIndicator size="small" color={colors.inkMuted} />}
        {!busy && icon !== undefined && (
          <SfSymbol name={icon} size={size.iconSmall} color={labelColor} />
        )}
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.label, { color: labelColor }]}
        >
          {busy ? busyLabel : label}
        </Text>
      </View>
    </FadePressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: "stretch",
    minHeight: size.buttonLarge,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.md,
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.xs },
  label: { ...font.headline, textAlign: "center" },
});
