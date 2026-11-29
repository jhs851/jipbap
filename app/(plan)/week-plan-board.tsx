"use client";

import { useSearchParams } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import type { MealRef } from "@/domain/plan";
import type { Slot } from "@/domain/recipe";
import type { WeekPlanView } from "@/domain/week-plan-view";
import type { UnexpectedFailure } from "@/domain/write-result";
import { shoppingHref } from "../shopping/shopping-href";
import {
  confirmWeekPlanAction,
  markMealOutAction,
  regenerateWeekPlanAction,
  releaseMealOutAction,
  swapMealAction,
} from "./actions";
import { DayNav } from "./day-nav";
import { DayRow } from "./day-row";
import { DaySummary } from "./day-summary";
import { EmptyWeek } from "./empty-week";
import { MealCard, type MealCardBusy, type MealOutKind } from "./meal-card";
import { type PlanAction, PlanBottomBar } from "./plan-bottom-bar";
import { formatWeekLabel } from "./plan-format";
import { PLAN_SEARCH_PARAMS, planHref } from "./plan-href";
import {
  confirmNoticeOf,
  markOutNoticeOf,
  type PlanNotice,
  regenerateNoticeOf,
  releaseNoticeOf,
  releaseSnackNoticeOf,
  SAVE_FAILED_NOTICE,
  swapFailureNoticeOf,
  swapSnackNoticeOf,
} from "./plan-notice";
import { RegenerateConfirmDialog } from "./regenerate-confirm-dialog";
import { SwapSheet } from "./swap-sheet";
import { WeekStatusLine } from "./week-status-line";

interface WeekPlanBoardProps {
  /** be가 한 번에 준 한 주 (getWeekPlanView). 합계·판정·후보를 화면에서 다시 계산하지 않는다 */
  view: WeekPlanView;
  /** 처음 골라져 있을 날 (resolveDayToShow의 결과) */
  initialDay: string;
}

const PLAN_STATUS_TEXT = {
  draft: "초안",
  confirmed: "확정됨",
} as const;

const ACTION_ANNOUNCEMENT: Record<PlanAction, string> = {
  regenerate: "식단을 짜는 중",
  confirm: "식단을 확정하는 중",
};

/** 지금 저장 중인 동작. 서버 액션은 한 번에 하나씩 실행되므로 하나만 둔다 */
type RunningSave =
  | { type: PlanAction }
  | { type: "swap"; recipeId: number }
  | { type: "card"; meal: MealRef; busy: MealCardBusy };

/** 카드 안, 버튼 아래에 보일 알림 (2.6) */
type CardNotice = MealRef & { notice: PlanNotice };

const UNEXPECTED: UnexpectedFailure = { ok: false, reason: "unexpected" };

const SLOT_SET: ReadonlySet<string> = new Set<Slot>([
  "lunch",
  "snack",
  "dinner",
]);

function isSlot(value: string | null): value is Slot {
  return value !== null && SLOT_SET.has(value);
}

/**
 * 식단 화면의 한 주 (docs/design.md 2.1~2.7). 한 주치를 이미 받아 두었으므로 요일을 누르면
 * 서버를 기다리지 않고 바로 바뀐다 (N9). 고른 요일은 주소에도 실어서 다시 로드돼도 남게 한다 (N8).
 * 저장 동작은 고른 요일을 바꾸지 않는다 (2.6). 저장 결과는 서버가 다시 그려 준 view로 보인다.
 *
 * 저장하는 동안에는 이 화면의 저장 버튼(버튼 줄, 끼니 카드, 시트의 다른 후보)을 모두 누를 수 없다.
 */
