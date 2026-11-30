import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import type { NotificationResponse } from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { AppState } from "react-native";
import { requestPlanDay } from "../navigation/plan-day-request";
import { PLAN_WRITE_KEY } from "../plan/plan-refresh";
import {
  ratingOfAction,
  registerNotificationCategories,
} from "./notification-categories";
import { refreshNotificationPermission } from "./notification-permission";
import {
  planDayOfNotification,
  ratedMealOfNotification,
} from "./notification-target";
import { notificationsModule } from "./notifications-module";
import { requestRating } from "./rating-request";

/** 식단 쓰기(교체 등)가 진행 중이면 끝난 뒤에 run (11.3: 교체 시트는 저장이 끝난 뒤 닫는다) */
function afterPlanWrites(queryClient: QueryClient, run: () => void) {
  const busy = () =>
    queryClient.isMutating({ mutationKey: PLAN_WRITE_KEY }) > 0;
  if (!busy()) {
    run();
    return;
  }
  const unsubscribe = queryClient.getMutationCache().subscribe(() => {
    if (busy()) return;
    unsubscribe();
    run();
  });
}

/**
 * 알림의 앱 쪽 바탕 (docs/design-v2.md 11장, F2-17). 화면에는 아무것도 그리지 않는다.
 * - 앱이 앞에 있을 때 온 알림도 배너로 보인다(배지 없음, 11.1).
 * - 알림을 누르면 그 알림이 가리키는 식단 탭의 주·요일을 연다 (11.3). 앱이 꺼져 있다가 알림으로 열린 때도 같다.
 * - 평가 요청 알림의 버튼을 누르면 앱이 열리며 그 칸을 저장해 달라고 부탁한다 (11.2 나 방식, use-notification-rating).
 * - 앱이 뜰 때와 다시 나타날 때 권한을 다시 읽는다 (11.5, F2-17 4번). 예약은 notification-schedule-sync.tsx가 한다.
 * 알림 네이티브 부분이 없는 빌드에서는 아무것도 하지 않는다.
 */
export function NotificationBoot() {
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    const module = notificationsModule();
    if (module === null) return;

    module.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });

    registerNotificationCategories(module);

    const defaultAction = module.DEFAULT_ACTION_IDENTIFIER;
    let handledId: string | null = null;
    function open(response: NotificationResponse, navigate: boolean) {
      // 알림 본문을 누름, 또는 평가 요청의 버튼(또 먹을래·별로, 11.2 나 방식: 앱이 열리며 저장)
      const rating = ratingOfAction(response.actionIdentifier);
      if (response.actionIdentifier !== defaultAction && rating === null) {
        return;
      }
      const id = `${response.notification.request.identifier}/${response.actionIdentifier}`;
      if (id === handledId) return;
      handledId = id;
      const data = response.notification.request.content.data;
      const target = planDayOfNotification(data);
      if (target === null) return;
      const ratedMeal = rating === null ? null : ratedMealOfNotification(data);
      afterPlanWrites(queryClient, () => {
        requestPlanDay(target);
        if (ratedMeal !== null && rating !== null) {
          requestRating({ ...ratedMeal, rating, at: Date.now() });
        }
        // 앱이 알림으로 처음 열렸으면 이미 첫 화면(식단 탭)이다
        if (navigate) router.navigate("/");
      });
    }

    const launched = module.getLastNotificationResponse();
    if (launched !== null) {
      open(launched, false);
      module.clearLastNotificationResponse();
    }
    const taps = module.addNotificationResponseReceivedListener((response) =>
      open(response, true),
    );

    // 권한은 앱 밖(아이폰 설정)에서 바뀐다. 다시 읽어 바뀌었으면 예약(notification-schedule-sync)과 설정 묶음이 따라간다
    refreshNotificationPermission();
    let previous = AppState.currentState;
    const appState = AppState.addEventListener("change", (state) => {
      const reappeared = state === "active" && previous !== "active";
      previous = state;
      if (reappeared) refreshNotificationPermission();
    });

    return () => {
      taps.remove();
      appState.remove();
    };
  }, [router, queryClient]);

  return null;
}
