import type { ReactNode, Ref } from "react";
import {
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomAccessoryInset } from "../navigation/bottom-accessory-inset";
import { useColors } from "../theme/use-colors";

type NarrowPlanLayoutProps = {
  scrollRef: Ref<ScrollViewInstance>;
  weekSection: ReactNode;
  daySection: ReactNode;
  refreshing: boolean;
  onRefresh: () => void;
  /** 스크롤 끝을 계산하려고 내용 높이와 보이는 높이를 알린다 (plan-scroll.ts) */
  onContentHeight: (height: number) => void;
  onViewportHeight: (height: number) => void;
  /** 지금 스크롤 위치 (칸 안 알림을 보이게 스크롤할 때 쓴다, design-v3 38.5) */
  onScrollY: (y: number) => void;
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
  onContentHeight,
  onViewportHeight,
  onScrollY,
}: NarrowPlanLayoutProps) {
  const colors = useColors();
  const accessoryInset = useBottomAccessoryInset();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      ref={scrollRef}
      testID="plan-screen"
      contentInsetAdjustmentBehavior="automatic"
      // 탭 바 위 대화 막대가 가리는 만큼 아래 여백을 더한다 (1.6, 16.1)
      contentInset={{ bottom: accessoryInset }}
      scrollIndicatorInsets={{ bottom: accessoryInset }}
      // 탭 바 높이만큼의 아래 여백까지 코드로 스크롤할 수 있게 (끝은 plan-scroll.ts가 계산해 막는다)
      scrollToOverflowEnabled
      onContentSizeChange={(_width, height) => onContentHeight(height)}
      onLayout={(event) => onViewportHeight(event.nativeEvent.layout.height)}
      scrollEventThrottle={16}
      onScroll={(event) => onScrollY(event.nativeEvent.contentOffset.y)}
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
