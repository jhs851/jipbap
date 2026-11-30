/**
 * 대화 적용 뒤 장보기 화면의 완료 알림 (docs/design-v2.md 16.8 "집에 있음 체크만": 장보기 머리말 아래).
 * 시트(어느 탭이든)가 남기고 장보기 화면이 그린다. 1.11대로 다음 동작·화면 떠남에 지운다.
 */
import { createAppliedNoticeStore } from "./applied-notice-store";

type AppliedNotice = { weekStart: string; text: string };

const store = createAppliedNoticeStore<AppliedNotice>();

export const setShoppingAppliedNotice = store.set;
export const clearShoppingAppliedNotice = store.clear;

/** 그 주의 알림 (다른 주를 보면 없음) */
export function useShoppingAppliedNotice(
  weekStart: string | null,
): string | null {
  const current = store.use();
  return current !== null && current.weekStart === weekStart
    ? current.text
    : null;
}
