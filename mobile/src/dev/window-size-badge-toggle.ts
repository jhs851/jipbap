/**
 * 개발용 크기 표시를 켜고 끄는 값 (기본은 꺼짐). 개발 메뉴(아이폰을 흔들거나 세 손가락 길게 누르기)의
 * "크기 표시 켜기/끄기" 항목으로 바꾼다. 개발용 빌드에서만 쓴다 (__DEV__).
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

/** 개발 메뉴에 항목을 단다. 개발용 빌드가 아니면 부르지 않는다 (expo-dev-menu의 네이티브 부분이 없다). */
export function registerWindowSizeBadgeMenuItem(): void {
  if (!__DEV__) return;
  // 운영 빌드에서 불러오지 않게 여기서만 require한다
  const { registerDevMenuItems } =
    require("expo-dev-menu") as typeof import("expo-dev-menu");
  registerDevMenuItems([
    { name: "크기 표시 켜기/끄기", callback: toggleWindowSizeBadge },
  ]).catch(() => {
    // 개발 메뉴가 없는 환경(테스트 등)에서는 항목 없이 지나간다
  });
}
