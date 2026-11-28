"use client";

import { useState, useTransition } from "react";
import type { WeekPlanView } from "@/domain/week-plan-view";
import { confirmWeekPlanAction, regenerateWeekPlanAction } from "./actions";
import { DayNav } from "./day-nav";
import { DayRow } from "./day-row";
import { DaySummary } from "./day-summary";
import { EmptyWeek } from "./empty-week";
import { MealCard } from "./meal-card";
import { type PlanAction, PlanBottomBar } from "./plan-bottom-bar";
import { formatWeekLabel } from "./plan-format";
import { planHref } from "./plan-href";
import {
  confirmNoticeOf,
  type PlanNotice,
  regenerateNoticeOf,
  SAVE_FAILED_NOTICE,
} from "./plan-notice";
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

/**
 * 식단 화면의 한 주 (docs/design.md 2.1~2.7). 한 주치를 이미 받아 두었으므로 요일을 누르면
 * 서버를 기다리지 않고 바로 바뀐다 (N9). 고른 요일은 주소에도 실어서 다시 로드돼도 남게 한다 (N8).
 * 저장 동작은 고른 요일을 바꾸지 않는다 (2.6).
 */
export function WeekPlanBoard({ view, initialDay }: WeekPlanBoardProps) {
  const [selectedDay, setSelectedDay] = useState(initialDay);
  const [notice, setNotice] = useState<PlanNotice | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [runningAction, setRunningAction] = useState<PlanAction | null>(null);
  const [isPending, startTransition] = useTransition();

  const { weekStart, today, period, plan } = view;
  const busyAction = isPending ? runningAction : null;
  const day =
    plan?.days.find((dayView) => dayView.date === selectedDay) ?? null;
  const statusText = `${formatWeekLabel(view.weeksFromToday)} · ${
    plan === null ? "식단 없음" : PLAN_STATUS_TEXT[plan.status]
  }`;

  function selectDay(date: string) {
    setSelectedDay(date);
    setNotice(null);
    // 요일을 고르는 것은 뒤로 가기 기록에 쌓지 않고 서버에도 다녀오지 않는다 (1.1, 2.3)
    window.history.replaceState(
      null,
      "",
      planHref({ week: weekStart, day: date, pickedOn: today }),
    );
  }

  function runAction(action: PlanAction) {
    setNotice(null);
    setRunningAction(action);
    setAnnouncement(ACTION_ANNOUNCEMENT[action]);
    startTransition(async () => {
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
        setNotice(nextNotice);
        setAnnouncement(nextAnnouncement);
      });
    });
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
              <MealCard key={meal.slot} meal={meal} />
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
        busyAction={busyAction}
        notice={notice}
        onDismissNotice={() => setNotice(null)}
        onAction={runAction}
      />
    </>
  );
}
