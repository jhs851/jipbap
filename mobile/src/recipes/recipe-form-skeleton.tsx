import { StyleSheet, View } from "react-native";
import { radius, size, space } from "../theme/tokens";
import { SkeletonBlock } from "../ui/skeleton-block";

/** 수정 폼 로딩 뼈대 (docs/design-v2.md 4.6): 슬롯 칸(44), 레시피 칸 4개(176), 재료 묶음 2개(각 176). 모두 radius.group */
const FOUR_ROWS = size.row * 4;

export function RecipeFormSkeleton() {
  return (
    <View style={styles.container} testID="recipe-form-skeleton">
      {[size.row, FOUR_ROWS, FOUR_ROWS, FOUR_ROWS].map((height, index) => (
        <SkeletonBlock
          // biome-ignore lint/suspicious/noArrayIndexKey: 자리 순서가 곧 키다
          key={index}
          width="100%"
          height={height}
          borderRadius={radius.group}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: space.md,
    paddingTop: space.lg,
    gap: space.lg,
  },
});
