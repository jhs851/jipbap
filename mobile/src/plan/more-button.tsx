import { StyleSheet } from "react-native";
import { font, size } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";
import { SfSymbol } from "../ui/sf-symbol";

type MoreButtonProps = {
  /** `점심 바꾸기` */
  label: string;
  onPress: () => void;
  /** 다른 저장이 진행 중이면 누를 수 없는 모양 (2.7 "한 번에 하나") */
  disabled: boolean;
};

/**
 * 끼니 칸의 "…" 단추 모양 (docs/design-v2.md 1.7, 2.6): 지름 32 동그라미, 바탕 surfaceMuted, ellipsis 17 ink, 누르는 영역 44.
 * 시스템 메뉴(@expo/ui)가 없는 빌드에서 쓰는 대신 그리기다 (meal-menu.tsx).
 */
export function MoreButton({ label, onPress, disabled }: MoreButtonProps) {
  const colors = useColors();
  const slop = (size.hit - size.moreButton) / 2;
  return (
    <FadePressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={slop}
      style={[styles.circle, { backgroundColor: colors.surfaceMuted }]}
    >
      <SfSymbol
        name="ellipsis"
        size={font.body.fontSize}
        color={disabled ? colors.inkDisabled : colors.ink}
      />
    </FadePressable>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: size.moreButton,
    height: size.moreButton,
    borderRadius: size.moreButton / 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
