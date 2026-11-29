import { type ReactNode, useState } from "react";
import type { Slot } from "../../../domain/recipe.ts";
import {
  type Notice,
  PlanNoticesContext,
  type PlanNoticesValue,
} from "./plan-notices-context";

/**
 * 식단 탭의 알림 (docs/design-v2.md 1.11 알림 줄, 2.7). 식단 화면과 교체 시트가 함께 쓰므로 식단 탭의 Stack 바깥에 둔다.
 * 알림은 스스로 사라지지 않는다. 지우는 일은 동작·요일 바꾸기·화면 떠나기에서 부르는 쪽이 한다.
 */
export function PlanNoticesProvider({ children }: { children: ReactNode }) {
  const [weekNotice, setWeekNoticeState] =
    useState<PlanNoticesValue["weekNotice"]>(null);
  const [mealNotices, setMealNotices] = useState<Record<string, Notice>>({});

  const value: PlanNoticesValue = {
    weekNotice,
    setWeekNotice: (weekStart, notice) =>
      setWeekNoticeState(notice === null ? null : { ...notice, weekStart }),
    mealNotice: (date: string, slot: Slot) =>
      mealNotices[`${date}|${slot}`] ?? null,
    setMealNotice: (date, slot, notice) =>
      setMealNotices((current) => ({
        ...current,
        [`${date}|${slot}`]: notice,
      })),
    clearNotices: () => {
      setWeekNoticeState(null);
      setMealNotices({});
    },
  };

  return <PlanNoticesContext value={value}>{children}</PlanNoticesContext>;
}
