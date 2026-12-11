import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { perMealValue } from "../../../domain/recipe.ts";
import { formatNumber } from "../plan/plan-format";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import type { RecipeDraft } from "./recipe-draft";

function whole(text: string): number | null {
  const trimmed = text.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : null;
}

/**
 * 두 끼 레시피 폼의 보기 전용 칸 "한 끼 몫" (design-v3 38.1 2번): 위 네 칸의 지금 값을 서버와 같은 규칙(반, .5 올림,
 * domain/recipe.ts perMealValue)으로 나눠 보인다. 칼로리나 단백질이 비었으면 "두 끼 몫을 넣으면 보입니다".
 */
export function PerMealRow({ draft }: { draft: RecipeDraft }) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const kcal = whole(draft.kcal);
  const protein = whole(draft.proteinG);
  const carb = whole(draft.carbG);
  const fat = whole(draft.fatG);
  const main =
    kcal === null || protein === null
      ? "두 끼 몫을 넣으면 보입니다"
      : `${formatNumber(perMealValue(kcal, true))} kcal · 단백질 ${formatNumber(perMealValue(protein, true))} g`;
  const sub =
    carb === null || fat === null
      ? null
      : `탄수 ${formatNumber(perMealValue(carb, true))} g · 지방 ${formatNumber(perMealValue(fat, true))} g`;
  return (
    <View
      style={[styles.row, stacked && styles.stacked]}
      accessible
      accessibilityLabel={["한 끼 몫", main, ...(sub === null ? [] : [sub])]
        .join(", ")
        .replaceAll(" · ", ", ")}
    >
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.label, { color: colors.ink }]}
      >
        한 끼 몫
      </Text>
      <View style={stacked ? null : styles.values}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[
            styles.value,
            !stacked && styles.right,
            { color: colors.inkMuted },
          ]}
        >
          {main}
        </Text>
        {sub !== null && (
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[
              styles.sub,
              !stacked && styles.right,
              { color: colors.inkMuted },
            ]}
          >
            {sub}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: size.valueRowInset,
  },
  stacked: { flexDirection: "column", gap: space.xxs },
  label: { ...font.body },
  values: { flex: 1 },
  value: { ...font.body, fontVariant: ["tabular-nums"] },
  sub: { ...font.subheadline, fontVariant: ["tabular-nums"] },
  right: { textAlign: "right" },
});
