/**
 * 개발 메뉴 "예약된 알림 보기": iOS에 맡겨 둔 로컬 알림을 시각 순으로 경고창에 보인다 (실기기에서 예약을 확인하려고).
 * 시각은 한국 시각으로 적는다.
 */
import { Alert } from "react-native";
import { notificationsModule } from "./notifications-module";

function kstLabel(date: Date): string {
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000).toISOString();
  return `${kst.slice(5, 10)} ${kst.slice(11, 16)}`;
}

function triggerDate(trigger: unknown): Date | null {
  if (typeof trigger !== "object" || trigger === null) return null;
  const value =
    (trigger as Record<string, unknown>).date ??
    (trigger as Record<string, unknown>).value;
  if (typeof value === "number" || typeof value === "string") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return value instanceof Date ? value : null;
}

export async function showScheduledNotifications(): Promise<void> {
  const module = notificationsModule();
  if (module === null) {
    Alert.alert("예약된 알림", "이 빌드에는 알림이 없습니다.");
    return;
  }
  const requests = await module.getAllScheduledNotificationsAsync();
  const lines = requests
    .map((request) => ({ date: triggerDate(request.trigger), request }))
    .sort((a, b) => (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0))
    .map(
      ({ date, request }) =>
        `${date === null ? "?" : kstLabel(date)} ${request.content.title ?? ""} ${request.content.body ?? ""}`,
    );
  Alert.alert(
    `예약된 알림 ${requests.length}개 (한국 시각)`,
    lines.length === 0 ? "없음" : lines.join("\n"),
  );
}
