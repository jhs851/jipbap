import { StyleSheet, Text, View } from "react-native";
import type { RecipeFormIngredient } from "../../../domain/recipe-pool-view.ts";
import { forReader } from "../plan/plan-format";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { formatBasis, formatNutritionNumber } from "./recipe-format";

type IngredientNutritionViewProps = {
  /** VoiceOver 이름 앞에 붙는 `재료 {n}` */
  prefix: string;
  ingredient: RecipeFormIngredient;
};

/**
 * 기존 재료의 영양 칸 (docs/design-v2.md 15.5, Q58 B): 보기 전용, 고치는 칸·고칠 수 있어 보이는 표시가 없다.
 * `영양 (100 g당)` / `185 kcal · 단백질 21.3 g` / `탄수 0 g · 지방 10.6 g` / `출처: …`. 값이 없으면 `값 없음`과 안내 한 줄.
 * 단위가 없는 재료(분량 없음)에는 이 칸을 두지 않는다 (부르는 쪽이 정한다).
 */
export function IngredientNutritionView({
  prefix,
  ingredient,
}: IngredientNutritionViewProps) {
  const colors = useColors();
  const { nutrition, nutritionSource } = ingredient;

  if (nutrition === null) {
    return (
      <View
        style={styles.row}
        accessible
        accessibilityLabel={`${prefix} 영양, 값 없음, 재료로 계산에서 빠집니다`}
      >
        <View style={styles.firstLine}>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.label, { color: colors.ink }]}
          >
            영양
          </Text>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.label, { color: colors.inkMuted }]}
          >
            값 없음
          </Text>
        </View>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.source, { color: colors.inkMuted }]}
        >
          재료로 계산에서 빠집니다.
        </Text>
      </View>
    );
  }

  const n = formatNutritionNumber;
  const basis = `${formatBasis(nutrition.basis.unit)}당`;
  const energy = `${n(nutrition.kcal)} kcal · 단백질 ${n(nutrition.proteinG)} g`;
  const carbFat = `탄수 ${n(nutrition.carbG)} g · 지방 ${n(nutrition.fatG)} g`;
  const source =
    nutritionSource === null || nutritionSource === ""
      ? null
      : `출처: ${nutritionSource}`;
  const label = [
    `${prefix} 영양`,
    basis,
    energy,
    carbFat,
    ...(source === null ? [] : [source]),
  ].join(", ");

  return (
    <View style={styles.row} accessible accessibilityLabel={forReader(label)}>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.label, { color: colors.ink }]}
      >
        영양 ({basis})
      </Text>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.value, { color: colors.inkMuted }]}
      >
        {energy}
      </Text>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.value, { color: colors.inkMuted }]}
      >
        {carbFat}
      </Text>
      {source !== null && (
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.source, { color: colors.inkMuted }]}
        >
          {source}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // 안쪽 위아래 11 = (44 − 22) ÷ 2, 좌우 16 (15.5)
  row: {
    paddingHorizontal: space.md,
    paddingVertical: (size.row - font.body.lineHeight) / 2,
  },
  firstLine: { flexDirection: "row", justifyContent: "space-between" },
  label: { ...font.body },
  value: { ...font.subheadline, fontVariant: ["tabular-nums"] },
  source: { ...font.footnote },
});
