import { StyleSheet, useWindowDimensions, View } from "react-native";
import { font, radius, size, skeleton, space } from "../theme/tokens";
import { SkeletonBlock } from "../ui/skeleton-block";

/**
 * 레시피 보기 로딩 뼈대 (design-v3 42.4): 머리 자리(이름 줄 title2 + 4 + subheadline), 24 아래 영양 칸 4개(176),
 * 24 아래 재료 칸 4개(176), 24 아래 만드는 법 칸(132). 덩어리는 radius.group.
 */
const ROWS_HEIGHT = size.row * 4;
const STEPS_HEIGHT = 132;

export function RecipeViewSkeleton() {
  const { fontScale } = useWindowDimensions();
  return (
    <View style={styles.container} testID="recipe-view-skeleton">
      <SkeletonBlock
        width={skeleton.lineWidth}
        height={font.title2.lineHeight * fontScale}
      />
      <View style={styles.small}>
        <SkeletonBlock
          width={skeleton.lineWidth}
          height={font.subheadline.lineHeight * fontScale}
        />
      </View>
      {[ROWS_HEIGHT, ROWS_HEIGHT, STEPS_HEIGHT].map((height, index) => (
        <View key={String(index)} style={styles.block}>
          <SkeletonBlock
            width="100%"
            height={height}
            borderRadius={radius.group}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: space.md, paddingTop: space.xs },
  small: { marginTop: space.xxs },
  block: { marginTop: space.lg },
});
