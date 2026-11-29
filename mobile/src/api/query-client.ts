/**
 * 서버 데이터 캐시 (docs/stack-v2.md Q-APP3 가: TanStack Query 5).
 *
 * - 앱이 다시 나타나면(AppState가 active) 보이는 화면의 데이터를 다시 읽는다 (docs/design-v2.md 1.11, Q-APP3).
 *   React Native에는 브라우저의 창 포커스 이벤트가 없어 TanStack 공식 RN 안내대로 focusManager에 AppState를 잇는다.
 * - 실패를 자동으로 여러 번 다시 시도하지 않는다. 오류 화면·알림 줄의 "다시 시도"가 그 일을 한다.
 */
import { focusManager, QueryClient } from "@tanstack/react-query";
import { AppState } from "react-native";

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

/** 앱이 다시 나타남을 TanStack Query의 "포커스"로 알린다. 앱이 뜰 때 한 번 부른다. */
export function connectAppStateToQueryFocus(): void {
  focusManager.setEventListener((handleFocus) => {
    const subscription = AppState.addEventListener("change", (state) => {
      handleFocus(state === "active");
    });
    return () => subscription.remove();
  });
}
