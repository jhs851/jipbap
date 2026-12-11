import { useHeaderHeight } from "expo-router/react-navigation";
import { type RefObject, useEffect, useRef } from "react";
import {
  type HostInstance,
  Keyboard,
  type ScrollViewInstance,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomAccessoryInset } from "../navigation/bottom-accessory-inset";
import { space } from "../theme/tokens";
import { afterKeyboardHidden } from "../ui/after-keyboard-hidden";
import { useReduceMotion } from "../ui/use-reduce-motion";
import type { RefillResult } from "./use-nutrition-calc";

type Box = { y: number; height: number };

function windowBox(view: HostInstance): Promise<Box> {
  return new Promise((resolve) => {
    view.measureInWindow((_x, y, _width, height) => resolve({ y, height }));
  });
}

type Edges = {
  /** 내비게이션 막대 아래 끝 (창 기준 y) */
  headerBottom: number;
  /** 스크롤 내용을 덮는 아래 막대(탭 바·대화 막대 중 가장 위)의 위 끝 (창 기준 y) */
  barTop: number;
  reduceMotion: boolean;
};

/**
 * 분량을 채워 저절로 돈 계산의 결과 줄이 보이게 하는 스크롤 (design-v3 58.7-5 4번 "결과 줄이 보이게 하는 스크롤").
 * 결과 줄이 나타나거나 바뀌면 키보드가 다 내려간 뒤 결과 줄을 재서:
 * 1. 아래 끝이 보이는 아래 끝(아래 막대 위 끝 − 8, 키보드가 떠 있으면 그 완료 막대 위 끝 − 8)보다 아래면 그만큼만 올린다.
 * 2. 그러면 위 끝이 보이는 위 끝(내비게이션 막대 아래 끝 + 8)을 넘어가면(결과 줄이 화면보다 길 때) 위 끝을 거기에 맞춘다.
 * 3. 이미 다 보이면 움직이지 않는다. 다른 묶음으로 옮기지 않는다.
 * 키보드가 내려가거나 위 영양 묶음에 결과 줄이 더해져 내용이 움직여도, 잰 뒤의 자리가 이 규칙대로다.
 * 아래 막대 높이는 스크롤 아래 여백(ReadableScroll의 대화 막대 contentInset과 시스템의 탭 바 여백)에 이미 들어 있다.
 */
export function useRevealRefill({
  result,
  scrollRef,
  noticeRef,
}: {
  result: RefillResult | null;
  scrollRef: RefObject<ScrollViewInstance | null>;
  noticeRef: RefObject<HostInstance | null>;
}) {
  const headerBottom = useHeaderHeight();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const barTop = height - insets.bottom - useBottomAccessoryInset();
  const reduceMotion = useReduceMotion();
  const latest = useRef<Edges>({ headerBottom, barTop, reduceMotion });
  latest.current = { headerBottom, barTop, reduceMotion };

  useEffect(() => {
    if (result === null || result.kind === "pending") return;
    let cancelled = false;
    afterKeyboardHidden(() => {
      requestAnimationFrame(() => {
        if (!cancelled) void reveal(scrollRef, noticeRef, latest.current);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [result, scrollRef, noticeRef]);
}

async function reveal(
  scrollRef: RefObject<ScrollViewInstance | null>,
  noticeRef: RefObject<HostInstance | null>,
  edges: Edges,
) {
  const scroll = scrollRef.current;
  const content = scroll?.getInnerViewRef() ?? null;
  const notice = noticeRef.current;
  if (scroll === null || content === null || notice === null) return;
  const [frame, inner, box] = await Promise.all([
    windowBox(scroll),
    windowBox(content),
    windowBox(notice),
  ]);
  // 키보드가 떠 있으면(다른 칸에 커서) 그 위 완료 막대의 위 끝이 아래 끝이다
  const keyboardTop = Keyboard.isVisible()
    ? (Keyboard.metrics()?.screenY ?? edges.barTop)
    : edges.barTop;
  const visibleBottom = Math.min(edges.barTop, keyboardTop) - space.xs;
  const visibleTop = edges.headerBottom + space.xs;
  const top = box.y;
  const bottom = box.y + box.height;
  let delta = 0;
  if (bottom > visibleBottom) delta = bottom - visibleBottom;
  if (top - delta < visibleTop) delta = top - visibleTop;
  if (delta === 0) return;
  // 내용의 위 끝은 창에서 (스크롤 틀 위 끝 − 지금 y)에 있다
  const current = frame.y - inner.y;
  scroll.scrollTo({ y: current + delta, animated: !edges.reduceMotion });
}
