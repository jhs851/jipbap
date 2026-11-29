import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/** 아이폰 설정의 "동작 줄이기". 켜면 앱이 만드는 움직임을 끈다 (docs/design-v2.md 1.14). */
export function useReduceMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (alive) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduceMotion,
    );
    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}
