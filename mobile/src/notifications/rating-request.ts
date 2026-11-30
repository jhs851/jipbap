/**
 * 평가 요청 알림의 버튼(또 먹을래·별로)을 눌러 앱이 열렸을 때 "이 칸을 이 평가로 저장해 달라"는 부탁 (docs/design-v2.md 11.2 나 방식).
 * 받는 곳(notification-boot)과 저장하는 곳(식단 화면의 use-notification-rating)이 달라 이 작은 저장소로 건넨다.
 */
import type { MealRating } from "../../../domain/meal-rating.ts";
import type { RatedMeal } from "./notification-target";

export type RatingRequest = RatedMeal & {
  rating: MealRating;
  /** 부탁한 순간 (그 뒤에 서버에서 다시 읽은 식단으로 메뉴를 비교한다) */
  at: number;
};

let pending: RatingRequest | null = null;
const listeners = new Set<() => void>();

export function requestRating(request: RatingRequest): void {
  pending = request;
  for (const listener of listeners) listener();
}

export function pendingRatingRequest(): RatingRequest | null {
  return pending;
}

/** 들어준 부탁을 지운다 */
export function clearRatingRequest(): void {
  pending = null;
  for (const listener of listeners) listener();
}

export function subscribeRatingRequests(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
