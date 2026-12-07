import { useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { font, fontScale, fontWeight, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import type { RecommendationRow } from "./recommendation-format";

type RecommendationValueRowProps = {
  row: RecommendationRow;
};

/**
 * 추천 기준 화면 하루 기준 묶음의 한 칸 (design-v3 48.4 A-1): 라벨 왼쪽 `body` `ink`, 값 오른쪽 `body` `inkMuted`(새 값 숫자만 `ink` semibold).
 * 배율과 상관없이 값이 라벨 옆 한 줄에 들어가지 않으면 라벨 아래 줄로 쌓는다 (`계산값(어림)`이 낱말 가운데서 끊기지 않게).
 * 배율 1.5 이상이면 처음부터 쌓는다 (v2 1.5). VoiceOver는 칸을 한 덩어리로 읽는다.
 */
export function RecommendationValueRow({ row }: RecommendationValueRowProps) {
  const colors = useColors();
  const { fontScale: scale } = useWindowDimensions();
  // 옆에 두었더니 값이 두 줄이 된 글자. 값이 바뀌면(다시 그린 추천) 다시 옆에서 재 본다
  const [wrappedValue, setWrappedValue] = useState<string | null>(null);
  const valueText = row.parts.map((part) => part.text).join("");
  const stacked = scale >= fontScale.stackAt || wrappedValue === valueText;
  return (
    <View
      accessible
      accessibilityLabel={row.accessibilityLabel}
      testID={`recommendation-${row.key}`}
      style={[styles.row, stacked && styles.stacked]}
    >
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.text, { color: colors.ink }]}
      >
        {row.label}
      </Text>
      <Text
        lineBreakStrategyIOS="hangul-word"
        onTextLayout={(event) => {
          if (!stacked && event.nativeEvent.lines.length > 1) {
            setWrappedValue(valueText);
          }
        }}
        style={[
          styles.text,
          !stacked && styles.value,
          { color: colors.inkMuted },
        ]}
      >
        {row.parts.map((part, index) => (
          <Text
            // biome-ignore lint/suspicious/noArrayIndexKey: 순서가 바뀌지 않는 글자 조각
            key={index}
            style={
              part.emphasis
                ? [styles.emphasis, { color: colors.ink }]
                : undefined
            }
          >
            {part.text}
          </Text>
        ))}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  stacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    justifyContent: "center",
    gap: space.xxs,
  },
  text: { ...font.body },
  value: { flexShrink: 1, textAlign: "right" },
  emphasis: { fontWeight: fontWeight.semibold },
});
