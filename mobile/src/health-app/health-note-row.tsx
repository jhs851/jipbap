import { StyleSheet, Text, View } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

type HealthNoteRowProps = {
  text: string;
  testID?: string;
};

/**
 * 묶음 안의 설명 칸 (design-v3 51.3 값 없음 ②): 누를 수 없음, `footnote` `inkMuted`, 여러 줄.
 * 칸 높이·여백은 다른 칸(글자 버튼 칸, v2 11.5)과 같게 둔다 (51.3에 따로 정한 값이 없다).
 */
export function HealthNoteRow({ text, testID }: HealthNoteRowProps) {
  const colors = useColors();
  return (
    <View style={styles.row} testID={testID}>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.text, { color: colors.inkMuted }]}
      >
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    justifyContent: "center",
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  text: { ...font.footnote },
});
