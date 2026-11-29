import { StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "./sf-symbol";

/**
 * 입력 칸 바로 아래의 오류 줄 (docs/design-v2.md 1.7 "입력이 잘못됐을 때"): 같은 묶음 안 한 줄,
 * 앞에 exclamationmark.circle.fill 13 + 4 + footnote danger. 좌우 16, 위아래 8.
 */
export function FormFieldError({ message }: { message: string }) {
  const colors = useColors();
  return (
    <View style={styles.row} accessible accessibilityLabel={message}>
      <SfSymbol
        name="exclamationmark.circle.fill"
        size={font.footnote.fontSize}
        color={colors.danger}
      />
      <Text style={[styles.text, { color: colors.danger }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xxs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  text: { ...font.footnote, flex: 1 },
});
