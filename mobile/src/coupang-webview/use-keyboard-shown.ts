import { useEffect, useState } from "react";
import { Keyboard } from "react-native";

/**
 * 키보드가 올라와 있는지 (저장 1개의 양 입력 판이 최대 높이 한도를 풀 때, design-v3 55.14-3).
 * 움직임은 붙이지 않는다 — 판 높이는 바로 바뀐다(55.3).
 */
export function useKeyboardShown(): boolean {
  const [shown, setShown] = useState(Keyboard.isVisible());

  useEffect(() => {
    const subscriptions = [
      Keyboard.addListener("keyboardWillShow", () => setShown(true)),
      Keyboard.addListener("keyboardWillHide", () => setShown(false)),
      Keyboard.addListener("keyboardDidHide", () => setShown(false)),
    ];
    return () => {
      for (const subscription of subscriptions) subscription.remove();
    };
  }, []);

  return shown;
}
