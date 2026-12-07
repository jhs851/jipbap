import { StyleSheet, useWindowDimensions, View } from "react-native";
import { font, radius, size, skeleton, space } from "../theme/tokens";
import { SkeletonBlock } from "../ui/skeleton-block";

/**
 * 한 대화의 로딩 뼈대 (design-v3 46.5): 머리 줄 자리(폭 160, footnote 높이 × 배율, 가운데) → 16 →
 * 덩어리 하나 (높이 160, 오른쪽에 bubbleInset 비움)
 */
export function ConversationSkeleton() {
  const { fontScale } = useWindowDimensions();
  return (
    <View style={styles.container} testID="conversation-skeleton">
      <View style={styles.head}>
        <SkeletonBlock
          width={skeleton.lineWidth}
          height={font.footnote.lineHeight * fontScale}
        />
      </View>
      <View style={styles.body}>
        <SkeletonBlock
          width="100%"
          height={skeleton.lineWidth}
          borderRadius={radius.group}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingTop: space.md, paddingHorizontal: space.md },
  head: { alignItems: "center" },
  body: { marginTop: space.md, paddingRight: size.bubbleInset },
});