export function WeekPlanBoard({ view, initialDay }: WeekPlanBoardProps) {
  const searchParams = useSearchParams();
  const [selectedDay, setSelectedDay] = useState(initialDay);
  const [barNotice, setBarNotice] = useState<PlanNotice | null>(null);
  const [cardNotices, setCardNotices] = useState<readonly CardNotice[]>([]);
  const [sheetNotice, setSheetNotice] = useState<PlanNotice | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [running, setRunning] = useState<RunningSave | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  // 이 화면에서 시트를 열며 쌓은 기록이 있는지. 있으면 닫을 때 뒤로 가기로 되돌린다
  const hasSheetHistoryEntry = useRef(false);

  const { weekStart, today, period, plan } = view;
  const runningSave = isPending ? running : null;
  const day =
    plan?.days.find((dayView) => dayView.date === selectedDay) ?? null;
  const statusText = `${formatWeekLabel(view.weeksFromToday)} · ${
    plan === null ? "식단 없음" : PLAN_STATUS_TEXT[plan.status]
  }`;

  // 교체 시트는 주소의 swap(끼니)이 고른 요일(day)과 함께 있을 때만 열린다 (1.10)
  const swapSlot = searchParams.get(PLAN_SEARCH_PARAMS.swap);
  const sheetMealCandidate =
    isSlot(swapSlot) && searchParams.get(PLAN_SEARCH_PARAMS.day) === selectedDay
      ? day?.meals.find((meal) => meal.slot === swapSlot)
      : undefined;
  const sheetMeal =
    sheetMealCandidate?.kind === "recipe" && sheetMealCandidate.locked === null
      ? sheetMealCandidate
      : null;

  function currentHref(swap?: Slot) {
    return planHref({
      week: weekStart,
      day: selectedDay,
      pickedOn: today,
      swap,
    });
  }

  function selectDay(date: string) {
    setSelectedDay(date);
    setBarNotice(null);
    setCardNotices([]);
    // 요일을 고르는 것은 뒤로 가기 기록에 쌓지 않고 서버에도 다녀오지 않는다 (1.1, 2.3)
    window.history.replaceState(
      null,
      "",
      planHref({ week: weekStart, day: date, pickedOn: today }),
    );
  }

  function openSheet(slot: Slot) {
    setSheetNotice(null);
    setCardNotices([]);
    setBarNotice(null);
    // 시트를 여는 것은 기록에 쌓는다. 뒤로 가기로 닫힌다 (design.md 9장 fe에게 3번)
    hasSheetHistoryEntry.current = true;
    window.history.pushState(null, "", currentHref(slot));
  }

  function closeSheet() {
    setSheetNotice(null);
    if (hasSheetHistoryEntry.current) {
      hasSheetHistoryEntry.current = false;
      window.history.back();
    } else {
      // 시트가 열린 주소로 다시 로드된 경우: 되돌릴 기록이 없으니 주소에서 시트만 뺀다
      window.history.replaceState(null, "", currentHref());
    }
  }

  function startSave(save: RunningSave, run: () => Promise<void>) {
    setBarNotice(null);
    setCardNotices([]);
    setSheetNotice(null);
    setRunning(save);
    startTransition(async () => {
      await run();
    });
  }

  function runPlanAction(action: PlanAction) {
    setAnnouncement(ACTION_ANNOUNCEMENT[action]);
    startSave({ type: action }, async () => {
      let nextNotice: PlanNotice | null;
      let nextAnnouncement = "";
      try {
        if (action === "regenerate") {
          nextNotice = regenerateNoticeOf(
            await regenerateWeekPlanAction(weekStart),
          );
        } else {
          const result = await confirmWeekPlanAction(weekStart);
          nextNotice = confirmNoticeOf(result);
          if (result.ok) {
            nextAnnouncement =
              "식단을 확정했습니다. 장보기 목록이 만들어졌습니다";
          }
        }
      } catch {
        // 서버에 닿지 못했을 때(연결 끊김 등)도 저장 실패로 보이고 화면은 그대로 둔다 (V5)
        nextNotice = SAVE_FAILED_NOTICE;
      }
      startTransition(() => {
        setBarNotice(nextNotice);
        setAnnouncement(nextAnnouncement);
      });
    });
  }

  function handlePlanAction(action: PlanAction) {
    // 초안이 있는 주를 새로 짜면 확인 창을 먼저 띄운다 (2.6 새로 짜기 2번)
    if (action === "regenerate" && plan?.status === "draft") {
      setIsConfirmOpen(true);
      return;
    }
    runPlanAction(action);
  }

  function confirmRegenerate() {
    setIsConfirmOpen(false);
    runPlanAction("regenerate");
  }

  function swapMeal(recipeId: number) {
    if (sheetMeal === null) return;
    const target: MealRef = { date: sheetMeal.date, slot: sheetMeal.slot };
    startSave({ type: "swap", recipeId }, async () => {
      const result = await swapMealAction({ ...target, recipeId }).catch(
        () => UNEXPECTED,
      );
      // 저장하는 동안 브라우저 뒤로 가기로 시트가 닫혔을 수 있다 (1.10). 그 기록은 이미 되돌려졌다
      const isSheetStillOpen =
        new URLSearchParams(window.location.search).get(
          PLAN_SEARCH_PARAMS.swap,
        ) === target.slot;
      if (!isSheetStillOpen) hasSheetHistoryEntry.current = false;
      startTransition(() => {
        const failure = swapFailureNoticeOf(result);
        if (failure !== null) {
          if (isSheetStillOpen) {
            // 시트는 열린 채, "지금 메뉴" 줄 아래에 문구 (2.6). 기존 메뉴는 그대로다
            setSheetNotice(failure);
          } else {
            // 시트가 닫혔으면 교체하려던 끼니 카드 안, 버튼 아래 (1.10, 2.6 표)
            setCardNotices([{ ...target, notice: failure }]);
          }
          return;
        }
        if (result.ok && result.snackChange !== null) {
          setCardNotices([
            {
              date: target.date,
              slot: "snack",
              notice: swapSnackNoticeOf(target.slot, result.snackChange),
            },
          ]);
        }
        if (isSheetStillOpen) closeSheet();
      });
    });
  }

  function markMealOut(target: MealRef, kind: MealOutKind) {
    startSave({ type: "card", meal: target, busy: kind }, async () => {
      const result = await markMealOutAction({ ...target, kind }).catch(
        () => UNEXPECTED,
      );
      const notice = markOutNoticeOf(result);
      startTransition(() => {
        if (notice !== null) setCardNotices([{ ...target, notice }]);
      });
    });
  }

  function releaseMealOut(target: MealRef, releasedKind: MealOutKind) {
    startSave({ type: "card", meal: target, busy: "release" }, async () => {
      const result = await releaseMealOutAction(target).catch(() => UNEXPECTED);
      const notices: CardNotice[] = [
        { ...target, notice: releaseNoticeOf(result) },
      ];
      if (result.ok && result.snackChange !== null) {
        notices.push({
          date: target.date,
          slot: "snack",
          notice: releaseSnackNoticeOf(
            target.slot,
            releasedKind,
            result.snackChange,
          ),
        });
      }
      startTransition(() => setCardNotices(notices));
    });
  }

  function cardBusyOf(meal: MealRef): MealCardBusy | null {
    if (runningSave?.type !== "card") return null;
    const { meal: target, busy } = runningSave;
    return target.date === meal.date && target.slot === meal.slot ? busy : null;
  }

  return (
    <>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <WeekStatusLine
        text={statusText}
        isPast={period === "past"}
        isCurrentWeek={period === "current"}
      />
      <div className="mt-2">
        <DayRow
          weekStart={weekStart}
          today={today}
          days={plan?.days ?? null}
          selectedDay={selectedDay}
          onSelect={selectDay}
        />
      </div>
      {day === null ? (
        <EmptyWeek isPast={period === "past"} />
      ) : (
        <>
          <div className="mt-3">
            <DaySummary day={day} today={today} standard={view.standard} />
          </div>
          <ul className="mt-2 flex flex-col gap-2 px-4">
            {day.meals.map((meal) => (
              <MealCard
                key={meal.slot}
                meal={meal}
                busy={cardBusyOf(meal)}
                disabled={runningSave !== null}
                notices={cardNotices
                  .filter(
                    (card) =>
                      card.date === meal.date && card.slot === meal.slot,
                  )
                  .map((card) => card.notice)}
                onSwap={() => openSheet(meal.slot)}
                onMarkOut={(kind) =>
                  markMealOut({ date: meal.date, slot: meal.slot }, kind)
                }
                onRelease={(kind) =>
                  releaseMealOut({ date: meal.date, slot: meal.slot }, kind)
                }
              />
            ))}
          </ul>
          <div className="mt-1 mb-2">
            <DayNav selectedDay={day.date} onSelect={selectDay} />
          </div>
        </>
      )}
      <PlanBottomBar
        period={period}
        status={plan?.status ?? null}
        busyAction={
          runningSave?.type === "regenerate" || runningSave?.type === "confirm"
            ? runningSave.type
            : null
        }
        disabled={runningSave !== null}
        notice={barNotice}
        onDismissNotice={() => setBarNotice(null)}
        onAction={handlePlanAction}
        shoppingHref={shoppingHref({ week: weekStart, pickedOn: today })}
      />
      <RegenerateConfirmDialog
        open={isConfirmOpen}
        onCancel={() => setIsConfirmOpen(false)}
        onConfirm={confirmRegenerate}
      />
      <SwapSheet
        meal={sheetMeal}
        day={sheetMeal === null ? null : day}
        savingRecipeId={
          runningSave?.type === "swap" ? runningSave.recipeId : null
        }
        notice={sheetNotice}
        onSelect={swapMeal}
        onClose={closeSheet}
      />
    </>
  );
}
