import { Button, Host, Image, Menu } from "@expo/ui/swift-ui";
import { accessibilityLabel, frame } from "@expo/ui/swift-ui/modifiers";
import { StyleSheet } from "react-native";
import { size } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";
import { nativeAvailability } from "../ui/native-availability";
import { SfSymbol } from "../ui/sf-symbol";
import { showOptionsSheet } from "../ui/show-options-sheet";
import { COUPANG_SAVE_TEXT } from "./coupang-save-text";

type CoupangSaveMenuProps = {
  /** **1개의 양 고치기**가 있는지: 같은 상품이고 단위가 있는 품목만 (55.14-3) */
  fix: boolean;
  onFix: () => void;
  onRemove: () => void;
};

/**
 * 저장 막대의 "…" 단추와 메뉴 (design-v3 55.14-3): SF `ellipsis.circle` 22 `accent`, 누르는 영역 44 × 44,
 * VoiceOver "저장한 상품 메뉴". 항목은 **1개의 양 고치기** `pencil` · **저장한 상품 지우기** `trash`(파괴 동작 모양), 메뉴 제목 없음.
 * 시스템 메뉴(@expo/ui)가 없는 빌드와 테스트에서는 iOS 동작 시트로 같은 항목을 보인다 (끼니 메뉴 meal-menu.tsx와 같음).
 */
export function CoupangSaveMenu({
  fix,
  onFix,
  onRemove,
}: CoupangSaveMenuProps) {
  const colors = useColors();

  if (!nativeAvailability.expoUi) {
    const items = [
      ...(fix ? [{ label: COUPANG_SAVE_TEXT.fixAmount, onPress: onFix }] : []),
      { label: COUPANG_SAVE_TEXT.remove, onPress: onRemove },
    ];
    return (
      <FadePressable
        accessibilityRole="button"
        accessibilityLabel={COUPANG_SAVE_TEXT.menu}
        onPress={() =>
          showOptionsSheet(
            items.map((item) => item.label),
            (index) => items[index]?.onPress(),
            items.length - 1,
          )
        }
        style={styles.hit}
      >
        <SfSymbol
          name="ellipsis.circle"
          size={size.iconMenu}
          color={colors.accent}
        />
      </FadePressable>
    );
  }

  return (
    <Host matchContents>
      <Menu
        label={
          <Image
            systemName="ellipsis.circle"
            size={size.iconMenu}
            color={colors.accent}
            modifiers={[frame({ width: size.hit, height: size.hit })]}
          />
        }
        modifiers={[accessibilityLabel(COUPANG_SAVE_TEXT.menu)]}
      >
        {fix && (
          <Button
            label={COUPANG_SAVE_TEXT.fixAmount}
            systemImage="pencil"
            onPress={onFix}
          />
        )}
        {/* biome-ignore lint/a11y/useValidAriaRole: SwiftUI Button의 역할(파괴 동작 모양)이고 ARIA role이 아니다 */}
        <Button
          label={COUPANG_SAVE_TEXT.remove}
          systemImage="trash"
          role="destructive"
          onPress={onRemove}
        />
      </Menu>
    </Host>
  );
}

const styles = StyleSheet.create({
  hit: {
    width: size.hit,
    height: size.hit,
    alignItems: "center",
    justifyContent: "center",
  },
});
