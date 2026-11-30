/**
 * 앞으로 울릴 로컬 알림 목록을 만든다 (docs/design-v2.md 11.1 "무엇을 언제 예약하나", stack-v2 F.4).
 * 예약은 이 목록 전체로 바꾼다(apply-scheduled-notifications.ts): 지금 아는 식단으로 늘 처음부터 다시 만든다.
 *
 * 일요일 알림 (F2-22, N1·N2):
 * - **다가오는 일요일 하나**, 한국 시각 16:00 (Q28. 일요일 초안 예약 작업 15시의 다음 정시). 일요일 16:00이 지났으면 다음 일요일.
 * - 그 일요일 다음 주(월요일)의 식단을 앱이 어떻게 알고 있느냐로 고른다:
 *   확정 → 보내지 않는다 (Q42 A. 확정하면 다시 만들 때 빠지므로 "확정할 때 취소"가 된다),
 *   초안 → N2 "확정 전", 식단 없음 또는 앱이 아직 그 주를 읽지 않음 → N1 "초안 준비됨".
 * - 월요일 추가 알림은 없다 (Q31 B).
 * - 시각은 한국 시각의 순간으로 정한다. 폰의 시간대를 바꿔도 한국 16시에 울린다 (F2-22 8번).
 * - 알림 문구는 예약할 때 정해진다. 그래서 "싫어하는 재료를 빼지 못함"(B2-15 9·10번)은 알림에 넣을 수 없다 (F2-22 7번).
 *
 * 끼니 뒤 평가 요청 (F2-19, N4·N5):
 * - 앱이 아는 오늘 이후의 날(이번 주, 읽어 둔 다음 주)마다 점심·저녁. 설정의 평가 요청 시각(B2-35, Q39 B)에, 켜 둔 끼니만.
 * - 그 끼니가 레시피 칸이고 아직 평가하지 않았을 때만 (외식·스킵·치팅이면 없다). 평가하면 다시 만들 때 빠진다(=취소).
 * - 메뉴 이름은 예약할 때의 이름이다. 교체하면 다시 만들므로 바뀐 이름으로 온다.
 * - 시각이 이미 지난 끼니는 예약하지 않는다 (오늘 15시에 점심을 14:30으로 바꾸면 오늘 점심은 없다).
 * - 버튼 "또 먹을래"·"별로"(카테고리 rating, notification-categories.ts). 알림에는 그 칸과 예약할 때의 레시피를 싣는다.
 */
import { addDays, weekStartOf } from "../../../domain/date.ts";
import type { RatingReminders } from "../../../domain/rating-reminder.ts";
import type { WeekPlanView } from "../../../domain/week-plan-view.ts";
import { formatWeekRange, SLOT_LABELS } from "../plan/plan-format";
import { kstInstant } from "../time/kst-instant";
import { RATING_CATEGORY } from "./notification-categories";
import type { NotificationTargetData } from "./notification-target";

/** 일요일 알림 시각 (Q28, decisions.md 167행) */
const SUNDAY_NOTICE_TIME = "16:00";

export type ScheduledNotification = {
  /** 같은 알림을 다시 예약할 때 바뀌었는지 비교하는 열쇠 */
  identifier: string;
  date: Date;
  title: string;
  body: string;
  /** 알림 센터의 묶음 (11.1: 일요일 week, 평가 요청 rating) */
  threadIdentifier: "week" | "rating";
  /** 버튼 묶음 (평가 요청에만, 11.2) */
  categoryIdentifier?: typeof RATING_CATEGORY;
  data: NotificationTargetData;
};

export type BuildScheduledNotificationsInput = {
  now: Date;
  /** 서버의 오늘 (한국 날짜) */
  today: string;
  /** 앱이 읽어 둔 주 식단 (이번 주, 다음 주) */
  weeks: readonly WeekPlanView[];
  /** 설정의 평가 요청 켜짐·시각. 아직 읽지 못했으면 undefined (평가 요청은 예약하지 않는다) */
  ratingReminders: RatingReminders | undefined;
};

/** 다가오는 일요일 16:00과 그 다음 주의 월요일 */
function upcomingSunday(now: Date, today: string) {
  const sunday = addDays(weekStartOf(today), 6);
  const at = kstInstant(sunday, SUNDAY_NOTICE_TIME);
  if (at > now) return { at, weekStart: addDays(sunday, 1) };
  const nextSunday = addDays(sunday, 7);
  return {
    at: kstInstant(nextSunday, SUNDAY_NOTICE_TIME),
    weekStart: addDays(nextSunday, 1),
  };
}

function sundayNotification({
  now,
  today,
  weeks,
}: BuildScheduledNotificationsInput): ScheduledNotification | null {
  const { at, weekStart } = upcomingSunday(now, today);
  const known = weeks.find((week) => week.weekStart === weekStart);
  const status = known?.plan?.status ?? null;
  if (status === "confirmed") return null;
  const range = formatWeekRange(weekStart, today);
  const data: NotificationTargetData = {
    planDay: { kind: "day", weekStart, day: weekStart },
  };
  if (status === "draft") {
    return {
      identifier: `week-${weekStart}-draft`,
      date: at,
      title: "다음 주 식단 확정 전",
      body: `${range} 식단이 초안으로 있습니다. 확정하면 장보기 목록이 만들어집니다.`,
      threadIdentifier: "week",
      data,
    };
  }
  return {
    identifier: `week-${weekStart}-ready`,
    date: at,
    title: "다음 주 식단 초안",
    body: `${range} 초안을 만들어 두었습니다. 확정하면 장보기 목록이 만들어집니다.`,
    threadIdentifier: "week",
    data,
  };
}

function ratingNotifications({
  now,
  today,
  weeks,
  ratingReminders,
}: BuildScheduledNotificationsInput): ScheduledNotification[] {
  if (ratingReminders === undefined) return [];
  const list: ScheduledNotification[] = [];
  for (const week of weeks) {
    for (const day of week.plan?.days ?? []) {
      if (day.date < today) continue;
      for (const meal of day.meals) {
        if (meal.slot === "snack") continue;
        const reminder = ratingReminders[meal.slot];
        if (!reminder.enabled) continue;
        if (meal.kind !== "recipe" || meal.rating !== null) continue;
        const date = kstInstant(day.date, reminder.time);
        if (date <= now) continue;
        const label = SLOT_LABELS[meal.slot];
        list.push({
          identifier: `rating-${day.date}-${meal.slot}-${meal.recipe.id}`,
          date,
          title: `오늘 ${label} 어땠어요?`,
          body: meal.recipe.name,
          threadIdentifier: "rating",
          categoryIdentifier: RATING_CATEGORY,
          data: {
            planDay: { kind: "day", weekStart: week.weekStart, day: day.date },
            ratedMeal: {
              date: day.date,
              slot: meal.slot,
              recipeId: meal.recipe.id,
            },
          },
        });
      }
    }
  }
  return list;
}

export function buildScheduledNotifications(
  input: BuildScheduledNotificationsInput,
): ScheduledNotification[] {
  const sunday = sundayNotification(input);
  return [...(sunday === null ? [] : [sunday]), ...ratingNotifications(input)];
}
