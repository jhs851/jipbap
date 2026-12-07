import { Stack } from "expo-router";
import { CONSENT_SHEET_OPTIONS } from "../../ai/consent-sheet-options";
import { useAuth } from "../../auth/auth-context";
import { authPhaseOf } from "../../auth/auth-phase";
import {
  ADD_PROFILE,
  RECOMMENDATION_TITLE,
} from "../../body-profile/body-profile-messages";

/**
 * 로그인 묶음 (docs/design-v3/01-account-entry.md 31.2). 탭 바를 그리지 않는다.
 * 앱이 아는 로그인 상태마다 보이는 화면이 다르다. 상태가 바뀌면(로그인 성공 → 대기, 로그아웃 → 로그인) 쌓인 화면을 버리고
 * 그 상태의 첫 화면을 움직임 없이 새로 그린다. 로그인 첫 화면에서 이메일로 로그인·신청은 밀어 들어간다 (v2 1.2).
 */
/**
 * 로그인 첫 화면이 로그인 전 묶음의 첫 화면이다. 다른 상태는 그 상태의 화면 하나만 열려 있어 그 화면이 보인다.
 */
export const unstable_settings = { initialRouteName: "login" };

export default function AuthLayout() {
  const phase = authPhaseOf(useAuth().session);
  return (
    <Stack
      screenOptions={{ animation: phase === "signed-out" ? "default" : "none" }}
    >
      <Stack.Protected guard={phase === "booting"}>
        <Stack.Screen name="starting" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={phase === "signed-out"}>
        {/* 로그인 첫 화면은 상태가 바뀔 때만 열린다(시작 → 로그인 전, 로그아웃). 그때는 움직임 없이 바뀐다 (31.2).
            묶음 기본값 "default"를 받으면 앱을 켤 때 시작 화면 위로 밀려 들어와, 끝나기 전 캡처에 왼쪽 끝 1px 조각이 남았다 (31.12 캡처 결과 13번) */}
        <Stack.Screen
          name="login"
          options={{ headerShown: false, animation: "none" }}
        />
        <Stack.Screen
          name="email-sign-in"
          options={{ title: "이메일로 로그인", headerBackTitle: "뒤로" }}
        />
        <Stack.Screen
          name="apply"
          options={{ title: "신청서", headerBackTitle: "뒤로" }}
        />
      </Stack.Protected>
      <Stack.Protected guard={phase === "me-failed"}>
        <Stack.Screen name="me-failed" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={phase === "incomplete"}>
        <Stack.Screen
          name="application"
          options={{ title: "신청서", headerBackVisible: false }}
        />
      </Stack.Protected>
      <Stack.Protected guard={phase === "pending"}>
        <Stack.Screen name="pending" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={phase === "onboarding"}>
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        {/* ① 몸 정보 저장 동의 시트 (design-v3 47.2, 33장 시트와 같은 모양) */}
        <Stack.Screen
          name="body-storage-consent"
          options={CONSENT_SHEET_OPTIONS}
        />
      </Stack.Protected>
      <Stack.Protected guard={phase === "new-password"}>
        <Stack.Screen
          name="new-password"
          options={{ title: "새 비밀번호", headerBackVisible: false }}
        />
      </Stack.Protected>
      <Stack.Protected guard={phase === "onboarding"}>
        {/* 몸 정보 입력·추천 기준이 온보딩 위로 밀어 들어온다 (design-v3 48.1, 뒤로 단추 "‹ 뒤로") */}
        <Stack.Screen
          name="onboarding-body-input"
          options={{ title: ADD_PROFILE, headerBackTitle: "뒤로" }}
        />
        <Stack.Screen
          name="onboarding-body-recommendation"
          options={{ title: RECOMMENDATION_TITLE }}
        />
      </Stack.Protected>
    </Stack>
  );
}
