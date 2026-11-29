import { Pressable, StyleSheet, Text } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

type TextButtonRowProps = {
  label: string;
  onPress: () => void;
  testID?: string;
};

/**
 * 묶음 안의 글자 버튼 칸 (docs/design-v2.md 11.5 "글자 버튼 칸"): 칸 전체가 단추, 글자 `body` `accent` 왼쪽 정렬.
 * 누르는 동안 칸 바탕이 surfaceMuted (1.7 "목록 칸 전체가 누르는 곳이면").
 */
export function TextButtonRow({ label, onPress, testID }: TextButtonRowProps) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <Text style={[styles.label, { color: colors.accent }]}>{label}</Text>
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
