/**
 * 알림 권한 상태 (docs/design-v2.md 11.4, 11.5). 설정의 "알림" 묶음과 다시 예약하는 곳이 같은 값을 본다.
 * - undetermined: 아직 묻지 않음. 앱 안에서 iOS 권한 창을 띄울 수 있다 (iOS는 한 번만 묻는다).
 * - granted: 허용됨. iOS의 "임시 허용"(provisional)도 알림이 오므로 허용으로 본다.
 * - denied: 거절됨. 아이폰 설정에서만 켤 수 있다.
 * 알림 네이티브 부분이 없는 빌드에서는 null이다 (읽기 전에도 null).
 */
import type { NotificationPermissionsStatus } from "expo-notifications";
import { useSyncExternalStore } from "react";
import {
  type NotificationsModule,
  notificationsModule,
} from "./notifications-module";

export type NotificationPermission = "undetermined" | "granted" | "denied";

let current: NotificationPermission | null = null;
const listeners = new Set<() => void>();

function set(next: NotificationPermission | null) {
  if (next === current) return;
  current = next;
  for (const listener of listeners) listener();
}

function permissionOf(
  response: NotificationPermissionsStatus,
  module: NotificationsModule,
): NotificationPermission {
  const iosStatus = response.ios?.status;
  if (
    iosStatus === module.IosAuthorizationStatus.PROVISIONAL ||
    iosStatus === module.IosAuthorizationStatus.EPHEMERAL
  ) {
    return "granted";
  }
  if (response.status === "granted") return "granted";
  return response.status === "denied" ? "denied" : "undetermined";
}

/** 지금 값 (마지막으로 읽은 값) */
export function notificationPermission(): NotificationPermission | null {
  return current;
}

/** 권한을 다시 읽는다. 아이폰 설정에서 바꾸고 돌아오면 바뀌어 있다 (11.5). 읽지 못하면 그대로 둔다 */
export async function refreshNotificationPermission(): Promise<NotificationPermission | null> {
  const module = notificationsModule();
  if (module === null) return null;
  try {
    set(permissionOf(await module.getPermissionsAsync(), module));
  } catch {
    // 읽지 못하면 마지막 값을 쓴다
  }
  return current;
}

/**
 * iOS 권한 창을 띄운다 (아직 묻지 않음일 때만 창이 뜬다). 배지(숫자)는 쓰지 않는다 (11.1).
 * 창의 답을 돌려준다.
 */
export async function askNotificationPermission(): Promise<NotificationPermission | null> {
  const module = notificationsModule();
  if (module === null) return null;
  try {
    const response = await module.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    });
    set(permissionOf(response, module));
  } catch {
    await refreshNotificationPermission();
  }
  return current;
}

export function useNotificationPermission(): NotificationPermission | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => current,
  );
}
