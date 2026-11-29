import { useEffect, useRef } from "react";
import { Animated, type DimensionValue } from "react-native";
import { duration, opacity } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { useReduceMotion } from "./use-reduce-motion";

type SkeletonBlockProps = {
  width: DimensionValue;
  height: number;
  borderRadius?: number;
};

/**
 * 로딩 뼈대 한 덩어리 (docs/design-v2.md 1.11): 실제 내용과 같은 크기의 surfaceMuted 덩어리.
 * 투명도가 1.2초 주기로 1 → 0.5 → 1. "동작 줄이기"면 1로 멈춘다.
 */
export function SkeletonBlock({
  width,
  height,
  borderRadius = 0,
}: SkeletonBlockProps) {
  const colors = useColors();
  const reduceMotion = useReduceMotion();
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduceMotion) {
      pulse.setValue(1);
      return;
    }
    const half = duration.skeletonCycle / 2;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: opacity.skeletonMin,
          duration: half,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: half,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, pulse]);

  return (
    <Animated.View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{
        width,
        height,
        borderRadius,
        backgroundColor: colors.surfaceMuted,
        opacity: pulse,
      }}
    />
  );
}
