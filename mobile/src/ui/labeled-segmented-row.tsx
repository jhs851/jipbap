import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SegmentedChoice } from "./segmented-choice";

type LabeledSegmentedRowProps = {
  label: string;
  /** VoiceOver 이름 (기본은 라벨) */
  accessibilityLabel?: string;
  options: readonly { label: string; value: string }[];
  /** 고르지 않았으면 null */
  value: string | null;
  onChange: (value: string) => void;
  /** 라벨 오른쪽 분할 단추의 폭 */
  width: number;
  disabled?: boolean;
};

/**
 * 라벨 오른쪽에 분할 단추를 둔 칸 (v2 5.1의 3번 치팅밀 끼니와 같은 모양, design-v3 48.3 성별·근력 운동).
 * 글자 배율 1.5 이상이면 분할 단추가 라벨 아래 줄 폭 전체로 온다 (48.6).
 */
export function LabeledSegmentedRow({
  label,
  accessibilityLabel,
  options,
  value,
  onChange,
  width,
  disabled = false,
}: LabeledSegmentedRowProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  return (
    <View style={stacked ? styles.stacked : styles.row}>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[
          styles.label,
          stacked && styles.labelStacked,
          { color: colors.ink },
        ]}
        importantForAccessibility="no"
        accessibilityElementsHidden
      >
        {label}
      </Text>
      <SegmentedChoice
        label={accessibilityLabel ?? label}
        options={options}
        value={value}
        onChange={onChange}
        width={stacked ? undefined : width}
        disabled={disabled}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  stacked: { paddingTop: space.xs, paddingBottom: space.xxs },
  label: { ...font.body, flexShrink: 1 },
  labelStacked: { paddingHorizontal: space.md },
});
