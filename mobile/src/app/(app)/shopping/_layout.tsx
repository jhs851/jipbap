import { Stack } from "expo-router";
import { CONSENT_SHEET_OPTIONS } from "../../../ai/consent-sheet-options";
import { TALK_SHEET_OPTIONS } from "../../../assistant/talk-sheet-options";

/** 장보기 탭의 화면 쌓임. 탭마다 따로 가진다 (docs/design-v2.md 1.1). */
export default function ShoppingLayout() {
  return (
    <Stack>
      {/* 큰 제목 (스크롤하면 작은 제목으로 접힌다. docs/design-v2.md 1.1) */}
      <Stack.Screen
        name="index"
        options={{ title: "장보기", headerLargeTitleEnabled: true }}
      />
      {/* 말로 시키기 확인 시트 (docs/design-v2.md 16.2) */}
      <Stack.Screen name="talk" options={TALK_SHEET_OPTIONS} />
      {/* AI 사용 동의 시트 (design-v3 33장) */}
      <Stack.Screen name="ai-consent" options={CONSENT_SHEET_OPTIONS} />
      {/* 쿠팡 위험 안내 동의 시트 (design-v3 54.3, 33.2와 같은 시트) */}
      <Stack.Screen name="auto-cart-consent" options={CONSENT_SHEET_OPTIONS} />
      {/* 앱 웹뷰 "모두 담기" 담는 화면 (design-v3 54.4): 시스템 전체 화면 모달, 쓸어 닫히지 않고 머리는 앱이 그린다 */}
      <Stack.Screen
        name="cart-run"
        options={{
          presentation: "fullScreenModal",
          headerShown: false,
          gestureEnabled: false,
        }}
      />
      {/* 앱 웹뷰 쿠팡 상품 저장 화면 (design-v3 55.3): 담는 화면과 같은 전체 화면 모달 */}
      <Stack.Screen
        name="coupang-save"
        options={{
          presentation: "fullScreenModal",
          headerShown: false,
          gestureEnabled: false,
        }}
      />
    </Stack>
  );
}
