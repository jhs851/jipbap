import { askNotificationPermission } from "./notification-permission";
import { rescheduleNotifications } from "./reschedule-notifications";

/**
 * iOS 권한 창을 띄우고, 허용되면 바로 알림을 예약한다 (설정의 **알림 켜기**, 확정 뒤 경고창의 **알림 받기**, 11.4·11.5).
 */
export async function enableNotifications(): Promise<void> {
  if ((await askNotificationPermission()) === "granted") {
    await rescheduleNotifications();
  }
}
