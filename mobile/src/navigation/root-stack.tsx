import { Stack } from "expo-router";
import { useAuth } from "../auth/auth-context";
import { authPhaseOf } from "../auth/auth-phase";

/**
 * 뿌리 화면 쌓임 (design-v3 31.2): 승인된 사람에게만 탭 화면 묶음 (app), 그 밖에는 로그인 묶음 (auth).
 * 지켜진 묶음은 가드가 풀릴 때 쌓인 화면째 내려가고 다른 묶음의 첫 화면이 움직임 없이 그려진다.
 */
export function RootStack() {
  const approved = authPhaseOf(useAuth().session) === "approved";
  return (
    <Stack screenOptions={{ headerShown: false, animation: "none" }}>
      <Stack.Protected guard={approved}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!approved}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}
