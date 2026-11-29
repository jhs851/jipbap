import { StyleSheet, Text } from "react-native";
import { font, fontWeight, size } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "./fade-pressable";

type TextButtonProps = {
  label: string;
  onPress: () => void;
  /** 그 자리의 글자 스타일. 기본은 subheadline 600 (docs/design-v2.md 1.7 "글자 버튼") */
  textStyle?: "subheadline" | "footnote";
  /**
   * 줄 높이가 44보다 낮은 자리(주 상태 줄 32 등)에서 줄을 늘리지 않고 누르는 영역만 44로 넓힐 때 쓴다.
   * 값은 (44 − 그 자리 높이) ÷ 2.
   */
  verticalHitSlop?: number;
};

/** 글자 버튼: 바탕·테두리 없음, 글자 accent, 누르는 영역 44 (1.7). */
export function TextButton({
  label,
  onPress,
  textStyle = "subheadline",
  verticalHitSlop,
}: TextButtonProps) {
  const colors = useColors();
  return (
    <FadePressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={
        verticalHitSlop === undefined
          ? undefined
          : { top: verticalHitSlop, bottom: verticalHitSlop }
      }
      style={verticalHitSlop === undefined ? styles.button : styles.inline}
    >
      <Text
        style={[
          font[textStyle],
          { fontWeight: fontWeight.semibold, color: colors.accent },
        ]}
      >
        {label}
      </Text>
    </FadePressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: size.hit,
    minWidth: size.hit,
    alignItems: "center",
    justifyContent: "center",
  },
  inline: {
    minWidth: size.hit,
    alignItems: "center",
    justifyContent: "center",
  },
});
