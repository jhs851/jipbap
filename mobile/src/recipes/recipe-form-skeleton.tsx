import { StyleSheet, Text, View } from "react-native";
import { font, radius, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormGroup } from "../ui/form-group";
import { SkeletonBlock } from "../ui/skeleton-block";

/**
 * 수정 폼 로딩 뼈대 (docs/design-v2.md 4.6, 15.7): 머리말(슬롯, 레시피, 영양, 재료)은 바로 보이고 칸 자리만 뼈대.
 * 슬롯 칸(44), 레시피 칸 2개(88), 영양 칸 5개(220, 재료로 계산 칸 포함), 재료 묶음 2개(각 220, 영양 칸이 하나 늘어서),
 * 만드는 법 칸(132 = 5줄, 22.2). 모두 radius.group.
 */
/** 만드는 법 칸 = 5줄 × 22 + 위아래 11씩 (22.2) */
const STEPS_HEIGHT =
  font.body.lineHeight * 5 + (size.row - font.body.lineHeight);

export function RecipeFormSkeleton() {
  const colors = useColors();
  return (
    <View style={styles.container} testID="recipe-form-skeleton">
      <FormGroup header="슬롯" skeletonHeight={size.row} />
      <FormGroup header="레시피" skeletonHeight={size.row * 2} />
      <FormGroup header="영양" skeletonHeight={size.row * 5} />
      <Text
        lineBreakStrategyIOS="hangul-word"
        accessibilityRole="header"
        style={[styles.sectionHeader, { color: colors.inkMuted }]}
      >
        재료
      </Text>
      {[0, 1].map((index) => (
        <View key={index} style={styles.lineGroup}>
          <SkeletonBlock
            width="100%"
            height={size.row * 5}
            borderRadius={radius.group}
          />
        </View>
      ))}
      <FormGroup header="만드는 법" skeletonHeight={STEPS_HEIGHT} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingTop: space.xs, paddingBottom: space.lg },
  sectionHeader: {
    ...font.footnote,
    marginTop: space.lg,
    paddingHorizontal: space.md * 2,
  },
  lineGroup: { marginTop: space.lg, paddingHorizontal: space.md },
});
