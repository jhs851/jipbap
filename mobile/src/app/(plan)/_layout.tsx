import { Stack } from "expo-router";
import { PlanNoticesProvider } from "../../plan/plan-notices-provider";

/**
 * 식단 탭의 화면 쌓임. 탭마다 따로 가진다 (docs/design-v2.md 1.1).
 * 교체 시트는 식단 위에 뜨는 iOS 시트다 (1.12, 2.8): 중간·크게 두 단계, 처음에는 중간, 손잡이가 보인다.
 * 알림(1.11)은 식단 화면과 교체 시트가 함께 쓰므로 Stack 바깥에 둔다.
 */
export default function PlanLayout() {
  return (
    <PlanNoticesProvider>
      <Stack>
        {/* 작은 제목 (큰 제목을 쓰지 않는다. docs/design-v2.md 1.1, 2.2의 높이 이유) */}
        <Stack.Screen
          name="index"
          options={{ title: "식단", headerLargeTitleEnabled: false }}
        />
        <Stack.Screen
          name="swap"
          options={{
            presentation: "formSheet",
            sheetAllowedDetents: [0.5, 1],
            sheetInitialDetentIndex: 0,
            sheetGrabberVisible: true,
            headerShown: false,
          }}
        />
      </Stack>
    </PlanNoticesProvider>
  );
}
