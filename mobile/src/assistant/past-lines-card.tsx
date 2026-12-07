import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type {
  AssistantProposalLine,
  AssistantProposalNote,
} from "../../../domain/assistant-action.ts";
import { isBodyAction } from "../../../domain/assistant-body-action.ts";
import type { AppliedMark } from "../talk-history/applied-lines";
import {
  APPLIED,
  APPLIED_LINES_LABEL,
  LINE_NOT_APPLIED,
} from "../talk-history/history-messages";
import { font, fontScale, radius, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";
import { useSheetGroupColors } from "../ui/sheet-group-colors";
import { bodyPastTitle, hiddenBodyLineIds } from "./assistant-body-format";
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
  /**
   * 적용한 턴의 줄마다 표시 (대화 기록 46.3, talk-history/applied-lines). 있으면 라벨이 "할 일 목록 · 적용함"이고
   * 줄 제목 아래 4에 "적용함"(ok 체크) / "적용하지 않음". 외식·스킵 줄의 제목은 고른 값으로
   */
  marks?: Record<string, AppliedMark> | null;
  /** 칸 바탕. 없으면 시트 안 상자 바탕 (33.2-1). 화면 바탕이 canvas면 surface (45.3 표) */
  background?: string;
};

/**
 * 지난 할 일 칸 (design-v3 45.3, 46장과 함께 쓰는 부품): 이어 말한 뒤의 할 일 목록·사유를 줄인 것. 읽기만 한다.
 * AI 말풍선과 같은 자리·바탕·모서리·반대쪽 빈 폭, 안쪽 12. 라벨 → 4 → 줄마다 제목 한 줄(줄 사이 4) → 8 → 사유마다 한 줄.
 * VoiceOver는 칸 하나를 한 요소로 읽는다.
 */
export function PastLinesCard({
  lines,
  notes,
  format,
  marks = null,
  background,
}: PastLinesCardProps) {
  const colors = useColors();
  const group = useSheetGroupColors().group;
  const inset =
    useWindowDimensions().fontScale >= fontScale.stackAt
      ? space.md
      : size.bubbleInset;
  const kinds = initialChoices(lines);
  // 몸 정보 저장 줄과 겹치는 몸무게 기록 줄은 빼고 (design-v3 50.5 관찰 3), 몸 정보 줄 제목은 한 줄 모양 (50.1 표)
  const hidden = hiddenBodyLineIds(lines, format.today);
  const rows = lines
    .filter((line) => !hidden.has(line.id))
    .map((line) => {
      const mark = marks?.[line.id] ?? null;
      const kind =
        mark?.applied === true && mark.kind !== null
          ? mark.kind
          : (kinds[line.id]?.kind ?? null);
      return {
        title: isBodyAction(line.preview.action)
          ? bodyPastTitle(line.preview.action, format.today)
          : lineContent(line, kind, format).title,
        applied: mark === null ? null : mark.applied,
      };
    });
  const reasons = notes.map((note) => noteText(note, format.today));
  const markWords =
    marks === null
      ? null
      : rows.map((row) => (row.applied === true ? APPLIED : LINE_NOT_APPLIED));
  return (
    <View style={[styles.row, { paddingRight: inset }]}>
      <View
        accessible
        accessibilityLabel={pastLinesAccessibilityLabel(
          rows.map((row) => row.title),
          reasons,
          markWords,
        )}
        testID="talk-past-lines"
        style={[styles.card, { backgroundColor: background ?? group }]}
      >
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.label, { color: colors.inkMuted }]}
        >
          {marks === null ? PAST_LINES_LABEL : APPLIED_LINES_LABEL}
        </Text>
        {rows.length > 0 && (
          <View style={styles.titles}>
            {rows.map((row, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 서버가 준 순서 그대로이고 바뀌지 않는다
              <View key={index} style={styles.lineBlock}>
                <Text
                  lineBreakStrategyIOS="hangul-word"
                  style={[styles.line, { color: colors.ink }]}
                >
                  {row.title}
                </Text>
                {row.applied === true && (
                  <View style={styles.mark}>
                    <SfSymbol
                      name="checkmark.circle.fill"
                      textStyle="footnote"
                      color={colors.ok}
                    />
                    <Text
                      lineBreakStrategyIOS="hangul-word"
                      style={[styles.markText, { color: colors.ok }]}
                    >
                      {APPLIED}
                    </Text>
                  </View>
                )}
                {row.applied === false && (
                  <Text
                    lineBreakStrategyIOS="hangul-word"
                    style={[styles.markText, { color: colors.inkMuted }]}
                  >
                    {LINE_NOT_APPLIED}
                  </Text>
                )}
              </View>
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
                  lineBreakStrategyIOS="hangul-word"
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
  lineBlock: { gap: space.xxs },
  line: { ...font.subheadline },
  mark: { flexDirection: "row", alignItems: "center", gap: space.xxs },
  markText: { ...font.footnote },
  reasons: { marginTop: space.xs, gap: space.xxs },
  reason: { flexDirection: "row", alignItems: "flex-start", gap: space.xxs },
  reasonText: { flex: 1 },
});
