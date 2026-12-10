import { StyleSheet, Text, View } from "react-native";
import { font, fontWeight, size } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "./fade-pressable";

type TextButtonProps = {
  label: string;
  onPress: () => void;
  /** 그 자리의 글자 스타일. 기본은 subheadline 600 (docs/design-v2.md 1.7 "글자 버튼") */
  textStyle?: "subheadline" | "footnote" | "body";
  /** 굵기: 기본 600. 상시 재고의 해제처럼 보통 굵기인 자리(5.4)만 false */
  semibold?: boolean;
  /** VoiceOver 이름. 기본은 보이는 글자 (이름은 보이는 글자로 시작한다, 1.14) */
  accessibilityLabel?: string;
  /** VoiceOver 힌트 (앱 안 쿠팡 화면을 여는 글자 버튼, design-v3 55.2) */
  accessibilityHint?: string;
  /** 누를 수 없음: 글자 inkDisabled (1.7) */
  disabled?: boolean;
  /** 글자 색: 기본 accent. 되돌릴 수 없는 동작(휴지통의 완전히 삭제, design-v3 36.4)만 danger */
  tone?: "accent" | "danger";
  /** 폭을 이 글자에 맞춘다. 처리 중 글자("해제 중…")로 바뀌어도 폭이 흔들리지 않게 (5.4) */
  widthOf?: string;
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
  semibold = true,
  accessibilityLabel,
  accessibilityHint,
  disabled = false,
  tone = "accent",
  widthOf,
  verticalHitSlop,
}: TextButtonProps) {
  const colors = useColors();
  const textStyles = [
    font[textStyle],
    {
      fontWeight: semibold ? fontWeight.semibold : fontWeight.regular,
      color: disabled ? colors.inkDisabled : colors[tone],
    },
  ];
  return (
    <FadePressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={
        verticalHitSlop === undefined
          ? undefined
          : { top: verticalHitSlop, bottom: verticalHitSlop }
      }
      style={verticalHitSlop === undefined ? styles.button : styles.inline}
    >
      {widthOf === undefined ? (
        <Text lineBreakStrategyIOS="hangul-word" style={textStyles}>
          {label}
        </Text>
      ) : (
        <View>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[textStyles, styles.reserved]}
            aria-hidden
          >
            {widthOf}
          </Text>
          <View style={styles.centered}>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={textStyles}
              numberOfLines={1}
            >
              {label}
            </Text>
          </View>
        </View>
      )}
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
  reserved: { opacity: 0 },
  centered: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  inline: {
    minWidth: size.hit,
    alignItems: "center",
    justifyContent: "center",
  },
});
