import { askNotificationPermission } from "./notification-permission";

/**
 * iOS 권한 창을 띄운다 (설정의 **알림 켜기**, 확정 뒤 경고창의 **알림 받기**, 11.4·11.5).
 * 허용되면 권한 값이 바뀌어 notification-schedule-sync.tsx가 바로 예약한다.
 */
export async function enableNotifications(): Promise<void> {
  await askNotificationPermission();
}
