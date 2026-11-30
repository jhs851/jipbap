import { useEffect } from "react";
import { useThisAndNextWeek } from "../plan/use-this-and-next-week";
import { useSettings } from "../settings/settings-requests";
import { applyScheduledNotifications } from "./apply-scheduled-notifications";
import { buildScheduledNotifications } from "./build-scheduled-notifications";
import { useNotificationPermission } from "./notification-permission";

/**
 * 앞으로 울릴 알림을 지금 아는 식단으로 다시 예약한다 (docs/design-v2.md 11.1, F2-22). 화면에는 아무것도 그리지 않는다.
 *
 * - 무엇을: 일요일 알림(F2-22)과 끼니 뒤 평가 요청(F2-19, 설정의 시각·켜짐). 평가하거나 교체하면 다시 만들어 그 끼니가 빠지거나 이름이 바뀐다.
 * - 언제: 권한이 허용으로 바뀔 때, 설정의 평가 요청 값이 바뀔 때(설정·확정 뒤 경고창에서 켬, 아이폰 설정에서 켜고 돌아옴, F2-17 4번),
 *   이번 주·다음 주 식단 값이 바뀔 때(확정·새로 짜기 뒤 다시 읽기, 앱이 다시 나타나 다시 읽기, 날짜가 바뀜).
 *   그래서 다음 주를 확정하면 그 일요일 알림이 빠진다 (Q42 A, 확정할 때 취소).
 * - 권한이 허용이 아니면 예약하지 않는다(예약해도 오지 않는다). 다음 주를 아직 못 읽었으면 그 주는 "식단 없음"으로 본다.
 */
export function NotificationScheduleSync() {
  const permission = useNotificationPermission();
  const { thisWeek, nextWeek } = useThisAndNextWeek();
  // 평가 요청 켜짐·시각 (B2-35, 설정 화면 F2-40과 대화 입력이 바꾼다). 앱이 다시 나타나면 다시 읽는다 (F2-19 8번)
  const ratingReminders = useSettings().data?.ratingReminders;

  useEffect(() => {
    if (permission !== "granted" || thisWeek === undefined) return;
    applyScheduledNotifications(
      buildScheduledNotifications({
        now: new Date(),
        today: thisWeek.today,
        weeks: nextWeek === undefined ? [thisWeek] : [thisWeek, nextWeek],
        ratingReminders,
      }),
    );
  }, [permission, thisWeek, nextWeek, ratingReminders]);

  return null;
}
