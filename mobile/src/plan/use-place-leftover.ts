import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import type { MealRef } from "../../../domain/plan.ts";
import { haptic } from "../theme/tokens";
import { useViewedWeek } from "../viewed-week/viewed-week-context";
import {
  leftoverRefusalMessage,
  MISSED_SUFFIX,
  MOVED_NOTICE,
  movedAwayNotice,
  otherTwoMealRefilledNotice,
  placedNotice,
} from "./leftover-messages";
import { refusalMessage, SAVE_FAILED } from "./plan-messages";
import { type Notice, usePlanNotices } from "./plan-notices-context";
import {
  PLAN_WRITE_KEY,
  refreshAfterPlanWrite,
  rereadAfterUncertainWrite,
} from "./plan-refresh";
import { placeLeftover } from "./plan-writes";

type PlaceInput = {
  target: MealRef;
};

type UsePlaceLeftoverInput = {
  weekStart: string;
  first: MealRef;
  /** 지금 남은 끼니 칸 (옮기기). 아직 넣지 않았으면 null */
  current: MealRef | null;
  /** 확정한 주면 완료 문구에 장보기 문장을 붙인다 (38.5) */
  confirmed: boolean;
};

const sameRef = (a: MealRef, b: MealRef) =>
  a.date === b.date && a.slot === b.slot;

/**
 * 남은 끼니 넣기·옮기기 저장 (design-v3 38.5). 실패·거절은 시트 안 알림 줄에 두고 시트는 열린 채다.
 * 성공하면 시트를 닫고 넣은 칸의 날로 가서 그 칸 안에 완료 알림을 둔다 (결과가 보이는 곳). 다시 채운 칸에도 알림.
 * 진동은 다시 읽은 결과가 화면에 보인 뒤 한 번 (v2 1.10).
 */
export function usePlaceLeftover({
  weekStart,
  first,
  current,
  confirmed,
}: UsePlaceLeftoverInput) {
  const queryClient = useQueryClient();
  const notices = usePlanNotices();
  const { pickDay } = useViewedWeek();
  const [notice, setNotice] = useState<Notice | null>(null);

  function fail(text: string) {
    setNotice({ kind: "failure", text });
    haptic.error();
  }

  const place = useMutation({
    mutationKey: PLAN_WRITE_KEY,
    mutationFn: ({ target }: PlaceInput) => placeLeftover(first, target),
    onMutate: () => setNotice(null),
    onSuccess: async (outcome, { target }) => {
      if (outcome.kind === "unexpected") {
        rereadAfterUncertainWrite(queryClient, weekStart);
        return fail(SAVE_FAILED);
      }
      if (outcome.kind === "rejected") {
        const reason = outcome.body.reason;
        return fail(leftoverRefusalMessage(reason) ?? refusalMessage(reason));
      }
      await refreshAfterPlanWrite(queryClient, weekStart);
      router.back();
      const { replaced, verdict, refills, unchanged } = outcome.body;
      if (unchanged) return;
      pickDay(target.date);
      notices.clearNotices();
      const missed = verdict.status === "missed";
      const moved = current !== null;
      const done = moved
        ? MOVED_NOTICE
        : placedNotice(replaced?.name ?? "", confirmed);
      notices.setMealNotice(target.date, target.slot, {
        kind: missed ? "notice" : "done",
        text: missed ? `${done} ${MISSED_SUFFIX}` : done,
      });
      let otherChanged = false;
      for (const refill of refills) {
        if (refill.recipe === null) continue;
        const name = refill.recipe.name;
        if (current !== null && sameRef(refill, current)) {
          notices.setMealNotice(refill.date, refill.slot, {
            kind: "notice",
            text: movedAwayNotice(name),
          });
        } else {
          otherChanged = true;
          notices.setMealNotice(refill.date, refill.slot, {
            kind: "notice",
            text: otherTwoMealRefilledNotice(target, name),
          });
        }
      }
      if (missed || otherChanged) haptic.warning();
      else haptic.light();
    },
    onError: () => {
      rereadAfterUncertainWrite(queryClient, weekStart);
      fail(SAVE_FAILED);
    },
  });

  return {
    place: (target: MealRef) => place.mutate({ target }),
    /** 저장 중인 칸 */
    saving: place.isPending ? place.variables.target : null,
    notice,
  };
}
