import { type RefObject, useRef } from "react";
import type { LayoutChangeEvent, ScrollViewInstance } from "react-native";

type FlashHandlers = {
  onLayout: (event: LayoutChangeEvent) => void;
  onContentSizeChange: (width: number, height: number) => void;
};

/**
 * 판 안 스크롤이 넘치면 처음 한 번 스크롤 막대를 비춘다 (iOS `flashScrollIndicators`).
 * 담기 ③ 진행 판(design-v3 54.12)과 저장 1개의 양 입력 판(55.8 "스크롤 영역이 넘칠 때 알리기")이 쓴다.
 * 틀 높이와 내용 높이를 처음 둘 다 안 때 한 번만 본다 — 그 뒤 키보드·품목이 바뀌어도 다시 비추지 않는다.
 */
export function useFlashOnOverflow(
  scrollRef: RefObject<ScrollViewInstance | null>,
): FlashHandlers {
  const seen = useRef<{
    frame: number | null;
    content: number | null;
    done: boolean;
  }>({ frame: null, content: null, done: false });

  function check() {
    const { frame, content, done } = seen.current;
    if (done || frame === null || content === null) return;
    seen.current.done = true;
    // 반 점 아래 차이는 반올림 차이로 본다
    if (content > frame + 0.5) scrollRef.current?.flashScrollIndicators();
  }

  return {
    onLayout: (event) => {
      seen.current.frame = event.nativeEvent.layout.height;
      check();
    },
    onContentSizeChange: (_width, height) => {
      seen.current.content = height;
      check();
    },
  };
}
