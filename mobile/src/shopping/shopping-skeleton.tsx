import { StyleSheet, useWindowDimensions, View } from "react-native";
import { font, radius, space } from "../theme/tokens";
import { SkeletonBlock } from "../ui/skeleton-block";
import { ITEM_ROW_HEIGHT } from "./shopping-sizes";

/**
 * 장보기 로딩 뼈대 (docs/design-v2.md 3.7): 머리말 자리 두 줄(줄 높이 × 배율, 사이 4), 24 아래 품목 칸 3개 자리(사이 8).
 */
export function ShoppingSkeleton() {
  const { fontScale } = useWindowDimensions();
  const line = font.subheadline.lineHeight * fontScale;
  return (
    <View style={styles.container} testID="shopping-skeleton">
      <View style={styles.header}>
        <SkeletonBlock width="100%" height={line} />
        <SkeletonBlock width="100%" height={line} />
      </View>
      <View style={styles.rows}>
        {[0, 1, 2].map((index) => (
          <SkeletonBlock
            key={index}
            width="100%"
            height={ITEM_ROW_HEIGHT}
            borderRadius={radius.group}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: space.md },
  header: { gap: space.xxs },
  rows: { marginTop: space.lg, gap: space.xs },
});
