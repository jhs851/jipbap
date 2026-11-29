import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import type { NotificationResponse } from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { AppState } from "react-native";
import { requestPlanDay } from "../navigation/plan-day-request";
import { PLAN_WRITE_KEY } from "../plan/plan-refresh";
import { refreshNotificationPermission } from "./notification-permission";
import { planDayOfNotification } from "./notification-target";
import { notificationsModule } from "./notifications-module";
import { rescheduleNotifications } from "./reschedule-notifications";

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
 * - 앱이 뜰 때와 다시 나타날 때 권한을 다시 읽고, 허용이면 알림을 다시 예약한다 (11.5, F2-17 4번).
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

    const defaultAction = module.DEFAULT_ACTION_IDENTIFIER;
    let handledId: string | null = null;
    function open(response: NotificationResponse, navigate: boolean) {
      if (response.actionIdentifier !== defaultAction) return;
      const id = response.notification.request.identifier;
      if (id === handledId) return;
      handledId = id;
      const target = planDayOfNotification(
        response.notification.request.content.data,
      );
      if (target === null) return;
      afterPlanWrites(queryClient, () => {
        requestPlanDay(target);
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

    async function sync() {
      if ((await refreshNotificationPermission()) === "granted") {
        await rescheduleNotifications();
      }
    }
    sync();
    let previous = AppState.currentState;
    const appState = AppState.addEventListener("change", (state) => {
      const reappeared = state === "active" && previous !== "active";
      previous = state;
      if (reappeared) sync();
    });

    return () => {
      taps.remove();
      appState.remove();
    };
  }, [router, queryClient]);

  return null;
}
