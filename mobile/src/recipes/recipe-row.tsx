import { Pressable, StyleSheet, Text, View } from "react-native";
import type { RecipeListItem } from "../../../domain/recipe-pool-view.ts";
import {
  ESTIMATED_READER,
  formatCarbFat,
  forReader,
} from "../plan/plan-format";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { OutlinePill } from "../ui/outline-pill";
import { SfSymbol } from "../ui/sf-symbol";
import { formatRecipeLine } from "./recipe-format";

/**
 * 4.1의 칸 값 가운데 1.15 토큰 목록에 없는 것 (designer 검토 R4: 토큰으로 옮길지 designer가 1.15에서 정한다):
 * 최소 높이 82 (10 + 22 + 20 + 20 + 10, 13.3), 안쪽 위아래 10
 */
const ROW = { minHeight: 82, paddingVertical: 10 } as const;

type RecipeRowProps = {
  recipe: RecipeListItem;
  onPress: () => void;
};

/**
 * 레시피 목록의 칸 (docs/design-v2.md 4.1, 13.3): 이름(비활성이면 inkMuted + 비활성 알약), 둘째 줄,
 * 셋째 줄 탄수·지방(+ 추정 알약), 오른쪽 chevron.right.
 * 칸 전체가 누르는 영역이고 누르면 수정 폼으로 밀어 들어간다.
 */
export function RecipeRow({ recipe, onPress }: RecipeRowProps) {
  const colors = useColors();
  const line = formatRecipeLine(recipe);
  const carbFat = formatCarbFat(recipe.carbG, recipe.fatG, "탄수·지방 값 없음");
  const label = [
    recipe.name,
    ...(recipe.isActive ? [] : ["비활성"]),
    line,
    carbFat,
    ...(recipe.carbFatEstimated ? [ESTIMATED_READER] : []),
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
      <View style={styles.text}>
        <View style={styles.nameLine}>
          <Text
            style={[
              styles.name,
              { color: recipe.isActive ? colors.ink : colors.inkMuted },
            ]}
          >
            {recipe.name}
          </Text>
          {!recipe.isActive && <OutlinePill label="비활성" />}
        </View>
        <Text style={[styles.line, { color: colors.inkMuted }]}>{line}</Text>
        <View style={styles.carbFatLine}>
          <Text style={[styles.line, { color: colors.inkMuted }]}>
            {carbFat}
          </Text>
          {recipe.carbFatEstimated && <OutlinePill label="추정" />}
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
  text: { flex: 1 },
  nameLine: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.xs,
  },
  name: { ...font.headline, flexShrink: 1 },
  line: { ...font.subheadline, fontVariant: ["tabular-nums"] },
  carbFatLine: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.xs,
  },
});
