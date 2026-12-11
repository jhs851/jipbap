import { type RefObject, useEffect, useRef } from "react";
import { Keyboard } from "react-native";
import { timeout } from "../theme/tokens";

type Waiting = {
  lineKey: string;
  timer: ReturnType<typeof setTimeout>;
  keyboard: { remove: () => void };
};

/** 기다림을 버리고 기다리던 줄을 준다. 기다리지 않았으면 null */
function stopWaiting(waiting: RefObject<Waiting | null>): string | null {
  const current = waiting.current;
  if (current === null) return null;
  clearTimeout(current.timer);
  current.keyboard.remove();
  waiting.current = null;
  return current.lineKey;
}

/**
 * 분량 칸에 커서가 없을 때 +1큰술·+1작은술로 채우는 입력이 끝났는지 (design-v3 58.7-5 4번 (나)).
 * 그 줄의 숟가락 단추를 마지막으로 누른 뒤 timeout.amountSettle 동안 더 누르지 않으면 끝난 것이다 (다시 누르면 처음부터 잰다).
 * - 기다리는 동안 그 분량 칸을 누르면 기다림을 버린다 (칸에서 나올 때 (가)로 계산한다).
 * - 기다리는 동안 다른 입력 칸에 커서가 가면(키보드가 올라옴) 그때 끝난 것으로 보고 바로 부른다.
 * - 재료로 계산·저장·폼을 떠남은 기다림을 버린다 (cancel, 화면을 떠나면 저절로).
 * 기다리는 동안 화면에 따로 표시하지 않는다.
 */
export function useAmountSettle(onSettle: (lineKey: string) => void) {
  const waiting = useRef<Waiting | null>(null);
  const latestSettle = useRef(onSettle);
  latestSettle.current = onSettle;

  const stop = () => stopWaiting(waiting);

  function settle() {
    const lineKey = stop();
    if (lineKey !== null) latestSettle.current(lineKey);
  }

  // 폼을 떠나면 기다림을 버린다
  useEffect(() => () => void stopWaiting(waiting), []);

  return {
    /** 칸 밖에서 숟가락 단추를 누름. 다른 줄을 기다리던 중이면 그 줄은 여기서 끝난 것으로 본다 */
    spoonPressed(lineKey: string) {
      if (waiting.current !== null && waiting.current.lineKey !== lineKey) {
        settle();
      }
      stop();
      waiting.current = {
        lineKey,
        timer: setTimeout(settle, timeout.amountSettle),
        // 분량 칸을 누르면 누르는 순간(onPressIn) 기다림이 먼저 버려져 여기에 오지 않는다
        keyboard: Keyboard.addListener("keyboardWillShow", settle),
      };
    },
    /** 그 줄의 분량 칸을 누름: (가)로 넘어간다 */
    amountPressed(lineKey: string) {
      if (waiting.current?.lineKey === lineKey) stop();
    },
    cancel() {
      stop();
    },
  };
}
