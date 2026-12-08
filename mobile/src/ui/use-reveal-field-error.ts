import { type RefObject, useRef } from "react";
import {
  type HostInstance,
  type ScrollViewInstance,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomAccessoryInset } from "../navigation/bottom-accessory-inset";
import { afterKeyboardHidden } from "./after-keyboard-hidden";
import type { FieldErrorFocusRequest } from "./form-field-error";

type Box = { y: number; height: number };

function windowBox(view: HostInstance): Promise<Box> {
  return new Promise((resolve) => {
    view.measureInWindow((_x, y, _width, height) => resolve({ y, height }));
  });
}

type RevealFieldErrorOptions<Field extends string> = {
  scrollRef: RefObject<ScrollViewInstance | null>;
  /** 보이는 영역 위 끝(창 기준 y): 머리 막대 아래 끝. 맨 위의 스크롤 y는 이 값의 음수 */
  visibleTop: number;
  /** 칸의 위 끝(칸 이름 줄)으로 잴 뷰. 칸마다 fieldRef(field)로 붙인다 */
  fieldViews: RefObject<Map<Field, HostInstance>>;
};

/**
 * 입력이 거절돼 맨 위 오류 칸으로 가는 스크롤 (design-v3 48.3 `invalid_input` "스크롤 자리", 49.3).
 * 키보드가 다 내려간 뒤, 그 칸의 위 끝(칸 이름 줄)을 머리 막대 바로 아래에 둔다. 칸 높이는 설명 줄·글자 배율로 바뀌므로
 * 오류 줄에서 고정 높이를 빼 어림하지 않고 칸을 직접 잰다. 목표는 맨 위와 "내용 끝이 보이는 영역 아래 끝에 닿는 자리" 사이로
 * 잘라 내용 끝을 넘어 올리지 않는다(useRevealNoticeOn의 아래쪽 제한과 같다). 그 뒤 VoiceOver 포커스를 오류 줄로.
 * 스크롤은 ReadableScroll의 scrollToOverflowEnabled를 켜야 맨 위(음수 y)에서 잘리지 않는다.
 */
export function useRevealFieldError<Field extends string>({
  scrollRef,
  visibleTop,
  fieldViews,
}: RevealFieldErrorOptions<Field>) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const visibleBottom = height - insets.bottom - useBottomAccessoryInset();
  const latest = useRef({ visibleTop, visibleBottom });
  latest.current = { visibleTop, visibleBottom };

  return (field: Field, { view, focus }: FieldErrorFocusRequest) => {
    afterKeyboardHidden(() => {
      const scroll = scrollRef.current;
      const content = scroll?.getInnerViewRef() ?? null;
      if (scroll === null || content === null) {
        focus();
        return;
      }
      // 칸을 붙이지 않은 곳이면 오류 줄 위 끝을 쓴다 (칸 이름이 가릴 수 있다. 칸마다 붙인다)
      const anchor = fieldViews.current.get(field) ?? view;
      void Promise.all([
        windowBox(scroll),
        windowBox(content),
        windowBox(anchor),
      ]).then(([frame, inner, box]) => {
        const current = latest.current;
        // 내용의 위 끝은 창에서 (스크롤 틀 위 끝 − 지금 y)에 있다
        const offset = frame.y - inner.y;
        const top = -current.visibleTop;
        const end = frame.y + inner.height - current.visibleBottom;
        const target = offset + box.y - current.visibleTop;
        scroll.scrollTo({
          y: Math.max(top, Math.min(target, end)),
          animated: true,
        });
        focus();
      });
    });
  };
}
