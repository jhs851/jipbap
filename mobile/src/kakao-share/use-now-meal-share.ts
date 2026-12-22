import type { WeekPlanView } from "../../../domain/week-plan-view.ts";
import { kakaoAppKey } from "./kakao-app-key";
import { type NowMealShare, nowMealShareOf } from "./now-meal-share";
import { useShareClock } from "./use-share-clock";

/**
 * 식단 주 메뉴의 공유 항목 (design-v3 62.6). 카카오 앱 키가 없는 빌드에서는 항목을 보이지 않는다(kakao-app-key.ts).
 */
export function useNowMealShare(
  view: WeekPlanView | undefined,
): NowMealShare | null {
  const now = useShareClock();
  if (kakaoAppKey() === null) return null;
  return nowMealShareOf(view, now);
}
