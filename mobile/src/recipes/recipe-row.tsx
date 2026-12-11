import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import type { RecipeListItem } from "../../../domain/recipe-pool-view.ts";
import {
  CARB_FAT_ESTIMATED_LABEL,
  CARB_FAT_ESTIMATED_READER,
  forReader,
  joinBreakingAfterDots,
  macroParts,
} from "../plan/plan-format";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { OutlinePill } from "../ui/outline-pill";
import { SfSymbol } from "../ui/sf-symbol";
import { BLANK_PILL } from "./blank-amount-messages";
import { formatRecipeLine } from "./recipe-format";
import { RecipeIcon } from "./recipe-icon";

/**
 * 4.1의 칸 값 가운데 1.15 토큰 목록에 없는 것 (designer 검토 R4): 최소 높이 82 (10 + 22 + 20 + 20 + 10, 13.3).
 * 안쪽 위아래 10은 size.listRowInset (1.6)
 */
const ROW = { minHeight: 82, paddingVertical: size.listRowInset } as const;

type RecipeRowProps = {
  recipe: RecipeListItem;
  /** 둘째 줄 앞에 끼니(`점심·저녁` 등)를 둔다. 간식 묶음은 두지 않는다 (design-v3 37.3) */
  showMeals: boolean;
  onPress: () => void;
};

/**
 * 레시피 목록의 칸 (docs/design-v2.md 4.1, 13.3, 22.1): 이름(비활성이면 inkMuted + 비활성 알약),
 * 둘째 줄 주 단백질·칼로리, 셋째 줄 탄수·단백질·지방(+ 탄수·지방 추정 알약), 오른쪽 chevron.right.
 * 칸 전체가 누르는 영역이고 누르면 수정 폼으로 밀어 들어간다.
 */
export function RecipeRow({ recipe, showMeals, onPress }: RecipeRowProps) {
  const colors = useColors();
  // 큰 글자면 그림을 칸 가운데가 아니라 첫 줄 위에 맞춘다 (design-v3 39.4)
  const iconTop = useWindowDimensions().fontScale >= fontScale.stackAt;
  const line = formatRecipeLine(recipe, showMeals);
  // 두 끼 레시피는 한 끼 몫 (서버 perMeal, design-v3 38.2)
  const shown = recipe.perMeal ?? recipe;
  const macros = macroParts(shown.carbG, shown.proteinG, shown.fatG);
  const twoMeals = recipe.twoMeals === true;
  const blank = recipe.hasBlankAmount === true;
  const label = [
    recipe.name,
    ...(twoMeals ? ["두 끼"] : []),
    ...(blank ? [BLANK_PILL] : []),
    ...(recipe.isActive ? [] : ["비활성"]),
    line,
    ...macros,
    ...(recipe.carbFatEstimated ? [CARB_FAT_ESTIMATED_READER] : []),
  ].join(", ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={forReader(label)}
      accessibilityHint="두 번 탭하면 수정합니다"
      onPress={onPress}
      testID={`recipe-${recipe.id}`}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <View style={[styles.icon, iconTop && styles.iconTop]}>
        <RecipeIcon protein={recipe.mainProtein} size="list" />
      </View>
      <View style={styles.text}>
        <View style={styles.nameLine}>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[
              styles.name,
              { color: recipe.isActive ? colors.ink : colors.inkMuted },
            ]}
          >
            {recipe.name}
          </Text>
          {twoMeals && <OutlinePill label="두 끼" />}
          {blank && <OutlinePill label={BLANK_PILL} />}
          {!recipe.isActive && <OutlinePill label="비활성" />}
        </View>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.line, { color: colors.inkMuted }]}
        >
          {line}
        </Text>
        <View style={styles.carbFatLine}>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.line, styles.shrink, { color: colors.inkMuted }]}
          >
            {joinBreakingAfterDots(macros)}
          </Text>
          {recipe.carbFatEstimated && (
            <OutlinePill label={CARB_FAT_ESTIMATED_LABEL} />
          )}
        </View>
      </View>
      <SfSymbol
        name="chevron.right"
        size={size.iconSmall}
        color={colors.inkMuted}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: ROW.minHeight,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingVertical: ROW.paddingVertical,
    paddingHorizontal: space.md,
  },
  // 그림과 글자 사이 12 (칸의 gap 8 + 4, design-v3 39.3)
  icon: { marginRight: space.xxs },
  iconTop: { alignSelf: "flex-start" },
  text: { flex: 1 },
  nameLine: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.xs,
  },
  name: { ...font.headline, flexShrink: 1 },
  line: { ...font.subheadline, fontVariant: ["tabular-nums"] },
  shrink: { flexShrink: 1 },
  carbFatLine: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.xs,
  },
});
