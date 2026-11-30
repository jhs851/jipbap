import { NativeTabs } from "expo-router/native-tabs";
import { AssistantBar } from "./assistant-bar";

/**
 * 탭 바 부속 막대 안의 대화 막대 (docs/design-v2.md 1.1, 16.1). 시스템이 보통 모양(regular)과
 * 탭 바 옆 한 줄 모양(inline, 아래로 스크롤해 탭 바가 작아졌을 때)을 함께 그린다. 상태는 막대 밖(AI 잠금)에 있다.
 */
export function AssistantAccessory() {
  const placement = NativeTabs.BottomAccessory.usePlacement();
  return (
    <AssistantBar
      compact={placement === "inline"}
      reportsTop={placement !== "inline"}
    />
  );
}
