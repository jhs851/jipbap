import { StyleSheet } from "react-native";
import { font, size } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";
import { SfSymbol } from "../ui/sf-symbol";

type MoreButtonProps = {
  /** `점심 바꾸기` */
  label: string;
  onPress?: () => void;
};

/**
 * 끼니 칸의 "…" 단추 (docs/design-v2.md 1.7, 2.6): 지름 32 동그라미, 바탕 surfaceMuted, ellipsis 17 ink, 누르는 영역 44.
 * 메뉴(교체, 외식, 스킵)는 F2-05·F2-06에서 단다.
 */
export function MoreButton({ label, onPress }: MoreButtonProps) {
  const colors = useColors();
  const slop = (size.hit - size.moreButton) / 2;
  return (
    <FadePressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={slop}
      style={[styles.circle, { backgroundColor: colors.surfaceMuted }]}
    >
      <SfSymbol name="ellipsis" size={font.body.fontSize} color={colors.ink} />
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
