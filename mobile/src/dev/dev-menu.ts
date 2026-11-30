/**
 * 개발 메뉴(아이폰을 흔들거나 세 손가락 길게 누르기)의 항목들. 개발용 빌드에서만 단다 (__DEV__).
 * expo-dev-menu는 부를 때마다 항목 전체를 바꾸므로 한곳에서 한 번에 단다.
 */
import { sendTestNotification } from "../notifications/send-test-notification";
import { showScheduledNotifications } from "../notifications/show-scheduled-notifications";
import { toggleWindowSizeBadge } from "./window-size-badge-toggle";

export function registerDevMenu(): void {
  if (!__DEV__) return;
  // 운영 빌드에서 불러오지 않게 여기서만 require한다 (expo-dev-menu의 네이티브 부분이 없다)
  const { registerDevMenuItems } =
    require("expo-dev-menu") as typeof import("expo-dev-menu");
  registerDevMenuItems([
    { name: "크기 표시 켜기/끄기", callback: toggleWindowSizeBadge },
    {
      name: "시험 알림 보내기 (5초 뒤)",
      callback: () => {
        sendTestNotification();
      },
    },
    {
      name: "예약된 알림 보기",
      callback: () => {
        showScheduledNotifications();
      },
    },
  ]).catch(() => {
    // 개발 메뉴가 없는 환경(테스트 등)에서는 항목 없이 지나간다
  });
}
