/**
 * 개발용 크기 표시를 켜고 끄는 값 (기본은 꺼짐). 개발 메뉴(아이폰을 흔들거나 세 손가락 길게 누르기)의
 * "크기 표시 켜기/끄기" 항목으로 바꾼다(dev-menu.ts). 개발용 빌드에서만 쓴다 (__DEV__).
 */
import { useSyncExternalStore } from "react";

let visible = false;
const listeners = new Set<() => void>();

export function toggleWindowSizeBadge(): void {
  visible = !visible;
  for (const listener of listeners) listener();
}

export function useWindowSizeBadgeVisible(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => visible,
  );
}
