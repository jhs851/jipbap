import { StyleSheet, useWindowDimensions, View } from "react-native";
import { font, radius, space } from "../theme/tokens";
import { SkeletonBlock } from "../ui/skeleton-block";

/** 4.2 로딩 뼈대의 값 가운데 1.15 토큰 목록에 없는 것 (보고에 적었다): 제목 폭 80, 칸 4개 덩어리 328 (82 × 4, 13.9) */
const SKELETON = { titleWidth: 80, rowsHeight: 328 } as const;

/** 레시피 목록 로딩 뼈대 (docs/design-v2.md 4.2): 묶음 제목 줄 자리, 8 아래 칸 4개 자리를 한 덩어리로. */
export function RecipeListSkeleton() {
  const { fontScale } = useWindowDimensions();
  return (
    <View style={styles.container} testID="recipe-list-skeleton">
      <SkeletonBlock
        width={SKELETON.titleWidth}
        height={font.headline.lineHeight * fontScale}
      />
      <View style={styles.rows}>
        <SkeletonBlock
          width="100%"
          height={SKELETON.rowsHeight}
          borderRadius={radius.group}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: space.md, paddingTop: space.lg },
  rows: { marginTop: space.xs },
});
