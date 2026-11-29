import {
  Button,
  Host,
  HStack,
  Image,
  Menu,
  Spacer,
  Text as UiText,
} from "@expo/ui/swift-ui";
import {
  foregroundStyle,
  frame,
  padding,
  font as uiFont,
} from "@expo/ui/swift-ui/modifiers";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { nativeAvailability } from "./native-availability";
import { SfSymbol } from "./sf-symbol";
import { showOptionsSheet } from "./show-options-sheet";

export type SelectOption = {
  label: string;
  value: string;
  icon?: NonNullable<ComponentProps<typeof Button>["systemImage"]>;
};

type SelectRowProps = {
  /** 칸 왼쪽 라벨 */
  label: string;
  /** VoiceOver 이름. 기본은 라벨 (재료 묶음 안에서는 앞에 "재료 {n}"을 붙인다, 4.4) */
  accessibilityLabel?: string;
  /** 지금 값의 글자. 고르지 않았으면 null (`고르기`, inkMuted) */
  valueLabel: string | null;
  options: readonly SelectOption[];
  onSelect: (value: string) => void;
  disabled?: boolean;
  /** 입력 오류가 있으면 칸 오른쪽 끝에 실패 아이콘 (1.7) */
  invalid?: boolean;
  testID?: string;
};

/**
 * 목록에서 고르기 칸 (docs/design-v2.md 1.7): 왼쪽 라벨, 오른쪽 지금 값과 chevron.up.chevron.down 13 inkMuted.
 * 누르면 iOS 메뉴가 펼쳐진다 (@expo/ui의 SwiftUI Menu). 그 네이티브 부분이 없는 빌드·테스트에서는 동작 시트.
 */
export function SelectRow({
  label,
  accessibilityLabel,
  valueLabel,
  options,
  onSelect,
  disabled = false,
  invalid = false,
  testID,
}: SelectRowProps) {
  const colors = useColors();
  const shown = valueLabel ?? "고르기";
  const valueColor = valueLabel === null ? colors.inkMuted : colors.ink;

  if (nativeAvailability.expoUi && !disabled) {
    return (
      <Host matchContents={{ vertical: true }} style={styles.host}>
        <Menu
          label={
            <HStack
              modifiers={[
                frame({
                  minHeight: size.row,
                  maxWidth: Number.POSITIVE_INFINITY,
                }),
                padding({ leading: space.md, trailing: space.md }),
              ]}
            >
              <UiText
                modifiers={[
                  uiFont({ textStyle: "body" }),
                  foregroundStyle(colors.ink),
                ]}
              >
                {label}
              </UiText>
              <Spacer />
              <UiText
                modifiers={[
                  uiFont({ textStyle: "body" }),
                  foregroundStyle(valueColor),
                ]}
              >
                {shown}
              </UiText>
              <Image
                systemName={
                  invalid
                    ? "exclamationmark.circle.fill"
                    : "chevron.up.chevron.down"
                }
                size={invalid ? font.body.fontSize : size.iconSmall}
                color={invalid ? colors.danger : colors.inkMuted}
              />
            </HStack>
          }
        >
          {options.map((option) => (
            <Button
              key={option.value}
              label={option.label}
              systemImage={option.icon}
              onPress={() => onSelect(option.value)}
            />
          ))}
        </Menu>
      </Host>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${accessibilityLabel ?? label}, ${shown}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      testID={testID}
      onPress={() =>
        showOptionsSheet(
          options.map((option) => option.label),
          (index) => {
            const option = options[index];
            if (option !== undefined) onSelect(option.value);
          },
        )
      }
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <Text style={[styles.label, { color: colors.ink }]}>{label}</Text>
      <View style={styles.value}>
        <Text style={[styles.valueText, { color: valueColor }]}>{shown}</Text>
        {invalid ? (
          <SfSymbol
            name="exclamationmark.circle.fill"
            size={font.body.fontSize}
            color={colors.danger}
          />
        ) : (
          <SfSymbol
            name="chevron.up.chevron.down"
            size={size.iconSmall}
            color={colors.inkMuted}
          />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  host: { alignSelf: "stretch" },
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  label: { ...font.body },
  value: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: space.xxs,
  },
  valueText: { ...font.body, flexShrink: 1, textAlign: "right" },
});
