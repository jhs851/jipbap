import { StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";
import { TextButton } from "../ui/text-button";

type AssistantNoteLineProps = {
  text: string;
  /** 문장 아래 4의 글자 버튼 (v2 16.12-1 화면 안내, design-v3 50.4). 없으면 null */
  action: { label: string; onPress: () => void } | null;
};

/**
 * 할 수 없는 것 한 칸의 모양 (docs/design-v2.md 16.4): `info.circle.fill`(warn) + 8 + 문장(subheadline ink). 체크 없음.
 * 글자 버튼은 문장 아래 4, footnote 600 accent (16.12-1).
 */
export function AssistantNoteLine({ text, action }: AssistantNoteLineProps) {
  const colors = useColors();
  return (
    <View style={styles.row} testID="assistant-note">
      <SfSymbol
        name="info.circle.fill"
        textStyle="subheadline"
        color={colors.warn}
      />
      <View style={styles.body}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.text, { color: colors.ink }]}
        >
          {text}
        </Text>
        {action !== null && (
          <View style={styles.button}>
            <TextButton
              label={action.label}
              textStyle="footnote"
              onPress={action.onPress}
            />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xs,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
  },
  body: { flex: 1 },
  text: { ...font.subheadline },
  button: { alignItems: "flex-start", marginTop: space.xxs },
});
