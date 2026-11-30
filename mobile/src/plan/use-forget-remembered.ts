import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { RememberedMeal } from "../../../domain/remembered-meal.ts";
import { haptic } from "../theme/tokens";
import { SAVE_FAILED } from "./plan-messages";
import { PLAN_WRITE_KEY, whenNoPlanWrite } from "./plan-refresh";
import {
  forgetRememberedMeal,
  REMEMBERED_MEALS_QUERY_KEY,
} from "./remembered-meals-requests";
import { FORGET_REFUSED } from "./remembered-messages";

/** 칸을 가리키는 열쇠 */
export function rememberedKey(meal: Pick<RememberedMeal, "date" | "slot">) {
  return `${meal.date}/${meal.slot}`;
}

/**
 * 기억해 둔 일정 지우기 (docs/design-v2.md 17.3): 확인 없이 바로. 식단 화면의 쓰기와 같은 열쇠라
 * 지우는 동안 다른 지우기와 새로 짜기를 누를 수 없다 (한 번에 하나). 성공 light, 실패·거절 error.
 * onForgotten: 칸이 사라진 뒤 (VoiceOver 포커스 옮기기)
 */
export function useForgetRemembered(
  weekStart: string,
  onForgotten: (meal: RememberedMeal) => void,
) {
  const queryClient = useQueryClient();
  const [failures, setFailures] = useState<Record<string, string>>({});

  const forget = useMutation({
    mutationKey: PLAN_WRITE_KEY,
    mutationFn: (meal: RememberedMeal) =>
      forgetRememberedMeal(meal.date, meal.slot),
    onMutate: () => setFailures({}),
    onSuccess: async (outcome, meal) => {
      if (outcome.kind === "success") {
        await queryClient.invalidateQueries({
          queryKey: [...REMEMBERED_MEALS_QUERY_KEY, weekStart],
        });
        haptic.light();
        onForgotten(meal);
        return;
      }
      setFailures({
        [rememberedKey(meal)]:
          outcome.kind === "rejected" ? FORGET_REFUSED : SAVE_FAILED,
      });
      haptic.error();
    },
    onError: (_error, meal) => {
      setFailures({ [rememberedKey(meal)]: SAVE_FAILED });
      haptic.error();
    },
  });

  return {
    forgettingKey:
      forget.isPending && forget.variables !== undefined
        ? rememberedKey(forget.variables)
        : null,
    failureOf: (meal: RememberedMeal) => failures[rememberedKey(meal)] ?? null,
    forget: (meal: RememberedMeal) =>
      whenNoPlanWrite(queryClient, () => forget.mutate(meal)),
  };
}
