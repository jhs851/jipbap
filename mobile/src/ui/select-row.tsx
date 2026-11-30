import {
  Button,
  Host,
  HStack,
  Image,
  Menu,
  Spacer,
  Text as UiText,
  VStack,
} from "@expo/ui/swift-ui";
import {
  contentShape,
  foregroundStyle,
  frame,
  padding,
  shapes,
  accessibilityLabel as uiAccessibilityLabel,
  accessibilityValue as uiAccessibilityValue,
  font as uiFont,
} from "@expo/ui/swift-ui/modifiers";
import type { ComponentProps } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { font, fontScale, size, space } from "../theme/tokens";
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
  /** 칸 왼쪽 라벨. 빈 글자면 라벨 없이 값이 왼쪽에서 시작한다 (상시 재고의 추가 칸, 5.4) */
  label: string;
  /** VoiceOver 이름. 기본은 라벨 (재료 묶음 안에서는 앞에 "재료 {n}"을 붙인다, 4.4) */
  accessibilityLabel?: string;
  /** 지금 값의 글자. 고르지 않았으면 null (emptyLabel, inkMuted) */
  valueLabel: string | null;
  /** 고르지 않았을 때의 글자. 기본 `고르기` (상시 재고 추가 칸은 `품목 고르기`, 5.4) */
  emptyLabel?: string;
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
  emptyLabel = "고르기",
  options,
  onSelect,
  disabled = false,
  invalid = false,
  testID,
}: SelectRowProps) {
  const colors = useColors();
  const scale = useWindowDimensions().fontScale;
  const shown = valueLabel ?? emptyLabel;
  const valueColor = valueLabel === null ? colors.inkMuted : colors.ink;
  const hasLabel = label !== "";
  const name = accessibilityLabel ?? label;
  // 글자 배율 1.5 이상이면 값이 라벨 아래 줄로 와서 왼쪽에서 시작한다 (1.5 쌓기 규칙, 4.4·5.1)
  const stacked = hasLabel && scale >= fontScale.stackAt;

  if (nativeAvailability.expoUi && !disabled) {
    const nativeLabel = (
      <UiText
        modifiers={[uiFont({ textStyle: "body" }), foregroundStyle(colors.ink)]}
      >
        {label}
      </UiText>
    );
    const nativeValue = (
      <HStack>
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
            invalid ? "exclamationmark.circle.fill" : "chevron.up.chevron.down"
          }
          size={invalid ? font.body.fontSize * scale : size.iconSmall}
          color={invalid ? colors.danger : colors.inkMuted}
        />
      </HStack>
    );
    return (
      <Host matchContents={{ vertical: true }} style={styles.host}>
        <Menu
          modifiers={[uiAccessibilityLabel(name), uiAccessibilityValue(shown)]}
          label={
            stacked ? (
              <VStack
                alignment="leading"
                spacing={space.xxs}
                modifiers={[
                  frame({
                    minHeight: size.row,
                    maxWidth: Number.POSITIVE_INFINITY,
                    alignment: "leading",
                  }),
                  padding({
                    leading: space.md,
                    trailing: space.md,
                    top: space.xs,
                    bottom: space.xs,
                  }),
                  // 칸 전체(빈 자리 포함)를 누를 수 있게 (iOS 목록 칸처럼)
                  contentShape(shapes.rectangle()),
                ]}
              >
                {nativeLabel}
                {nativeValue}
              </VStack>
            ) : (
              <HStack
                modifiers={[
                  frame({
                    minHeight: size.row,
                    maxWidth: Number.POSITIVE_INFINITY,
                  }),
                  padding({ leading: space.md, trailing: space.md }),
                  // 칸 전체(빈 자리 포함)를 누를 수 있게 (iOS 목록 칸처럼)
                  contentShape(shapes.rectangle()),
                ]}
              >
                {hasLabel && nativeLabel}
                {hasLabel && <Spacer />}
                {nativeValue}
                {!hasLabel && <Spacer />}
              </HStack>
            )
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
      accessibilityLabel={`${name}, ${shown}`}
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
        stacked && styles.rowStacked,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      {hasLabel && (
        <Text style={[styles.label, { color: colors.ink }]}>{label}</Text>
      )}
      <View style={[styles.value, (stacked || !hasLabel) && styles.valueStart]}>
        <Text style={[styles.valueText, { color: valueColor }]}>{shown}</Text>
        {invalid ? (
          <SfSymbol
            name="exclamationmark.circle.fill"
            textStyle="body"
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
  rowStacked: {
    flexDirection: "column",
    alignItems: "stretch",
    gap: space.xxs,
    paddingVertical: space.xs,
  },
  label: { ...font.body },
  value: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: space.xxs,
  },
  valueStart: { justifyContent: "flex-start" },
  valueText: { ...font.body, flexShrink: 1, textAlign: "right" },
});
