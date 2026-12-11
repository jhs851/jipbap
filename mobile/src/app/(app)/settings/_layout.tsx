import { Stack } from "expo-router";
import { CONSENT_SHEET_OPTIONS } from "../../../ai/consent-sheet-options";
import { TALK_SHEET_OPTIONS } from "../../../assistant/talk-sheet-options";
import { BODY_PROFILE_TITLE } from "../../../body-profile/body-consent-messages";
import {
  ADD_PROFILE,
  RECOMMENDATION_TITLE,
} from "../../../body-profile/body-profile-messages";
import {
  CONVERSATION_TITLE,
  HISTORY_TITLE,
} from "../../../talk-history/history-messages";
import {
  ADD_TITLE,
  RECORDS_TITLE,
} from "../../../weight-records/weight-record-messages";

/** 설정 탭의 화면 쌓임. 탭마다 따로 가진다 (docs/design-v2.md 1.1). */
export default function SettingsLayout() {
  return (
    <Stack>
      {/* 큰 제목 (스크롤하면 작은 제목으로 접힌다. docs/design-v2.md 1.1) */}
      <Stack.Screen
        name="index"
        options={{ title: "설정", headerLargeTitleEnabled: true }}
      />
      {/* 내 계정 (design-v3 34.2): 작은 제목, 뒤로 버튼 "설정" */}
      <Stack.Screen
        name="account"
        options={{ title: "내 계정", headerLargeTitleEnabled: false }}
      />
      {/* 사용자 관리 (design-v3 32장, 심바 계정만): 작은 제목, 뒤로 버튼 "설정" */}
      <Stack.Screen
        name="admin"
        options={{ title: "사용자 관리", headerLargeTitleEnabled: false }}
      />
      {/* 대화 기록 (design-v3 46.2·46.3): 작은 제목, 뒤로 버튼 "설정" / "대화 기록" */}
      <Stack.Screen
        name="conversations/index"
        options={{ title: HISTORY_TITLE, headerLargeTitleEnabled: false }}
      />
      <Stack.Screen
        name="conversations/[id]"
        options={{ title: CONVERSATION_TITLE, headerLargeTitleEnabled: false }}
      />
      {/* 몸 정보 (design-v3 48.2): 작은 제목, 뒤로 버튼 "설정" */}
      <Stack.Screen
        name="body-profile"
        options={{
          title: BODY_PROFILE_TITLE,
          headerLargeTitleEnabled: false,
        }}
      />
      {/* 몸 정보 입력·추천 기준 (design-v3 48.3·48.4): 작은 제목. 입력 화면 제목은 화면이 정한다(넣기/고치기) */}
      <Stack.Screen
        name="body-input"
        options={{ title: ADD_PROFILE, headerLargeTitleEnabled: false }}
      />
      <Stack.Screen
        name="body-recommendation"
        options={{
          title: RECOMMENDATION_TITLE,
          headerLargeTitleEnabled: false,
        }}
      />
      {/* 몸무게 기록·넣기·고치기 (design-v3 49.2·49.3): 작은 제목. 넣기·고치기 제목은 화면이 정한다 */}
      <Stack.Screen
        name="weight-records"
        options={{ title: RECORDS_TITLE, headerLargeTitleEnabled: false }}
      />
      <Stack.Screen
        name="weight-entry"
        options={{ title: ADD_TITLE, headerLargeTitleEnabled: false }}
      />
      {/* 재료 관리 (design-v3 58장): 목록 → 재료 → 바뀌는 것 확인 / 레시피 수정 폼. 작은 제목 */}
      <Stack.Screen
        name="ingredients/index"
        options={{ title: "재료 관리", headerLargeTitleEnabled: false }}
      />
      <Stack.Screen
        name="ingredients/[id]"
        options={{
          title: "재료",
          headerLargeTitleEnabled: false,
          headerBackTitle: "재료 관리",
        }}
      />
      {/* 제목(재료 지우기 / 단위 바꾸기)은 화면이 정한다 */}
      <Stack.Screen
        name="ingredient-change"
        options={{
          title: "재료 지우기",
          headerLargeTitleEnabled: false,
          headerBackTitle: "재료",
        }}
      />
      <Stack.Screen
        name="ingredient-recipe/[id]"
        options={{
          title: "레시피 수정",
          headerLargeTitleEnabled: false,
          headerBackTitle: "재료",
        }}
      />
      {/* 임시 비밀번호 시트 (32.4): 크게 한 단계, 쓸어 닫기 막음 (닫으면 다시 볼 수 없다), 그래서 손잡이도 없다 */}
      <Stack.Screen
        name="temporary-password"
        options={{
          presentation: "formSheet",
          sheetAllowedDetents: [1],
          sheetGrabberVisible: false,
          headerShown: false,
          gestureEnabled: false,
        }}
      />
      {/* 말로 시키기 확인 시트 (docs/design-v2.md 16.2) */}
      <Stack.Screen name="talk" options={TALK_SHEET_OPTIONS} />
      {/* AI 사용 동의 시트 (design-v3 33장) */}
      <Stack.Screen name="ai-consent" options={CONSENT_SHEET_OPTIONS} />
      {/* 몸 정보 동의 시트 둘 (design-v3 47.1: 33장 시트와 같은 모양) */}
      <Stack.Screen
        name="body-storage-consent"
        options={CONSENT_SHEET_OPTIONS}
      />
      <Stack.Screen name="body-ai-consent" options={CONSENT_SHEET_OPTIONS} />
    </Stack>
  );
}
