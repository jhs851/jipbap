import { Stack } from "expo-router";

/** 식단 탭의 화면 쌓임. 탭마다 따로 가진다 (docs/design-v2.md 1.1). */
export default function PlanLayout() {
  return (
    <Stack>
      {/* 작은 제목 (큰 제목을 쓰지 않는다. docs/design-v2.md 1.1, 2.2의 높이 이유) */}
      <Stack.Screen
        name="index"
        options={{ title: "식단", headerLargeTitleEnabled: false }}
      />
    </Stack>
  );
}
