import { router } from "expo-router";
import { StyleSheet } from "react-native";
import { size } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "./fade-pressable";
import { SfSymbol } from "./sf-symbol";

type SheetCloseButtonProps = {
  disabled: boolean;
  /** 누르면. 없으면 시트를 닫는다 (말로 시키기 시트가 ② 동의 내용일 때는 동의하지 않음, design-v3 47.3-2) */
  onPress?: () => void;
  /** VoiceOver 이름. 기본 "닫기" (쿠팡 로그인 판은 "로그인하지 않고 돌아가기", design-v3 54.11) */
  accessibilityLabel?: string;
};

/** 시트 머리 오른쪽 닫기 단추 (v2 2.8 교체 시트, design-v3 38.4 남은 끼니 시트). 저장하는 동안에는 누를 수 없다 (v2 1.12) */
export function SheetCloseButton({
  disabled,
  onPress = () => router.back(),
  accessibilityLabel = "닫기",
}: SheetCloseButtonProps) {
  const colors = useColors();
  return (
    <FadePressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={styles.close}
    >
      <SfSymbol
        name="xmark"
        size={size.iconButton}
        color={disabled ? colors.inkDisabled : colors.accent}
      />
    </FadePressable>
  );
}

const styles = StyleSheet.create({
  close: {
    width: size.hit,
    height: size.hit,
    alignItems: "center",
    justifyContent: "center",
  },
});
