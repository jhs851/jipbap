import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type {
  AssistantProposalLine,
  AssistantProposalNote,
} from "../../../domain/assistant-action.ts";
import { font, fontScale, radius, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";
import { useSheetGroupColors } from "../ui/sheet-group-colors";
import { type LineFormatContext, lineContent } from "./assistant-line-format";
import { noteText } from "./assistant-note-text";
import { initialChoices } from "./assistant-selection";
import {
  PAST_LINES_LABEL,
  pastLinesAccessibilityLabel,
} from "./conversation-messages";

type PastLinesCardProps = {
  lines: readonly AssistantProposalLine[];
  notes: readonly AssistantProposalNote[];
  format: LineFormatContext;
};

/**
 * 지난 할 일 칸 (design-v3 45.3, 46장과 함께 쓰는 부품): 이어 말한 뒤의 할 일 목록·사유를 줄인 것. 읽기만 한다.
 * AI 말풍선과 같은 자리·바탕·모서리·반대쪽 빈 폭, 안쪽 12. 라벨 → 4 → 줄마다 제목 한 줄(줄 사이 4) → 8 → 사유마다 한 줄.
 * VoiceOver는 칸 하나를 한 요소로 읽는다.
 */
export function PastLinesCard({ lines, notes, format }: PastLinesCardProps) {
  const colors = useColors();
  const group = useSheetGroupColors().group;
  const inset =
    useWindowDimensions().fontScale >= fontScale.stackAt
      ? space.md
      : size.bubbleInset;
  const kinds = initialChoices(lines);
  const titles = lines.map(
    (line) => lineContent(line, kinds[line.id]?.kind ?? null, format).title,
  );
  const reasons = notes.map((note) => noteText(note, format.today));
  return (
    <View style={[styles.row, { paddingRight: inset }]}>
      <View
        accessible
        accessibilityLabel={pastLinesAccessibilityLabel(titles, reasons)}
        testID="talk-past-lines"
        style={[styles.card, { backgroundColor: group }]}
      >
        <Text style={[styles.label, { color: colors.inkMuted }]}>
          {PAST_LINES_LABEL}
        </Text>
        {titles.length > 0 && (
          <View style={styles.titles}>
            {titles.map((title, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 서버가 준 순서 그대로이고 바뀌지 않는다
              <Text key={index} style={[styles.line, { color: colors.ink }]}>
                {title}
              </Text>
            ))}
          </View>
        )}
        {reasons.length > 0 && (
          <View style={styles.reasons}>
            {reasons.map((reason, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 서버가 준 순서 그대로이고 바뀌지 않는다
              <View key={index} style={styles.reason}>
                <SfSymbol
                  name="info.circle.fill"
                  textStyle="subheadline"
                  color={colors.warn}
                />
                <Text
                  style={[
                    styles.line,
                    styles.reasonText,
                    { color: colors.ink },
                  ]}
                >
                  {reason}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { width: "100%", alignItems: "flex-start" },
  card: { borderRadius: radius.group, padding: space.sm },
  label: { ...font.footnote },
  titles: { marginTop: space.xxs, gap: space.xxs },
  line: { ...font.subheadline },
  reasons: { marginTop: space.xs, gap: space.xxs },
  reason: { flexDirection: "row", alignItems: "flex-start", gap: space.xxs },
  reasonText: { flex: 1 },
});
