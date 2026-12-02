import { StyleSheet, View } from "react-native";
import { font, radius, size, space } from "../theme/tokens";
import { SkeletonBlock } from "../ui/skeleton-block";

/**
 * 휴지통 로딩 뼈대 (design-v3 36.4): 칸 3개 자리를 한 덩어리로.
 * 칸 하나 = 위 12 + 이름 22 + 4 + 끼니 줄 20 + 8 + 단추 44 + 아래 12 = 122, × 3 = 366.
 */
const ROW_HEIGHT =
  space.sm +
  font.headline.lineHeight +
  space.xxs +
  font.subheadline.lineHeight +
  space.xs +
  size.hit +
  space.sm;

export function TrashSkeleton() {
  return (
    <View style={styles.container} testID="trash-skeleton">
      <SkeletonBlock
        width="100%"
        height={ROW_HEIGHT * 3}
        borderRadius={radius.group}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: space.md },
});
