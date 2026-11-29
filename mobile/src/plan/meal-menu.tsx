import { Button, Host, Image, Menu, Section, Toggle } from "@expo/ui/swift-ui";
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
  /**
   * 여럿 가운데 하나를 고르는 항목이면 지금 골라졌는지 (평가 12.2: 시스템 메뉴의 켜짐 상태 ✓).
   * 없으면 보통 항목이다.
   */
  checked?: boolean;
};

/** 메뉴 안 구획. 제목이 있으면 시스템 메뉴가 구획 위에 작게 적는다 (12.2 "먹은 뒤 평가") */
export type MealMenuSection = {
  title?: string;
  items: readonly MealMenuItem[];
};

type MealMenuProps = {
  /** VoiceOver 이름 `점심 바꾸기` (2.6) */
  label: string;
  sections: readonly MealMenuSection[];
  disabled: boolean;
};

/**
 * 끼니 칸의 "…" 메뉴 (docs/design-v2.md 1.12, 2.6): 누르면 바로 펼쳐지는 iOS 메뉴. 항목마다 글자와 SF Symbols.
 * 시스템 메뉴는 @expo/ui의 SwiftUI Menu로 그린다. 그 네이티브 부분이 없는 빌드(새 빌드 전)와 테스트에서는
 * "…" 단추를 누르면 iOS 동작 시트로 같은 항목을 보인다 (구획 제목과 켜짐 표시는 동작 시트에 없어 항목만 차례로).
 */
export function MealMenu({ label, sections, disabled }: MealMenuProps) {
  const colors = useColors();

  if (!nativeAvailability.expoUi) {
    const items = sections.flatMap((section) => section.items);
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
        {sections.map((section, index) => (
          <Section key={section.title ?? index} title={section.title}>
            {section.items.map((item) =>
              item.checked === undefined ? (
                <Button
                  key={item.label}
                  label={item.label}
                  systemImage={item.icon}
                  onPress={item.onPress}
                />
              ) : (
                <Toggle
                  key={item.label}
                  label={item.label}
                  systemImage={item.icon}
                  isOn={item.checked}
                  onIsOnChange={item.onPress}
                />
              ),
            )}
          </Section>
        ))}
      </Menu>
    </Host>
  );
}
