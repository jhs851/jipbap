/**
 * 대화 적용 뒤 그 화면에 보일 알림을 시트(어느 탭이든)가 남기고 화면이 그리는 작은 저장소 (docs/design-v2.md 16.8, 18.2).
 * 1.11대로 다음 동작·화면 떠남에 화면이 지운다.
 */
import { useSyncExternalStore } from "react";

export function createAppliedNoticeStore<Notice>() {
  let notice: Notice | null = null;
  const listeners = new Set<() => void>();

  function set(next: Notice | null): void {
    notice = next;
    for (const listener of listeners) listener();
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return {
    set,
    clear: () => {
      if (notice !== null) set(null);
    },
    /** 렌더 밖에서 지금 값 */
    get: () => notice,
    use: () => useSyncExternalStore(subscribe, () => notice),
  };
}
