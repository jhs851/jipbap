/**
 * expo-notifications를 쓸 수 있으면 돌려준다. 네이티브 부분이 없는 빌드(알림을 넣기 전 시뮬레이터·개발용 앱)에서는 null.
 * 그 빌드에서 expo-notifications를 불러오기만 해도 앱이 멈추므로(네이티브 모듈을 바로 찾는다) 여기서만 불러온다.
 */
import { nativeAvailability } from "../ui/native-availability";

export type NotificationsModule = typeof import("expo-notifications");

export function notificationsModule(): NotificationsModule | null {
  if (!nativeAvailability.notifications) return null;
  return require("expo-notifications") as NotificationsModule;
}
