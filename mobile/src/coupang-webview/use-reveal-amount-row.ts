import { type RefObject, useEffect, useRef } from "react";
import {
  type HostInstance,
  Keyboard,
  type ScrollViewInstance,
} from "react-native";
import { useReduceMotion } from "../ui/use-reduce-motion";
import { windowBox } from "../ui/window-box";

/**
 * 맞출 것의 아래 끝을 스크롤 영역 아래 끝 안에 넣으려면 더 내릴 만큼 (0이면 이미 보여 움직이지 않는다).
 * 맞출 것이 스크롤 영역보다 길어도 아래 끝을 맞춘다 — 제목·라벨이 위로 들어가는 것을 받아들인다(55.8).
 */
export function revealDeltaOf(targetBottom: number, frameBottom: number) {
  return Math.max(0, targetBottom - frameBottom);
}

/**
 * 저장 1개의 양 입력 판의 스크롤 영역 맞추기 (design-v3 55.8 "키보드가 올라온 AX5·Duo 접은 화면", BUG-RA-5).
 * 열릴 때(스크롤 영역의 첫 자리)·키보드가 다 올라온 뒤·스크롤 영역 높이가 바뀔 때·오류 줄이 생기거나 없어질 때,
 * 입력 줄(오류 줄이 있으면 오류 줄)의 아래 끝이 스크롤 영역 아래 끝보다 아래면 그만큼만 내린다.
 * 내용이 늘 들어가는 기본 글자 크기에서는 움직이지 않는다.
 */
export function useRevealAmountRow({
  scrollRef,
  targetRef,
  error,
}: {
  scrollRef: RefObject<ScrollViewInstance | null>;
  /** 입력 줄, 오류 줄이 있으면 오류 줄 */
  targetRef: RefObject<HostInstance | null>;
  error: string | null;
}): { onScrollLayout: () => void } {
  const reduceMotion = useReduceMotion();
  const motion = useRef(reduceMotion);
  motion.current = reduceMotion;

  function revealSoon() {
    requestAnimationFrame(() => {
      void reveal(scrollRef, targetRef, motion.current);
    });
  }
  const revealLatest = useRef(revealSoon);
  revealLatest.current = revealSoon;

  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", () =>
      revealLatest.current(),
    );
    return () => shown.remove();
  }, []);

  const hasError = error !== null;
  // 열릴 때와 오류 줄이 생기거나 없어질 때 (자리가 아직 없으면 onScrollLayout이 다시 맞춘다)
  // biome-ignore lint/correctness/useExhaustiveDependencies: 오류 줄이 있고 없음이 바뀔 때만 다시 맞춘다
  useEffect(() => {
    revealLatest.current();
  }, [hasError]);

  return { onScrollLayout: revealSoon };
}

async function reveal(
  scrollRef: RefObject<ScrollViewInstance | null>,
  targetRef: RefObject<HostInstance | null>,
  reduceMotion: boolean,
) {
  const scroll = scrollRef.current;
  const content = scroll?.getInnerViewRef() ?? null;
  const target = targetRef.current;
  if (scroll === null || content === null || target === null) return;
  const [frame, inner, box] = await Promise.all([
    windowBox(scroll),
    windowBox(content),
    windowBox(target),
  ]);
  const delta = revealDeltaOf(box.y + box.height, frame.y + frame.height);
  if (delta === 0) return;
  // 내용의 위 끝은 창에서 (스크롤 틀 위 끝 − 지금 y)에 있다
  const current = frame.y - inner.y;
  scroll.scrollTo({ y: current + delta, animated: !reduceMotion });
}
