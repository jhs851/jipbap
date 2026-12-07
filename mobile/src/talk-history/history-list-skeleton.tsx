import { StyleSheet, useWindowDimensions, View } from "react-native";
import { font, radius, space } from "../theme/tokens";
import { SkeletonBlock } from "../ui/skeleton-block";

/**
 * 대화 기록 목록의 로딩 뼈대 (design-v3 46.5): 칸 3개 자리 한 덩어리.
 * 칸 하나 = 위 12 + 처음 말 한 줄 + 4 + 때 줄 + 아래 12, 글자 배율을 곱한다.
 */
export function HistoryListSkeleton() {
  const { fontScale } = useWindowDimensions();
  const row =
    space.sm * 2 +
    (font.body.lineHeight + space.xxs + font.footnote.lineHeight) * fontScale;
  return (
    <View style={styles.container} testID="history-skeleton">
      <SkeletonBlock
        width="100%"
        height={row * 3}
        borderRadius={radius.group}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: space.md },
});
