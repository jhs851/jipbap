import { Button, Host, Image, Menu } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  background,
  disabled as disabledModifier,
  frame,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import type { ComponentProps } from "react";
import { font, size } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { nativeAvailability } from "../ui/native-availability";
import { showOptionsSheet } from "../ui/show-options-sheet";
import { MoreButton } from "./more-button";

export type MealMenuItem = {
  label: string;
  icon: NonNullable<ComponentProps<typeof Button>["systemImage"]>;
  onPress: () => void;
};

type MealMenuProps = {
  /** VoiceOver 이름 `점심 바꾸기` (2.6) */
  label: string;
  items: readonly MealMenuItem[];
  disabled: boolean;
};

/**
 * 끼니 칸의 "…" 메뉴 (docs/design-v2.md 1.12, 2.6): 누르면 바로 펼쳐지는 iOS 메뉴. 항목마다 글자와 SF Symbols.
 * 시스템 메뉴는 @expo/ui의 SwiftUI Menu로 그린다. 그 네이티브 부분이 없는 빌드(새 빌드 전)와 테스트에서는
 * "…" 단추를 누르면 iOS 동작 시트로 같은 항목을 보인다.
 */
export function MealMenu({ label, items, disabled }: MealMenuProps) {
  const colors = useColors();

  if (!nativeAvailability.expoUi) {
    return (
      <MoreButton
        label={label}
        disabled={disabled}
        onPress={() =>
          showOptionsSheet(
            items.map((item) => item.label),
            (index) => items[index]?.onPress(),
          )
        }
      />
    );
  }

  const slop = (size.hit - size.moreButton) / 2;
  return (
    <Host matchContents>
      <Menu
        label={
          <Image
            systemName="ellipsis"
            size={font.body.fontSize}
            color={disabled ? colors.inkDisabled : colors.ink}
            modifiers={[
              frame({ width: size.moreButton, height: size.moreButton }),
              background(colors.surfaceMuted, shapes.circle()),
              padding({
                top: slop,
                bottom: slop,
                leading: slop,
                trailing: slop,
              }),
            ]}
          />
        }
        modifiers={[accessibilityLabel(label), disabledModifier(disabled)]}
      >
        {items.map((item) => (
          <Button
            key={item.label}
            label={item.label}
            systemImage={item.icon}
            onPress={item.onPress}
          />
        ))}
      </Menu>
    </Host>
  );
}
