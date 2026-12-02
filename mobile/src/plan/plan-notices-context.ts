import { createContext, use } from "react";
import type { Slot } from "../../../domain/recipe.ts";
import type { NoticeKind } from "../ui/notice-line";

export type Notice = {
  kind: NoticeKind;
  text: string;
  /** 레시피 부족 거절: 문구 아래 "레시피 화면으로 가기" (2.9) */
  toRecipes?: boolean;
  /**
   * 칸 안 알림이 보이도록 스크롤하고 VoiceOver 포커스를 옮긴다 (남은 끼니 넣기·옮기기 결과, design-v3 38.5).
   * 알림 줄 아래 끝이 말로 시키기 막대 위에 오게 하고, 이미 보이면 그대로 둔다
   */
  reveal?: boolean;
};

export type PlanNoticesValue = {
  /** 알림 줄 자리의 알림 (주 단위 동작: 새로 짜기, 확정). 그 주에서만 보인다 (2.3, 2.7) */
  weekNotice: (Notice & { weekStart: string }) | null;
  setWeekNotice: (weekStart: string, notice: Notice | null) => void;
  /** 끼니 칸 안의 알림 (간식이 함께 바뀜 등, 2.6) */
  mealNotice: (date: string, slot: Slot) => Notice | null;
  setMealNotice: (date: string, slot: Slot, notice: Notice) => void;
  /** 다음 동작을 하거나 요일·주를 바꾸거나 화면을 떠나면 알림을 지운다 (1.11) */
  clearNotices: () => void;
};

export const PlanNoticesContext = createContext<PlanNoticesValue | null>(null);

export function usePlanNotices(): PlanNoticesValue {
  const value = use(PlanNoticesContext);
  if (value === null) throw new Error("PlanNoticesProvider 안에서만 쓴다.");
  return value;
}
