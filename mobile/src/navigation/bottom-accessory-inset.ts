/**
 * 탭 바 위 부속 막대(대화 막대, design-v2 16.1)가 가리는 높이.
 * 시스템이 스크롤 내용 아래에 더하는 여백(contentInsetAdjustmentBehavior)은 탭 바까지만이고 부속 막대를 넣지 않아
 * (2026-11-30 시뮬레이터: 설정 맨 아래 AI 잠금 칸이 막대 뒤에 남음), 맨 아래 덩어리가 막대 뒤에 걸린다(1.6 "스크롤 끝의 아래 여백").
 * 막대가 자기 위 끝(창 기준)을 알려 주고, 각 탭의 스크롤이 "탭 바 위 끝 − 막대 위 끝"만큼 아래 여백을 더한다.
 */
import { useSyncExternalStore } from "react";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

let accessoryTop: number | null = null;
const listeners = new Set<() => void>();

/** 막대(보통 모양)의 위 끝, 창 기준 y. 막대가 없으면 null */
export function reportBottomAccessoryTop(top: number | null): void {
  if (accessoryTop === top) return;
  accessoryTop = top;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * 스크롤에 더할 아래 여백. 탭 화면 안의 아래 안전 영역이 탭 바가 차지하는 높이다 (plan-screen과 같은 판단).
 * 스크롤의 `contentInset.bottom`·`scrollIndicatorInsets.bottom`에 넣는다 (시스템 여백에 더해진다).
 */
export function useBottomAccessoryInset(): number {
  const top = useSyncExternalStore(subscribe, () => accessoryTop);
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  if (top === null) return 0;
  return Math.max(0, height - insets.bottom - top);
}
