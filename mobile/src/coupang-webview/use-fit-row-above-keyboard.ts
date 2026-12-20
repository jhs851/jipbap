import { type RefObject, useEffect, useRef } from "react";
import {
  type HostInstance,
  Keyboard,
  type ScrollViewInstance,
} from "react-native";
import { space } from "../theme/tokens";
import { useReduceMotion } from "../ui/use-reduce-motion";
import { windowBox } from "../ui/window-box";

/** 품목 줄이 부르는 것: 초점이 갈 때·떠날 때·줄의 자리나 높이가 바뀔 때 */
export type KeyboardRowFit = {
  onRowFocus: (row: RefObject<HostInstance | null>) => void;
  onRowBlur: (row: RefObject<HostInstance | null>) => void;
  onRowLayout: (row: RefObject<HostInstance | null>) => void;
};

/**
 * 줄의 아래 끝을 완료 막대 위 끝에서 8 위에 맞추려면 더 내릴 만큼 (0이면 이미 그 위라 움직이지 않는다).
 * 줄이 그 자리보다 길어도 아래 끝을 맞춘다 — 이름 윗부분이 머리 밑으로 들어가는 것을 받아들인다(54.12).
 */
export function rowScrollDeltaOf(
  rowBottom: number,
  keyboardTop: number,
): number {
  return Math.max(0, rowBottom - (keyboardTop - space.xs));
}

/**
 * 담기 확인의 키보드 스크롤 (design-v3 54.5 "키보드 위에 맞추는 것은 칸이 아니라 줄의 아래 끝이다").
 * 맞추는 때: 칸에 초점이 갈 때(키보드가 아직 없으면 키보드가 다 올라온 뒤), 초점이 있는 동안 그 줄의 높이가 바뀔 때
 * (오류 줄이 생김·없어짐). 줄의 아래 끝(오류 줄 + 줄 안쪽 아래 12)이 완료 막대 위 8보다 아래일 때만 그만큼 올린다.
 * 키보드의 위 끝(Keyboard.metrics의 screenY)은 완료 막대(입력 칸 위 막대)의 위 끝이다(recipes/use-reveal-refill.ts와 같음).
 */
export function useFitRowAboveKeyboard(
  scrollRef: RefObject<ScrollViewInstance | null>,
): KeyboardRowFit {
  const reduceMotion = useReduceMotion();
  const focused = useRef<RefObject<HostInstance | null> | null>(null);
  const motion = useRef(reduceMotion);
  motion.current = reduceMotion;

  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", () => {
      const row = focused.current;
      if (row !== null) void alignRow(scrollRef, row, motion.current);
    });
    return () => shown.remove();
  }, [scrollRef]);

  function fitSoon(row: RefObject<HostInstance | null>) {
    requestAnimationFrame(() => {
      if (focused.current === row)
        void alignRow(scrollRef, row, motion.current);
    });
  }

  return {
    onRowFocus: (row) => {
      focused.current = row;
      fitSoon(row);
    },
    onRowBlur: (row) => {
      if (focused.current === row) focused.current = null;
    },
    onRowLayout: (row) => {
      if (focused.current === row) fitSoon(row);
    },
  };
}

async function alignRow(
  scrollRef: RefObject<ScrollViewInstance | null>,
  rowRef: RefObject<HostInstance | null>,
  reduceMotion: boolean,
) {
  const scroll = scrollRef.current;
  const content = scroll?.getInnerViewRef() ?? null;
  const row = rowRef.current;
  // 키보드가 아직 없으면 keyboardDidShow에서 다시 맞춘다
  const keyboardTop = Keyboard.isVisible() ? Keyboard.metrics()?.screenY : null;
  if (scroll === null || content === null || row === null) return;
  if (keyboardTop === null || keyboardTop === undefined) return;
  const [frame, inner, box] = await Promise.all([
    windowBox(scroll),
    windowBox(content),
    windowBox(row),
  ]);
  const delta = rowScrollDeltaOf(box.y + box.height, keyboardTop);
  if (delta === 0) return;
  // 내용의 위 끝은 창에서 (스크롤 틀 위 끝 − 지금 y)에 있다
  const current = frame.y - inner.y;
  scroll.scrollTo({ y: current + delta, animated: !reduceMotion });
}
