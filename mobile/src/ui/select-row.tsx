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
  strokeBorder,
  accessibilityLabel as uiAccessibilityLabel,
  accessibilityValue as uiAccessibilityValue,
  disabled as uiDisabled,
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
import { borderWidth, font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { nativeAvailability } from "./native-availability";
import { OutlinePill } from "./outline-pill";
import { SfSymbol } from "./sf-symbol";
import { showOptionsSheet } from "./show-options-sheet";

export type SelectOption = {
  label: string;
  value: string;
  /** 메뉴 항목의 부제 (시스템 메뉴의 보조 글자, design-v3 40.2 "분량 없음"). 동작 시트에서는 ` · 부제`로 붙인다 */
  subtitle?: string;
  icon?: NonNullable<ComponentProps<typeof Button>["systemImage"]>;
  /** 고를 수 없는 항목 (시스템 disabled. 재료 단위 메뉴의 **지금 단위**, design-v3 58.6-1). 동작 시트에서는 골라도 아무 일이 없다 */
  disabled?: boolean;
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
  /** 라벨 뒤 알약의 글자 (레시피 초안의 주 단백질 `AI 추정`, 19.3). VoiceOver 이름에도 붙는다 */
  labelPill?: string;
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
  labelPill,
  testID,
}: SelectRowProps) {
  const colors = useColors();
  const scale = useWindowDimensions().fontScale;
  const shown = valueLabel ?? emptyLabel;
  const valueColor = valueLabel === null ? colors.inkMuted : colors.ink;
  const hasLabel = label !== "";
  const baseName = accessibilityLabel ?? label;
  const name = labelPill === undefined ? baseName : `${baseName}, ${labelPill}`;
  // 글자 배율 1.5 이상이면 값이 라벨 아래 줄로 와서 왼쪽에서 시작한다 (1.5 쌓기 규칙, 4.4·5.1)
  const stacked = hasLabel && scale >= fontScale.stackAt;

  if (nativeAvailability.expoUi && !disabled) {
    const labelText = (
      <UiText
        modifiers={[uiFont({ textStyle: "body" }), foregroundStyle(colors.ink)]}
      >
        {label}
      </UiText>
    );
    // 알약 (13.1·4.1 모양): caption1 ink, 테두리 1 lineStrong, 안쪽 좌우 8·위아래 2, 캡슐
    const nativeLabel =
      labelPill === undefined ? (
        labelText
      ) : (
        <HStack spacing={space.xs}>
          {labelText}
          <UiText
            modifiers={[
              uiFont({ textStyle: "caption" }),
              foregroundStyle(colors.ink),
              padding({
                leading: space.xs,
                trailing: space.xs,
                top: space.xxxs,
                bottom: space.xxxs,
              }),
              // 글자 위에 캡슐 테두리만 그린다 (채우지 않음)
              strokeBorder({
                content: colors.lineStrong,
                style: { lineWidth: borderWidth.control },
                shape: "capsule",
              }),
            ]}
          >
            {labelPill}
          </UiText>
        </HStack>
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
          {options.map((option) => {
            const modifiers =
              option.disabled === true ? [uiDisabled(true)] : undefined;
            if (option.subtitle === undefined) {
              return (
                <Button
                  key={option.value}
                  label={option.label}
                  systemImage={option.icon}
                  modifiers={modifiers}
                  onPress={() => onSelect(option.value)}
                />
              );
            }
            // 글자 둘을 넣으면 시스템 메뉴가 둘째를 부제로 그린다. 아이콘은 그림을 앞에 둔다
            return (
              <Button
                key={option.value}
                modifiers={modifiers}
                onPress={() => onSelect(option.value)}
              >
                {[
                  ...(option.icon === undefined
                    ? []
                    : [<Image key="icon" systemName={option.icon} />]),
                  <UiText key="label">{option.label}</UiText>,
                  <UiText key="subtitle">{option.subtitle}</UiText>,
                ]}
              </Button>
            );
          })}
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
          options.map((option) =>
            option.subtitle === undefined
              ? option.label
              : `${option.label} · ${option.subtitle}`,
          ),
          (index) => {
            const option = options[index];
            if (option !== undefined && option.disabled !== true) {
              onSelect(option.value);
            }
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
        <View style={styles.labelRow}>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.label, { color: colors.ink }]}
          >
            {label}
          </Text>
          {labelPill !== undefined && <OutlinePill label={labelPill} />}
        </View>
      )}
      <View style={[styles.value, (stacked || !hasLabel) && styles.valueStart]}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.valueText, { color: valueColor }]}
        >
          {shown}
        </Text>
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
  labelRow: { flexDirection: "row", alignItems: "center", gap: space.xs },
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
