import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ConversationListItem } from "../../../domain/conversation.ts";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";
import {
  APPLIED,
  firstTextLine,
  NOT_APPLIED,
  ROW_HINT,
} from "./history-messages";
import { formatHistoryMoment } from "./history-time";

type HistoryRowProps = {
  item: ConversationListItem;
  now: Date;
  disabled: boolean;
  onOpen: () => void;
};

/**
 * 대화 칸 (design-v3 46.2): 안쪽 위아래 12·좌우 16. 줄 1 처음 말(body ink, 줄 바꿈) → 4 → 줄 2 `{때} · {적용}`(footnote inkMuted),
 * 오른쪽 chevron.right 13 × 글자 배율(46.2 고침, 배율을 따라 커진다). 칸 하나를 VoiceOver 한 요소로 읽는다.
 */
export function HistoryRow({ item, now, disabled, onOpen }: HistoryRowProps) {
  const colors = useColors();
  const first = firstTextLine(item.firstText);
  const when = formatHistoryMoment(item.lastActivityAt, now);
  const applied = item.state === "applied" ? APPLIED : NOT_APPLIED;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${first}, ${when}, ${applied}`}
      accessibilityHint={ROW_HINT}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onOpen}
      testID={`history-row-${item.id}`}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <View style={styles.texts}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.first, { color: colors.ink }]}
        >
          {first}
        </Text>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.meta, { color: colors.inkMuted }]}
        >
          {`${when} · ${applied}`}
        </Text>
      </View>
      <SfSymbol
        name="chevron.right"
        textStyle="footnote"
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
    paddingVertical: space.sm,
  },
  texts: { flex: 1, gap: space.xxs },
  first: { ...font.body },
  meta: { ...font.footnote },
});
