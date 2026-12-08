import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { MealRating } from "../../../domain/meal-rating.ts";
import { font, fontWeight, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";
import { RATING_LABELS } from "./plan-format";

const ICONS = {
  again: "hand.thumbsup.fill",
  meh: "hand.thumbsdown.fill",
} as const;

type MealRatingMarkProps = {
  rating: MealRating;
};

/**
 * 끼니 칸 셋째 줄 끝의 평가 표시 (docs/design-v2.md 12.3): ` · ` + 아이콘 + 4 + 글자.
 * 아이콘과 글자는 subheadline 600 ink (좋고 나쁨을 색으로 가르지 않는다). 한 덩어리라 줄이 모자라면 통째로 다음 줄로 내려간다.
 * VoiceOver는 칸 글자 덩어리의 이름이 읽으므로 여기서는 따로 읽지 않는다.
 *
 * 다음 줄로 내려가면 앞의 ` · `를 그리지 않는다 (12.3). 판단은 글자 배율이 아니라 실제 자리다: 덩어리가 줄 맨 앞(x 0)에 놓였는지.
 * 가운뎃점은 자리를 차지한 채 두고(줄 바꿈 계산이 달라져 다시 올라가는 일이 없게) 투명하게 한 뒤,
 * 아이콘과 글자를 그 폭만큼 왼쪽으로 옮겨 그린다 (transform은 배치에 영향이 없다).
 */
export function MealRatingMark({ rating }: MealRatingMarkProps) {
  const colors = useColors();
  const [wrapped, setWrapped] = useState(false);
  const [separatorWidth, setSeparatorWidth] = useState(0);
  return (
    <View
      style={styles.mark}
      testID="meal-rating-mark"
      onLayout={(event) => setWrapped(event.nativeEvent.layout.x === 0)}
    >
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[
          styles.separator,
          { color: colors.inkMuted },
          wrapped && styles.hidden,
        ]}
        onLayout={(event) => setSeparatorWidth(event.nativeEvent.layout.width)}
      >
        {" · "}
      </Text>
      <View
        testID="meal-rating-value"
        style={[
          styles.value,
          wrapped && { transform: [{ translateX: -separatorWidth }] },
        ]}
      >
        <SfSymbol
          name={ICONS[rating]}
          textStyle="subheadline"
          color={colors.ink}
        />
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.label, { color: colors.ink }]}
        >
          {RATING_LABELS[rating]}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { flexDirection: "row", alignItems: "center" },
  separator: { ...font.subheadline },
  hidden: { opacity: 0 },
  value: { flexDirection: "row", alignItems: "center", gap: space.xxs },
  label: { ...font.subheadline, fontWeight: fontWeight.semibold },
});
