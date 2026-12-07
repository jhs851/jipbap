import { StyleSheet, useWindowDimensions, View } from "react-native";
import { font, radius, size, skeleton, space } from "../theme/tokens";
import { SkeletonBlock } from "../ui/skeleton-block";

/** 몸무게 기록 화면의 로딩 뼈대 (design-v3 49.2 상태 표): 머리말 자리 하나 + 묶음 뼈대 6칸(264) */
export function WeightRecordsSkeleton() {
  const { fontScale } = useWindowDimensions();
  return (
    <View style={styles.section} testID="weight-records-skeleton">
      <View style={styles.header}>
        <SkeletonBlock
          width={skeleton.lineWidth}
          height={font.footnote.lineHeight * fontScale}
        />
      </View>
      <View style={styles.group}>
        <SkeletonBlock
          width="100%"
          height={size.row * 6}
          borderRadius={radius.group}
        />
      </View>
    </View>
  );
}

// 머리말·묶음 자리는 FormGroup과 같다 (위 24, 머리말 좌우 32, 머리말 아래 8, 묶음 좌우 16)
const styles = StyleSheet.create({
  section: { marginTop: space.lg },
  header: { paddingHorizontal: space.md * 2, marginBottom: space.xs },
  group: { marginHorizontal: space.md },
});
