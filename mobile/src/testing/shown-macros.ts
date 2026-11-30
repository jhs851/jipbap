import { joinBreakingAfterDots } from "../plan/plan-format";

/** 화면에 놓인 탄수·단백질·지방 줄 (덩어리 안 빈칸이 줄을 바꾸지 않는 빈칸, design-v2 22.1) */
export function shownMacros(text: string): string {
  return joinBreakingAfterDots(text.split(" · "));
}
