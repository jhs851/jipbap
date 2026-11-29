/**
 * 점심·저녁이 지나간 것으로 보는 시각 (docs/design-v2.md 10.2, 11.5). 한국 시간 "HH:MM".
 * 위젯의 다음 끼니(F2-15·F2-16)와 평가 요청 알림(F2-19)이 같은 값을 쓴다.
 *
 * 지금은 처음 값(14:00, 21:00)만 돌려준다. 설정의 평가 요청 시각(F2-40)이 들어오면 이 함수가 그 값을 읽게 바꾼다.
 * 평가 요청을 꺼도 시각 값은 남고 위젯은 그 값을 쓴다 (10.2). 그래서 켜짐 여부는 여기에 없다.
 */
import { mealTime } from "../theme/tokens";

export type MealDoneTimes = {
  lunch: string;
  dinner: string;
};

export function useMealDoneTimes(): MealDoneTimes {
  return {
    lunch: mealTime.lunchDoneDefault,
    dinner: mealTime.dinnerDoneDefault,
  };
}
