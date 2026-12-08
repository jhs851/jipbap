import { Pressable, StyleSheet, Text } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";

type PolicyLinkRowProps = {
  onPress: () => void;
  disabled: boolean;
};

/**
 * 묶음 안의 "처리방침 보기" 칸 (design-v3 31.5 확인 묶음 칸 3): `body` `accent` + 오른쪽 끝 chevron.right 13 `inkMuted`.
 * 누르면 앱 안 브라우저로 처리방침 (31.9).
 */
export function PolicyLinkRow({ onPress, disabled }: PolicyLinkRowProps) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.label, { color: colors.accent }]}
      >
        처리방침 보기
      </Text>
      <SfSymbol
        name="chevron.right"
        size={size.iconSmall}
        color={colors.inkMuted}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  label: { ...font.body, flex: 1 },
});
