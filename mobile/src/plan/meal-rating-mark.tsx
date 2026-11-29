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
 */
export function MealRatingMark({ rating }: MealRatingMarkProps) {
  const colors = useColors();
  return (
    <View style={styles.mark} testID="meal-rating-mark">
      <Text style={[styles.separator, { color: colors.inkMuted }]}>
        {" · "}
      </Text>
      <View style={styles.value}>
        <SfSymbol
          name={ICONS[rating]}
          size={font.subheadline.fontSize}
          color={colors.ink}
        />
        <Text style={[styles.label, { color: colors.ink }]}>
          {RATING_LABELS[rating]}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { flexDirection: "row", alignItems: "center" },
  separator: { ...font.subheadline },
  value: { flexDirection: "row", alignItems: "center", gap: space.xxs },
  label: { ...font.subheadline, fontWeight: fontWeight.semibold },
});
