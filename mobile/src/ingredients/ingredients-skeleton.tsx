import { StyleSheet, View } from "react-native";
import { font, radius, skeleton, space } from "../theme/tokens";
import { SkeletonBlock } from "../ui/skeleton-block";
import { ROW_PADDING } from "./ingredient-sizes";

/** 칸 하나 = 위 10 + 이름 22 + 4 + 둘째 줄 20 + 아래 10 (58.2 상태 표) */
const ROW_HEIGHT =
  ROW_PADDING +
  font.body.lineHeight +
  space.xxs +
  font.subheadline.lineHeight +
  ROW_PADDING;
const ROWS = 4;

/**
 * 재료 관리 로딩 뼈대 (design-v3 58.2 상태 표): 머리말 자리(footnote 18, 폭 160, 모서리 0) → 8 → 칸 4개 한 덩어리(264, radius.group).
 */
export function IngredientsSkeleton() {
  return (
    <View style={styles.container} testID="ingredients-skeleton">
      <View style={styles.header}>
        <SkeletonBlock
          width={skeleton.lineWidth}
          height={font.footnote.lineHeight}
        />
      </View>
      <SkeletonBlock
        width="100%"
        height={ROW_HEIGHT * ROWS}
        borderRadius={radius.group}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: space.md },
  header: { paddingHorizontal: space.md, marginBottom: space.xs },
});
