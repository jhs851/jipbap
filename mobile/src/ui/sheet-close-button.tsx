import { router } from "expo-router";
import { StyleSheet } from "react-native";
import { size } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "./fade-pressable";
import { SfSymbol } from "./sf-symbol";

/** 시트 머리 오른쪽 닫기 단추 (v2 2.8 교체 시트, design-v3 38.4 남은 끼니 시트). 저장하는 동안에는 누를 수 없다 (v2 1.12) */
export function SheetCloseButton({ disabled }: { disabled: boolean }) {
  const colors = useColors();
  return (
    <FadePressable
      accessibilityRole="button"
      accessibilityLabel="닫기"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => router.back()}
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
