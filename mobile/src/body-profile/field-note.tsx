import { StyleSheet, Text } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

type FieldNoteProps = {
  text: string;
  testID?: string;
};

/** 칸 아래 설명 줄 (design-v3 48.3 "칸 아래 설명 줄·오류 문구는 칸 안 아래 footnote"): 같은 묶음 안, footnote inkMuted, 좌우 16 */
export function FieldNote({ text, testID }: FieldNoteProps) {
  const colors = useColors();
  return (
    <Text
      lineBreakStrategyIOS="hangul-word"
      style={[styles.note, { color: colors.inkMuted }]}
      testID={testID}
    >
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  note: {
    ...font.footnote,
    paddingHorizontal: space.md,
    paddingBottom: space.xs,
  },
});
