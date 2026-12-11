import { StyleSheet, Text, View } from "react-native";
import type { RecipeDetail } from "../../../domain/recipe-pool-view.ts";
import { forReader } from "../plan/plan-format";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { OutlinePill } from "../ui/outline-pill";
import { BLANK_PILL } from "./blank-amount-messages";
import { formatMeals, MAIN_PROTEIN_LABELS } from "./recipe-format";
import { RecipeIcon } from "./recipe-icon";

/**
 * 레시피 보기 머리 (design-v3 42.2 1번): 그림 28 + 12 + 이름(title2, 머리말), 이름 시작점에서 알약(두 끼·분량 빔·비활성·휴지통, 58.7-1)과
 * `{점심·저녁} · {돼지}` (간식은 `간식`).
 */
export function RecipeViewHead({ recipe }: { recipe: RecipeDetail }) {
  const colors = useColors();
  const pills = [
    ...(recipe.twoMeals === true ? ["두 끼"] : []),
    ...(recipe.hasBlankAmount === true ? [BLANK_PILL] : []),
    ...(recipe.isActive ? [] : ["비활성"]),
    ...((recipe.hiddenAt ?? null) === null ? [] : ["휴지통"]),
  ];
  const meals = formatMeals(recipe.meals ?? [recipe.slot]);
  const line =
    recipe.mainProtein === null
      ? meals
      : `${meals} · ${MAIN_PROTEIN_LABELS[recipe.mainProtein]}`;
  return (
    <View style={styles.head}>
      <View style={styles.iconSlot}>
        <RecipeIcon protein={recipe.mainProtein} size="list" />
      </View>
      <View style={styles.text}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          accessibilityRole="header"
          style={[styles.name, { color: colors.ink }]}
        >
          {recipe.name}
        </Text>
        <View
          style={styles.second}
          accessible
          accessibilityLabel={forReader([...pills, line].join(", "))}
        >
          {pills.map((pill) => (
            <OutlinePill key={pill} label={pill} />
          ))}
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[
              styles.line,
              pills.length > 0 && styles.afterPills,
              { color: colors.inkMuted },
            ]}
          >
            {line}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
    paddingTop: space.xs,
    paddingHorizontal: space.md,
  },
  // 그림은 이름 첫 줄 가운데 (39.3): title2 줄 높이 28과 그림 28이 같다
  iconSlot: { minHeight: font.title2.lineHeight, justifyContent: "center" },
  text: { flex: 1 },
  name: { ...font.title2 },
  second: {
    marginTop: space.xxs,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.xxs,
  },
  // 알약들 + 8 + 끼니 글자 (알약 사이 4에 4를 더한다)
  afterPills: { marginLeft: space.xxs },
  line: { ...font.subheadline },
});
