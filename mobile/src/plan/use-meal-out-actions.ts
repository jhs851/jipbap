import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Slot } from "../../../domain/recipe.ts";
import { haptic } from "../theme/tokens";
import {
  leftoverChangeNotice,
  leftoverSourceBefore,
} from "./leftover-change-notices";
import { SLOT_LABELS } from "./plan-format";
import {
  NO_RECIPE_FITS,
  refusalMessage,
  releasedMissedNotice,
  releasedNotice,
  releaseSnackChangedNotice,
  SAVE_FAILED,
} from "./plan-messages";
import { usePlanNotices } from "./plan-notices-context";
import {
  PLAN_WRITE_KEY,
  refreshAfterPlanWrite,
  rereadAfterUncertainWrite,
  whenNoPlanWrite,
} from "./plan-refresh";
import { markMealOut, releaseMealOut } from "./plan-writes";

export type OutKind = "eat_out" | "skip";

const OUT_LABELS: Record<OutKind, string> = { eat_out: "외식", skip: "스킵" };

type MealRef = { date: string; slot: Slot };

/**
 * 외식·스킵 표시와 해제 (docs/design-v2.md 2.7, F2-06). 결과·실패는 그 칸 안 알림 줄에,
 * 진동은 다시 읽은 결과가 화면에 보인 뒤 한 번 (1.10).
 */
export function useMealOutActions(weekStart: string) {
  const queryClient = useQueryClient();
  const notices = usePlanNotices();

  function fail({ date, slot }: MealRef, text: string) {
    if (text === SAVE_FAILED) rereadAfterUncertainWrite(queryClient, weekStart);
    notices.setMealNotice(date, slot, { kind: "failure", text });
    haptic.error();
  }

  const mark = useMutation({
    mutationKey: PLAN_WRITE_KEY,
    mutationFn: ({
      date,
      slot,
      kind,
    }: MealRef & { kind: OutKind; reopenedFrom: MealRef | null }) =>
      markMealOut(date, slot, kind),
    onMutate: () => notices.clearNotices(),
    onSuccess: async (outcome, meal) => {
      if (outcome.kind === "unexpected") return fail(meal, SAVE_FAILED);
      if (outcome.kind === "rejected") {
        return fail(meal, refusalMessage(outcome.body.reason));
      }
      await refreshAfterPlanWrite(queryClient, weekStart);
      // 두 끼 칸을 표시했으면 그 칸 안에 알린다 (design-v3 38.3). 외식·스킵 표시는 그 밖의 완료 알림이 없다
      const notice = leftoverChangeNotice(
        meal.reopenedFrom,
        outcome.body.leftoverRefill,
      );
      if (notice !== null) notices.setMealNotice(meal.date, meal.slot, notice);
      if (notice?.kind === "notice") haptic.warning();
      else haptic.light();
    },
    onError: (_error, meal) => fail(meal, SAVE_FAILED),
  });

  const release = useMutation({
    mutationKey: PLAN_WRITE_KEY,
    mutationFn: ({ date, slot }: MealRef & { kind: OutKind }) =>
      releaseMealOut(date, slot),
    onMutate: () => notices.clearNotices(),
    onSuccess: async (outcome, meal) => {
      if (outcome.kind === "unexpected") return fail(meal, SAVE_FAILED);
      if (outcome.kind === "rejected") {
        return fail(
          meal,
          outcome.body.reason === "no_recipe_fits"
            ? NO_RECIPE_FITS
            : refusalMessage(outcome.body.reason),
        );
      }
      await refreshAfterPlanWrite(queryClient, weekStart);
      const { recipe, snackChange, verdict } = outcome.body;
      const missed = verdict.status === "missed";
      notices.setMealNotice(meal.date, meal.slot, {
        kind: missed ? "notice" : "done",
        text: missed
          ? releasedMissedNotice(recipe.name)
          : releasedNotice(recipe.name),
      });
      if (snackChange !== null) {
        notices.setMealNotice(meal.date, "snack", {
          kind: "notice",
          text: releaseSnackChangedNotice(
            SLOT_LABELS[meal.slot],
            OUT_LABELS[meal.kind],
            snackChange.from.name,
            snackChange.to.name,
          ),
        });
      }
      if (missed || snackChange !== null) haptic.warning();
      else haptic.light();
    },
    onError: (_error, meal) => fail(meal, SAVE_FAILED),
  });

  const pending = mark.isPending
    ? { ...mark.variables, action: "mark" as const }
    : release.isPending
      ? { ...release.variables, action: "release" as const }
      : null;

  return {
    markOut: (date: string, slot: Slot, kind: OutKind) =>
      whenNoPlanWrite(queryClient, () =>
        mark.mutate({
          date,
          slot,
          kind,
          reopenedFrom: leftoverSourceBefore(queryClient, weekStart, {
            date,
            slot,
          }),
        }),
      ),
    releaseOut: (date: string, slot: Slot, kind: OutKind) =>
      whenNoPlanWrite(queryClient, () => release.mutate({ date, slot, kind })),
    /** 저장 중인 칸 ("…" 자리에 처리 중 표시) */
    savingMeal: pending,
  };
}
