import { StyleSheet, Text, View } from "react-native";
import type { AssistantProposalNote } from "../../../domain/assistant-action.ts";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";
import { TextButton } from "../ui/text-button";
import {
  OUT_OF_SCOPE,
  OUT_OF_SCOPE_NO_SCREEN,
  SCREEN_HINTS,
} from "./assistant-messages";
import { reasonMessage } from "./assistant-reasons";

type AssistantNoteRowProps = {
  note: AssistantProposalNote;
  today: string;
  /** out_of_scope의 화면 안내 단추 (16.12-1): 시트를 닫고 그 탭으로 */
  onGoToScreen: (screen: NonNullable<AssistantProposalNote["screen"]>) => void;
};

/**
 * 할 수 없는 것 한 칸 (docs/design-v2.md 16.4): `info.circle.fill`(warn) + 8 + 사유 문구(subheadline ink). 체크 없음.
 * out_of_scope는 화면 안내 문장과 글자 버튼(문장 아래 4, footnote 600 accent)이 붙는다 (16.12-1).
 * 만드는 법이 비어 있음(no_recipe_steps)도 같은 화면 안내 버튼이 붙는다 (22.2).
 */
export function AssistantNoteRow({
  note,
  today,
  onGoToScreen,
}: AssistantNoteRowProps) {
  const colors = useColors();
  const hint = note.screen === null ? null : SCREEN_HINTS[note.screen];
  const text =
    note.reason === "out_of_scope"
      ? [
          note.quote === null
            ? OUT_OF_SCOPE
            : `"${note.quote}": ${OUT_OF_SCOPE}`,
          hint === null ? OUT_OF_SCOPE_NO_SCREEN : hint.sentence,
        ].join(" ")
      : reasonMessage(note.reason, note, today);
  return (
    <View style={styles.row} testID="assistant-note">
      <SfSymbol
        name="info.circle.fill"
        textStyle="subheadline"
        color={colors.warn}
      />
      <View style={styles.body}>
        <Text style={[styles.text, { color: colors.ink }]}>{text}</Text>
        {(note.reason === "out_of_scope" ||
          note.reason === "no_recipe_steps") &&
          note.screen !== null &&
          hint !== null && (
            <View style={styles.button}>
              <TextButton
                label={hint.button}
                textStyle="footnote"
                onPress={() => {
                  if (note.screen !== null) onGoToScreen(note.screen);
                }}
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
