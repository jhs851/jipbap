import { type ReactNode, type Ref, useRef } from "react";
import {
  Animated,
  type HostInstance,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { duration, opacity } from "../theme/tokens";
import { useReduceMotion } from "./use-reduce-motion";

type FadePressableProps = Omit<PressableProps, "style" | "children"> & {
  /** 보이는 부분(바탕, 모서리, 안쪽 여백)의 스타일 */
  style?: StyleProp<ViewStyle>;
  /** 누르는 영역 자체의 배치 (예: 같은 폭 칸으로 나눌 때 flex: 1) */
  containerStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
  /** 누르는 영역 (VoiceOver 포커스를 옮길 때) */
  ref?: Ref<HostInstance>;
};

/**
 * 누르는 동안 투명도가 1 → 0.7로 바뀌는 버튼 바탕 (docs/design-v2.md 1.7 "누름 표시").
 * 바뀌는 데 100ms이고 "동작 줄이기"면 바로 바뀐다 (1.14).
 */
export function FadePressable({
  style,
  containerStyle,
  children,
  onPressIn,
  onPressOut,
  ...pressableProps
}: FadePressableProps) {
  const reduceMotion = useReduceMotion();
  const fade = useRef(new Animated.Value(1)).current;

  function fadeTo(value: number) {
    Animated.timing(fade, {
      toValue: value,
      duration: reduceMotion ? 0 : duration.press,
      useNativeDriver: true,
    }).start();
  }

  return (
    <Pressable
      {...pressableProps}
      style={containerStyle}
      onPressIn={(event) => {
        fadeTo(opacity.pressed);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        fadeTo(1);
        onPressOut?.(event);
      }}
    >
      <Animated.View style={[style, { opacity: fade }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}
