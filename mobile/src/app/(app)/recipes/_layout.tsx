import { Stack } from "expo-router";
import { CONSENT_SHEET_OPTIONS } from "../../../ai/consent-sheet-options";
import { TALK_SHEET_OPTIONS } from "../../../assistant/talk-sheet-options";

/**
 * 레시피 탭의 화면 쌓임. 탭마다 따로 가진다 (docs/design-v2.md 1.1).
 * 목록은 큰 제목, 추가·수정 폼은 밀어 들어오는 화면(작은 제목, 뒤로 버튼 `‹ 레시피`, 4.3).
 */
export default function RecipesLayout() {
  return (
    <Stack screenOptions={{ headerBackTitle: "레시피" }}>
      <Stack.Screen
        name="index"
        options={{ title: "레시피", headerLargeTitleEnabled: true }}
      />
      <Stack.Screen
        name="new"
        options={{ title: "레시피 추가", headerLargeTitleEnabled: false }}
      />
      <Stack.Screen
        name="[id]"
        options={{ title: "레시피 수정", headerLargeTitleEnabled: false }}
      />
      <Stack.Screen
        name="trash"
        options={{ title: "휴지통", headerLargeTitleEnabled: false }}
      />
      {/* 말로 시키기 확인 시트 (docs/design-v2.md 16.2) */}
      <Stack.Screen name="talk" options={TALK_SHEET_OPTIONS} />
      {/* AI 사용 동의 시트 (design-v3 33장) */}
      <Stack.Screen name="ai-consent" options={CONSENT_SHEET_OPTIONS} />
    </Stack>
  );
}
