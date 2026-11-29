/**
 * 쿠팡이 우리 요소를 자꾸 지우면 그만 붙인다 (design-v2 20.9, F2-28 6번).
 * 쿠팡 화면이 다시 그려지며 모르는 요소를 지우는 일이 한두 번은 있을 수 있어 다시 붙이지만,
 * 짧은 시간에 계속 지우면 서로 싸우게 되어 쿠팡 화면이 느려지거나 깨질 수 있다. 그때는 손을 떼고 "붙이지 못함"으로 알린다.
 */
export const MAX_REMOUNTS = 5;
export const REMOUNT_WINDOW_MS = 10_000;

export function createRemountGuard(
  now: () => number,
  max = MAX_REMOUNTS,
  windowMs = REMOUNT_WINDOW_MS,
): { allow: () => boolean } {
  const times: number[] = [];
  return {
    /** 다시 붙여도 되는가. 마지막 windowMs 안에 max번 넘게 지워졌으면 false */
    allow() {
      const t = now();
      while (times.length > 0 && t - (times[0] ?? t) > windowMs) times.shift();
      times.push(t);
      return times.length <= max;
    },
  };
}
