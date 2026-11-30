/**
 * 예약 적용을 한 번에 하나씩 (심바 실기기: 점심 시각을 연달아 바꿨더니 새 시각 알림이 사라졌을 수 있는 경쟁).
 */

import {
  applyScheduledNotifications,
  forgetAppliedNotifications,
} from "./apply-scheduled-notifications";
import type { ScheduledNotification } from "./build-scheduled-notifications";

jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { notifications: true },
}));

const { __state: notifications } = jest.requireMock<{
  __state: { scheduled: { identifier: string; trigger: { date: Date } }[] };
}>("expo-notifications");

function lunchAt(time: string, count = 10): ScheduledNotification[] {
  return Array.from({ length: count }, (_, index) => ({
    identifier: `rating-2026-12-${String(index + 1).padStart(2, "0")}-lunch-1`,
    date: new Date(
      `2026-12-${String(index + 1).padStart(2, "0")}T${time}:00+09:00`,
    ),
    title: "오늘 점심 어땠어요?",
    body: "소고기 안심 + 밥",
    threadIdentifier: "rating",
    categoryIdentifier: "rating",
    data: {
      planDay: { kind: "day", weekStart: "2026-11-30", day: "2026-12-01" },
    },
  }));
}

beforeEach(() => {
  forgetAppliedNotifications();
  notifications.scheduled = [];
});

describe("알림 예약 적용", () => {
  it("적용하는 중에 새 목록이 연달아 들어와도 마지막 목록만 남는다 (옛 시각이 섞이지 않는다)", async () => {
    const first = applyScheduledNotifications(lunchAt("14:00"));
    applyScheduledNotifications(lunchAt("14:30"));
    const last = applyScheduledNotifications(lunchAt("15:00"));
    await Promise.all([first, last]);

    expect(notifications.scheduled).toHaveLength(10);
    expect(
      notifications.scheduled.every(
        (item) =>
          new Date(item.trigger.date).toISOString().slice(11, 16) === "06:00",
      ),
    ).toBe(true);
  });

  it("같은 목록이면 다시 넣지 않는다", async () => {
    await applyScheduledNotifications(lunchAt("15:00", 2));
    const cancel = jest.requireMock<{
      cancelAllScheduledNotificationsAsync: jest.Mock;
    }>("expo-notifications").cancelAllScheduledNotificationsAsync;
    cancel.mockClear();
    await applyScheduledNotifications(lunchAt("15:00", 2));
    expect(cancel).not.toHaveBeenCalled();
  });
});
