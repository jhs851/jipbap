import { NativeTabs } from "expo-router/native-tabs";
import { AssistantAccessory } from "../assistant/assistant-accessory";
import { useColors } from "../theme/use-colors";

/**
 * 시스템 탭 바 하나에 탭 4개 (docs/design-v2.md 1.1). 앱은 고른 탭의 색(tintColor = accent)만 넘긴다.
 * 탭 바 위 부속 막대에 대화 막대(16.1, 잠기면 14.2)를 4개 탭 같은 자리로 둔다.
 * 아래로 스크롤하면 탭 바가 작아지고 막대가 그 옆 한 줄로 들어간다 (16.1 `minimizeBehavior` onScrollDown).
 */
export function AppTabs() {
  const colors = useColors();
  return (
    <NativeTabs tintColor={colors.accent} minimizeBehavior="onScrollDown">
      <NativeTabs.BottomAccessory>
        <AssistantAccessory />
      </NativeTabs.BottomAccessory>
      <NativeTabs.Trigger name="(plan)">
        <NativeTabs.Trigger.Label>식단</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="calendar" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="shopping">
        <NativeTabs.Trigger.Label>장보기</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "cart", selected: "cart.fill" }}
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="recipes">
        <NativeTabs.Trigger.Label>레시피</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "book", selected: "book.fill" }}
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Label>설정</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "gearshape", selected: "gearshape.fill" }}
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
