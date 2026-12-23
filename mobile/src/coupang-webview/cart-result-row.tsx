import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { font, fontWeight, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { resultMarkWidthOf } from "./cart-result-mark-width";
import type { CartRunItem } from "./cart-run-model";
import {
  RESULT_MARK,
  type ResultRowText,
  resultRowLabelOf,
} from "./cart-run-text";

type CartResultRowProps = {
  item: CartRunItem;
  row: ResultRowText;
  /** 결과 묶음 안의 위치 (첫 실패 줄로 스크롤해 둘 때) */
  onLayout?: (y: number) => void;
};

/**
 * 결과 묶음의 한 줄 (design-v3 54.8 4번): 상태 글자 칸(최소 20, 배율을 따라 커짐 — 54.12, BUG-RA-7) + 글(subheadline), 덧붙임 줄은 글 시작점에서 4 아래 footnote.
 * VoiceOver는 한 줄로 읽고 상태 글자는 "담음·실패·남음"으로 읽는다(20.15). 색만으로 알리지 않는다(글자·문장이 함께).
 */
export function CartResultRow({ item, row, onLayout }: CartResultRowProps) {
  const colors = useColors();
  const mark = RESULT_MARK[row.mark];
  const markWidth = resultMarkWidthOf(useWindowDimensions().fontScale);
  return (
    <View
      accessible
      accessibilityLabel={resultRowLabelOf(item, row)}
      onLayout={(event) => onLayout?.(event.nativeEvent.layout.y)}
      style={styles.row}
    >
      <Text
        testID="cart-result-mark"
        style={[styles.mark, { minWidth: markWidth, color: colors[mark.tone] }]}
      >
        {mark.glyph}
      </Text>
      <View style={styles.texts}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.line, { color: colors.ink }]}
        >
          {row.line}
        </Text>
        {row.extras.map((extra) => (
          <Text
            key={extra.text}
            lineBreakStrategyIOS="hangul-word"
            style={[styles.extra, { color: colors[extra.tone] }]}
          >
            {extra.text}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
  },
  mark: {
    ...font.subheadline,
    fontWeight: fontWeight.semibold,
  },
  texts: { flex: 1 },
  line: { ...font.subheadline },
  extra: { ...font.footnote, marginTop: space.xxs },
});
