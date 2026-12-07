import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import type { WeightRecordView } from "../../../domain/body-profile.ts";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";
import { recordReaderText, recordValueText } from "./weight-record-format";
import { SOURCE_LABEL } from "./weight-record-messages";

type WeightRecordRowProps = {
  record: WeightRecordView;
  /** 왼쪽 날짜 글자: 기록 화면은 `12.7(월)`, 몸 정보 화면은 올해가 아니면 `2025.12.7(일)` (49.2) */
  dateText: string;
  onPress: () => void;
  disabled?: boolean;
};

/**
 * 몸무게 기록 한 줄 (design-v3 49.2 "줄", 49.1 5번과 같은 부품): 날짜 `body` → 12 → 값 `body` 고정폭 숫자 → 출처 `footnote` `inkMuted`
 * → `chevron.right`. 값은 자르지 않고 줄을 바꾼다. 글자 배율 1.5 이상이면 날짜·값·출처가 세 줄로 쌓이고 화살표는 오른쪽 가운데.
 * 출처는 글자로 알린다(색·아이콘 아님, 51.6). 누르면 고치기 화면.
 */
export function WeightRecordRow({
  record,
  dateText,
  onPress,
  disabled = false,
}: WeightRecordRowProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={recordReaderText(record)}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={`weight-record-${record.date}`}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <View style={[styles.text, stacked && styles.textStacked]}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.body, styles.tabular, { color: colors.ink }]}
        >
          {dateText}
        </Text>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[
            styles.body,
            styles.tabular,
            !stacked && styles.valueBeside,
            { color: colors.ink },
          ]}
        >
          {recordValueText(record)}
        </Text>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.source, { color: colors.inkMuted }]}
        >
          {SOURCE_LABEL[record.source]}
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
    gap: space.xxs,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  text: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  textStacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    gap: space.xxs,
  },
  body: { ...font.body },
  tabular: { fontVariant: ["tabular-nums"] },
  valueBeside: { flex: 1 },
  source: { ...font.footnote },
});
