import { Host, Picker, Text as UiText } from "@expo/ui/swift-ui";
import {
  pickerStyle,
  tag,
  disabled as uiDisabled,
} from "@expo/ui/swift-ui/modifiers";
import { StyleSheet, Text, View } from "react-native";
import { font, radius, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "./fade-pressable";
import { nativeAvailability } from "./native-availability";

type SegmentedChoiceProps = {
  /** VoiceOver 이름 (`슬롯`) */
  label: string;
  options: readonly { label: string; value: string }[];
  /** 고르지 않았으면 null */
  value: string | null;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** 라벨 옆에 놓을 때의 폭 (5.1 치팅밀 끼니: 160). 없으면 칸 하나에 폭 전체 (4.4 슬롯) */
  width?: number;
};

/**
 * 고르기 (docs/design-v2.md 1.7): iOS 분할 단추를 묶음 칸 하나에 폭 전체로 둔다 (@expo/ui의 SwiftUI segmented Picker).
 * 그 네이티브 부분이 없는 빌드·테스트에서는 같은 자리에 단추 여러 개를 나란히 그린다.
 */
export function SegmentedChoice({
  label,
  options,
  value,
  onChange,
  disabled = false,
  width,
}: SegmentedChoiceProps) {
  const cellStyle =
    width === undefined ? styles.cell : [styles.inline, { width }];
  const colors = useColors();
  if (nativeAvailability.expoUi) {
    return (
      <View style={cellStyle}>
        <Host matchContents={{ vertical: true }} style={styles.host}>
          <Picker
            label={label}
            selection={value}
            onSelectionChange={(next) => {
              if (typeof next === "string") onChange(next);
            }}
            modifiers={[pickerStyle("segmented"), uiDisabled(disabled)]}
          >
            {options.map((option) => (
              <UiText key={option.value} modifiers={[tag(option.value)]}>
                {option.label}
              </UiText>
            ))}
          </Picker>
        </Host>
      </View>
    );
  }
  return (
    <View style={[cellStyle, styles.row]} accessibilityLabel={label}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <FadePressable
            key={option.value}
            accessibilityRole="button"
            accessibilityLabel={option.label}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            containerStyle={styles.segment}
            style={[
              styles.segmentInner,
              {
                backgroundColor: selected
                  ? colors.surface
                  : colors.surfaceMuted,
              },
            ]}
          >
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.segmentText, { color: colors.ink }]}
            >
              {option.label}
            </Text>
          </FadePressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  cell: {
    minHeight: size.row,
    justifyContent: "center",
    paddingHorizontal: space.md,
  },
  inline: { minHeight: size.row, justifyContent: "center" },
  host: { alignSelf: "stretch" },
  row: { flexDirection: "row", gap: space.xxs },
  segment: { flex: 1 },
  segmentInner: {
    borderRadius: radius.control,
    alignItems: "center",
    paddingVertical: space.xs,
  },
  segmentText: { ...font.body },
});
