import { Stack } from "expo-router";
import { CONSENT_SHEET_OPTIONS } from "../../../ai/consent-sheet-options";
import { TALK_SHEET_OPTIONS } from "../../../assistant/talk-sheet-options";

/**
 * 식단 탭의 화면 쌓임. 탭마다 따로 가진다 (docs/design-v2.md 1.1).
 * 교체 시트는 식단 위에 뜨는 iOS 시트다 (1.12, 2.8): 중간·크게 두 단계, 처음에는 중간, 손잡이가 보인다.
 * 알림(1.11)은 식단 화면, 교체 시트, 말로 시키기 시트(모든 탭)가 함께 쓰므로 앱의 뿌리(_layout.tsx)에 둔다.
 */
export default function PlanLayout() {
  return (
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
      {/* 남은 끼니 고르기 시트 (design-v3 38.4): 교체 시트와 같은 모양 */}
      <Stack.Screen
        name="leftover"
        options={{
          presentation: "formSheet",
          sheetAllowedDetents: [0.5, 1],
          sheetInitialDetentIndex: 0,
          sheetGrabberVisible: true,
          headerShown: false,
        }}
      />
      {/* 레시피 보기와 그 수정 폼 (design-v3 42장): 식단 탭 안으로 밀어 들어온다 */}
      <Stack.Screen
        name="recipe/[id]"
        options={{ title: "레시피", headerLargeTitleEnabled: false }}
      />
      <Stack.Screen
        name="recipe-edit/[id]"
        options={{
          title: "레시피 수정",
          headerLargeTitleEnabled: false,
          headerBackTitle: "레시피",
        }}
      />
      {/* 말로 시키기 확인 시트 (docs/design-v2.md 16.2) */}
      <Stack.Screen name="talk" options={TALK_SHEET_OPTIONS} />
      {/* AI 사용 동의 시트 (design-v3 33장) */}
      <Stack.Screen name="ai-consent" options={CONSENT_SHEET_OPTIONS} />
    </Stack>
  );
}
