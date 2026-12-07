import { useEffect, useState } from "react";
import {
  Dimensions,
  Keyboard,
  type KeyboardEvent,
  LayoutAnimation,
} from "react-native";

export type KeyboardOverlap = {
  /** 키보드가 올라와 있다 (아래 막대의 ③ 적용 부분을 숨긴다, design-v3 45.4) */
  visible: boolean;
  /** 키보드가 시트 아래 끝을 가리는 높이 (pt) */
  overlap: number;
};

/** 시트 아래 끝(= 화면 아래 끝)에서 키보드 위 끝까지 */
function overlapOf(keyboardTop: number): number {
  return Math.max(0, Dimensions.get("window").height - keyboardTop);
}

/**
 * 시트 아래에 붙은 막대가 키보드에 가리는 높이 (design-v3 45.4 "키보드가 올라오면 키보드 위에 붙는다").
 * 앱은 iPhone 세로만이라(app.json supportsTablet false) 시트(formSheet)의 아래 끝은 늘 화면 아래 끝이다.
 * 시트 안 뷰의 measureInWindow는 시트 위 끝 기준 값을 돌려줘 쓰지 않는다 (F3-26 시뮬레이터에서 확인).
 * 움직임은 키보드의 것(시간·곡선)을 따른다 (v2 1.10, 앱이 만드는 움직임이 아니다).
 */
export function useKeyboardOverlap(
  /** 막대가 그려져 있다 (대화 모양). 바뀌면 지금 키보드로 다시 잰다 */
  mounted: boolean,
): KeyboardOverlap {
  const [state, setState] = useState<KeyboardOverlap>({
    visible: false,
    overlap: 0,
  });

  useEffect(() => {
    if (!mounted) {
      setState({ visible: false, overlap: 0 });
      return;
    }
    function follow(event: KeyboardEvent) {
      if (event.duration > 0) {
        LayoutAnimation.configureNext({
          duration: event.duration,
          update: {
            duration: event.duration,
            type:
              event.easing === "keyboard"
                ? LayoutAnimation.Types.keyboard
                : LayoutAnimation.Types.easeInEaseOut,
          },
        });
      }
    }
    function show(event: KeyboardEvent | null, keyboardTop: number) {
      const overlap = overlapOf(keyboardTop);
      setState((current) => {
        if (current.visible && current.overlap === overlap) return current;
        if (event !== null) follow(event);
        return { visible: true, overlap };
      });
    }
    // 키보드가 이미 올라온 채로 막대가 생기면 올라오는 이벤트가 오지 않는다
    const metrics = Keyboard.isVisible() ? Keyboard.metrics() : null;
    if (metrics != null) show(null, metrics.screenY);
    const subscriptions = [
      Keyboard.addListener("keyboardWillShow", (event) =>
        show(event, event.endCoordinates.screenY),
      ),
      Keyboard.addListener("keyboardWillChangeFrame", (event) => {
        if (event.endCoordinates.height > 0) {
          show(event, event.endCoordinates.screenY);
        }
      }),
      Keyboard.addListener("keyboardWillHide", (event) => {
        follow(event);
        setState({ visible: false, overlap: 0 });
      }),
      // 첫 문장 입력칸이 대화 모양으로 바뀌며 사라질 때는 키보드가 내려가기 시작한 뒤에 막대가 생긴다: 내려가는 이벤트(Will)는
      // 지나갔고 Keyboard.isVisible()은 아직 참이라 막대가 키보드 높이에 떠 있었다 (F3-26 큰 글자 되묻기, 2026-12-07 캡처).
      // 다 내려간 이벤트로 한 번 더 맞춘다
      Keyboard.addListener("keyboardDidHide", () => {
        setState((current) =>
          current.visible ? { visible: false, overlap: 0 } : current,
        );
      }),
    ];
    return () => {
      for (const subscription of subscriptions) subscription.remove();
    };
  }, [mounted]);

  return state;
}
