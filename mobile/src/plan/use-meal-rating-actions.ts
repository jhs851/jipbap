import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { MealRating } from "../../../domain/meal-rating.ts";
import type { Slot } from "../../../domain/recipe.ts";
import { haptic } from "../theme/tokens";
import { ratingRefusalMessage, SAVE_FAILED } from "./plan-messages";
import { usePlanNotices } from "./plan-notices-context";
import {
  PLAN_WRITE_KEY,
  refreshAfterPlanWrite,
  rereadAfterUncertainWrite,
  whenNoPlanWrite,
} from "./plan-refresh";
import { clearMealRating, saveMealRating } from "./plan-writes";

/** 고른 평가. null이면 평가 지우기 */
type RatingChange = { date: string; slot: Slot; rating: MealRating | null };

/**
 * 먹은 뒤 평가 저장·바꾸기·지우기 (docs/design-v2.md 12.4, F2-18). 확인 없이 바로 저장하고, 2.7의 한 번에 하나를 따른다.
 * 성공은 다시 읽은 평가 표시 자체가 결과다(완료 알림 줄 없음). 진동 light는 표시가 보인 뒤 한 번 (1.10).
 * 실패·거절은 그 칸 안 알림 줄에 문구, 진동 error. 평가 표시는 서버 값 그대로라 하기 전 그대로 남는다.
 */
export function useMealRatingActions(weekStart: string) {
  const queryClient = useQueryClient();
  const notices = usePlanNotices();

  function fail({ date, slot }: RatingChange, text: string) {
    if (text === SAVE_FAILED) rereadAfterUncertainWrite(queryClient, weekStart);
    notices.setMealNotice(date, slot, { kind: "failure", text });
    haptic.error();
  }

  const rate = useMutation({
    mutationKey: PLAN_WRITE_KEY,
    mutationFn: ({ date, slot, rating }: RatingChange) =>
      rating === null
        ? clearMealRating(date, slot)
        : saveMealRating(date, slot, rating),
    onMutate: () => notices.clearNotices(),
    onSuccess: async (outcome, change) => {
      if (outcome.kind === "unexpected") return fail(change, SAVE_FAILED);
      if (outcome.kind === "rejected") {
        return fail(change, ratingRefusalMessage(outcome.body.reason));
      }
      await refreshAfterPlanWrite(queryClient, weekStart);
      haptic.light();
    },
    onError: (_error, change) => fail(change, SAVE_FAILED),
  });

  return {
    rateMeal: (date: string, slot: Slot, rating: MealRating | null) =>
      whenNoPlanWrite(queryClient, () => rate.mutate({ date, slot, rating })),
    /** 평가를 저장 중인 칸 ("…" 자리에 처리 중 표시) */
    ratingMeal: rate.isPending ? rate.variables : null,
  };
}
