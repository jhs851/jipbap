import { Stack } from "expo-router";

/** 장보기 탭의 화면 쌓임. 탭마다 따로 가진다 (docs/design-v2.md 1.1). */
export default function ShoppingLayout() {
  return (
    <Stack>
      {/* 큰 제목 (스크롤하면 작은 제목으로 접힌다. docs/design-v2.md 1.1) */}
      <Stack.Screen
        name="index"
        options={{ title: "장보기", headerLargeTitleEnabled: true }}
      />
    </Stack>
  );
}
