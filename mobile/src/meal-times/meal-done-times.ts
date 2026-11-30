/**
 * 점심·저녁이 지나간 것으로 보는 시각 (docs/design-v2.md 10.2, 11.5). 한국 시간 "HH:MM".
 * 위젯의 다음 끼니(F2-15·F2-16)와 평가 요청 알림(F2-19)이 같은 값을 쓴다.
 *
 * 설정의 평가 요청 시각(F2-40, 서버 값 B2-35)을 읽는다. 설정을 아직 읽지 못했으면 처음 값(14:00, 21:00).
 * 평가 요청을 꺼도 시각 값은 남고 위젯은 그 값을 쓴다 (10.2). 그래서 켜짐 여부는 여기에 없다.
 * 설정 화면에서 바꾸면 설정 캐시가 바뀌어 이 값을 쓰는 곳(위젯 타임라인)이 다시 만들어진다.
 */
import { useSettings } from "../settings/settings-requests";
import { mealTime } from "../theme/tokens";

export type MealDoneTimes = {
  lunch: string;
  dinner: string;
};

export function useMealDoneTimes(): MealDoneTimes {
  const reminders = useSettings().data?.ratingReminders;
  return {
    lunch: reminders?.lunch.time ?? mealTime.lunchDoneDefault,
    dinner: reminders?.dinner.time ?? mealTime.dinnerDoneDefault,
  };
}
