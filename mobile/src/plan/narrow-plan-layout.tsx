import type { ReactNode, Ref } from "react";
import {
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "../theme/use-colors";

type NarrowPlanLayoutProps = {
  scrollRef: Ref<ScrollViewInstance>;
  weekSection: ReactNode;
  daySection: ReactNode;
  refreshing: boolean;
  onRefresh: () => void;
};

/**
 * 좁은 배치 (docs/design-v2.md 2.1~2.11): 화면 전체가 하나의 세로 스크롤.
 * 좌우 여백 16은 안전 영역 안쪽에서 잰다 (1.16). 맨 위에서 당기면 그 주를 다시 읽는다.
 */
export function NarrowPlanLayout({
  scrollRef,
  weekSection,
  daySection,
  refreshing,
  onRefresh,
}: NarrowPlanLayoutProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      ref={scrollRef}
      testID="plan-screen"
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.canvas }}
      contentContainerStyle={{
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      {weekSection}
      {daySection}
    </ScrollView>
  );
}
