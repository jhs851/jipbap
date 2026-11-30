/**
 * 대화 적용 뒤 장보기 화면의 완료 알림 (docs/design-v2.md 16.8 "집에 있음 체크만": 장보기 머리말 아래).
 * 시트(어느 탭이든)가 남기고 장보기 화면이 그린다. 1.11대로 다음 동작·화면 떠남에 지운다.
 */
import { useSyncExternalStore } from "react";

type AppliedNotice = { weekStart: string; text: string };

let notice: AppliedNotice | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function setShoppingAppliedNotice(next: AppliedNotice | null): void {
  notice = next;
  emit();
}

export function clearShoppingAppliedNotice(): void {
  if (notice === null) return;
  setShoppingAppliedNotice(null);
}

/** 그 주의 알림 (다른 주를 보면 없음) */
export function useShoppingAppliedNotice(
  weekStart: string | null,
): string | null {
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => notice,
  );
  return current !== null && current.weekStart === weekStart
    ? current.text
    : null;
}
