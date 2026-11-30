import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";

/** 레시피가 모자라 새로 짜기가 거절된 사유: 알림 줄에 "레시피 화면으로 가기" (2.9) */
const RECIPES_SHORT: readonly string[] = [
  "lunch_recipes_too_few",
  "dinner_recipes_too_few",
  "not_enough_recipes",
];

import { offerNotificationPermission } from "../notifications/offer-notification-permission";
import { haptic } from "../theme/tokens";
import {
  CONFIRMED,
  missedDaysNotice,
  REGENERATE_CONFIRM,
  REGENERATING,
  refusalMessage,
  SAVE_FAILED,
} from "./plan-messages";
import { usePlanNotices } from "./plan-notices-context";
import {
  PLAN_WRITE_KEY,
  refreshAfterPlanWrite,
  rereadAfterUncertainWrite,
  whenNoPlanWrite,
} from "./plan-refresh";
import { confirmWeekPlan, regenerateWeekPlan } from "./plan-writes";

type WeekActionsOptions = {
  weekStart: string;
  /** 새로 짜기가 끝나면 (초안 훑어보기를 펼친 채로 보인다, 2.7) */
  onRegenerated: () => void;
};

/**
 * 주 단위 동작: 새로 짜기와 확정 (docs/design-v2.md 2.7, F2-04).
 * 결과·실패는 알림 줄 자리에, 진동은 다시 읽은 결과가 화면에 보인 뒤 한 번 (1.10).
 */
export function useWeekActions({
  weekStart,
  onRegenerated,
}: WeekActionsOptions) {
  const queryClient = useQueryClient();
  const notices = usePlanNotices();

  function fail(text: string, toRecipes = false) {
    notices.setWeekNotice(weekStart, { kind: "failure", text, toRecipes });
    if (text === SAVE_FAILED) rereadAfterUncertainWrite(queryClient, weekStart);
    haptic.error();
  }

  const regenerate = useMutation({
    mutationKey: PLAN_WRITE_KEY,
    mutationFn: () => regenerateWeekPlan(weekStart),
    onMutate: () => {
      notices.clearNotices();
      notices.setWeekNotice(weekStart, {
        kind: "progress",
        text: REGENERATING,
      });
    },
    onSuccess: async (outcome) => {
      if (outcome.kind === "unexpected") return fail(SAVE_FAILED);
      if (outcome.kind === "rejected") {
        const { reason } = outcome.body;
        return fail(refusalMessage(reason), RECIPES_SHORT.includes(reason));
      }
      await refreshAfterPlanWrite(queryClient, weekStart);
      onRegenerated();
      const missed = outcome.body.missedDayCount;
      if (missed >= 1) {
        notices.setWeekNotice(weekStart, {
          kind: "notice",
          text: missedDaysNotice(missed),
        });
        haptic.warning();
      } else {
        notices.setWeekNotice(weekStart, null);
        haptic.success();
      }
    },
    onError: () => fail(SAVE_FAILED),
  });

  const confirm = useMutation({
    mutationKey: PLAN_WRITE_KEY,
    mutationFn: () => confirmWeekPlan(weekStart),
    onMutate: () => notices.clearNotices(),
    onSuccess: async (outcome) => {
      if (outcome.kind === "unexpected") return fail(SAVE_FAILED);
      if (outcome.kind === "rejected") {
        return fail(refusalMessage(outcome.body.reason));
      }
      await refreshAfterPlanWrite(queryClient, weekStart);
      notices.setWeekNotice(weekStart, { kind: "done", text: CONFIRMED });
      haptic.success();
      // 처음 확정한 뒤 한 번, 알림을 받을지 묻는다 (11.4)
      offerNotificationPermission();
    },
    onError: () => fail(SAVE_FAILED),
  });

  return {
    /** 식단이 없는 주: 확인 없이 바로 (2.7 새로 짜기 1) */
    regenerateNow: () =>
      whenNoPlanWrite(queryClient, () => regenerate.mutate()),
    /** 초안이 있는 주: 경고창으로 확인한 뒤 (2.7 새로 짜기 2) */
    regenerateWithConfirm: () =>
      Alert.alert(REGENERATE_CONFIRM.title, REGENERATE_CONFIRM.body, [
        { text: REGENERATE_CONFIRM.cancel, style: "cancel" },
        {
          text: REGENERATE_CONFIRM.proceed,
          onPress: () =>
            whenNoPlanWrite(queryClient, () => regenerate.mutate()),
        },
      ]),
    regenerating: regenerate.isPending,
    confirm: () => whenNoPlanWrite(queryClient, () => confirm.mutate()),
    confirming: confirm.isPending,
  };
}
