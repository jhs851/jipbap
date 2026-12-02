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
  movedAwaySentence,
  otherTwoMealSentence,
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
  /** 처음 끼니의 메뉴 이름 (옮기기의 옛 칸을 채우지 못했을 때 그대로 둔 메뉴) */
  menuName: string;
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
  menuName,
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
      // 날을 먼저 옮기고 알림을 놓는다 (38.5: 알림을 먼저 놓으면 날을 바꾸며 지워진다)
      pickDay(target.date);
      notices.clearNotices();
      const missed = verdict.status === "missed";
      const moved = current !== null;
      // 고른 칸 알림 한 줄: 고른 칸의 결과 → (기준 벗어남) → 다른 칸 문장 (38.5 "다른 칸이 바뀐 것은 고른 칸에서 알린다")
      const sentences = [
        moved ? MOVED_NOTICE : placedNotice(replaced?.name ?? "", confirmed),
      ];
      if (missed) sentences.push(MISSED_SUFFIX);
      let otherChanged = false;
      let kept = false;
      for (const refill of refills) {
        const newMenu = refill.recipe?.name ?? null;
        if (newMenu === null) kept = true;
        if (current !== null && sameRef(refill, current)) {
          sentences.push(
            movedAwaySentence(refill, newMenu, menuName, confirmed),
          );
        } else {
          otherChanged = true;
          sentences.push(
            otherTwoMealSentence(
              replaced?.name ?? "",
              refill,
              newMenu,
              confirmed,
            ),
          );
        }
      }
      notices.setMealNotice(target.date, target.slot, {
        kind: missed || kept ? "notice" : "done",
        text: sentences.join(" "),
        reveal: true,
      });
      if (missed || kept || otherChanged) haptic.warning();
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
