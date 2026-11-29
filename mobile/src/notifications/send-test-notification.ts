/**
 * 개발용 빌드의 시험 알림 (F2-17 3번, docs/design-v2.md 11.5: 설정 화면이 아니라 개발 메뉴에 둔다).
 * 5초 뒤 울리고, 누르면 식단 탭의 오늘이 열린다(평가 요청 알림과 같은 열기, 11.3). 권한을 아직 묻지 않았으면 먼저 묻는다.
 */

import {
  askNotificationPermission,
  refreshNotificationPermission,
} from "./notification-permission";
import type { NotificationTargetData } from "./notification-target";
import { notificationsModule } from "./notifications-module";

const TEST_DELAY_SECONDS = 5;

export async function sendTestNotification(): Promise<void> {
  const module = notificationsModule();
  if (module === null) return;
  let permission = await refreshNotificationPermission();
  if (permission === "undetermined") {
    permission = await askNotificationPermission();
  }
  if (permission !== "granted") return;
  const data: NotificationTargetData = { planDay: { kind: "today" } };
  await module.scheduleNotificationAsync({
    content: {
      title: "시험 알림",
      body: "누르면 식단 탭의 오늘이 열립니다.",
      data,
    },
    trigger: {
      type: module.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: TEST_DELAY_SECONDS,
    },
  });
}
