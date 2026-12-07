import { Keyboard } from "react-native";

/** 키보드가 내려가는 움직임(약 0.25초)보다 넉넉히 */
const KEYBOARD_HIDE_WAIT_MS = 600;

/**
 * 키보드가 떠 있으면 다 내려간 뒤에, 아니면 바로 부른다. 내려간 소식이 오지 않아도 잠시 뒤에는 부른다.
 * 입력이 거절됐을 때 키보드를 먼저 내리고 맨 위 오류 칸으로 스크롤하는 순서에 쓴다 (design-v3 34.3, 48.3).
 */
export function afterKeyboardHidden(run: () => void) {
  if (!Keyboard.isVisible()) {
    run();
    return;
  }
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    subscription.remove();
    clearTimeout(timer);
    run();
  };
  const subscription = Keyboard.addListener("keyboardDidHide", once);
  const timer = setTimeout(once, KEYBOARD_HIDE_WAIT_MS);
}
