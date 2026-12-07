import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { ChoiceList } from "./choice-list";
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
  /**
   * 배율 1.5 이상에서 고르기 칸 위에 라벨 칸을 둘까 (기본 둠). 묶음 머리말이 라벨과 같은 글이면 빼서
   * 첫 칸부터 선택지를 둔다 (48.6 근력 운동, 목표 묶음과 같은 모양)
   */
  stackedLabel?: boolean;
};

/**
 * 라벨 오른쪽에 분할 단추를 둔 칸 (v2 5.1의 3번 치팅밀 끼니와 같은 모양, design-v3 48.3 성별·근력 운동).
 * 글자 배율 1.5 이상이면 분할 단추 대신 라벨 칸(누를 수 없음) 아래에 고르기 칸을 선택지 수만큼 쌓는다 (48.6:
 * iOS 분할 단추의 글자는 배율을 따르지 않는다). 처음(안 고름)은 체크가 없다.
 */
export function LabeledSegmentedRow({
  label,
  accessibilityLabel,
  options,
  value,
  onChange,
  width,
  disabled = false,
  stackedLabel = true,
}: LabeledSegmentedRowProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  if (stacked && !stackedLabel) {
    return (
      <ChoiceList
        options={options}
        value={value}
        onChange={onChange}
        disabled={disabled}
      />
    );
  }
  if (stacked) {
    return (
      <View>
        <View style={styles.labelRow}>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.label, { color: colors.ink }]}
          >
            {label}
          </Text>
        </View>
        <View style={[styles.separator, { backgroundColor: colors.line }]} />
        <ChoiceList
          options={options}
          value={value}
          onChange={onChange}
          disabled={disabled}
        />
      </View>
    );
  }
  return (
    <View style={styles.row}>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.label, { color: colors.ink }]}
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
        width={width}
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
  label: { ...font.body, flexShrink: 1 },
  labelRow: {
    minHeight: size.row,
    justifyContent: "center",
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: space.md },
});
