import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";
import { SfSymbol } from "../ui/sf-symbol";

type WeekNavRowProps = {
  /** `11.30(월) ~ 12.6(일)` */
  rangeLabel: string;
  onPrevious: () => void;
  onNext: () => void;
};

/**
 * 주 이동 줄 (docs/design-v2.md 2.3): 높이 44, 왼쪽 이전 주, 가운데 날짜 범위, 오른쪽 다음 주.
 * 단추는 44 × 44, 아이콘 20 accent. 횟수 제한이 없고 불러오는 동안에도 누를 수 있다. 진동 없음.
 * 글자 배율 1.5 이상이면 날짜 범위가 화면 폭 전체를 쓰고 `~` 뒤에서 두 줄로 나뉘며(`12.7(월) ~` / `12.13(일)`),
 * 화살표 두 단추는 날짜 아래 줄의 양 끝(위 4)으로 내려간다. 글자는 줄이지 않는다 (1.5, 2.3, qa BUG2-10).
 */
export function WeekNavRow({
  rangeLabel,
  onPrevious,
  onNext,
}: WeekNavRowProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const label = stacked ? rangeLabel.replace(" ~ ", " ~\n") : rangeLabel;
  const previous = (
    <FadePressable
      accessibilityRole="button"
      accessibilityLabel="이전 주"
      onPress={onPrevious}
      style={styles.button}
    >
      <SfSymbol
        name="chevron.left"
        size={size.iconButton}
        color={colors.accent}
      />
    </FadePressable>
  );
  const next = (
    <FadePressable
      accessibilityRole="button"
      accessibilityLabel="다음 주"
      onPress={onNext}
      style={styles.button}
    >
      <SfSymbol
        name="chevron.right"
        size={size.iconButton}
        color={colors.accent}
      />
    </FadePressable>
  );
  const range = (
    <Text
      lineBreakStrategyIOS="hangul-word"
      accessibilityRole="header"
      style={[styles.range, { color: colors.ink }]}
    >
      {label}
    </Text>
  );
  if (stacked) {
    return (
      <View style={styles.stacked}>
        {range}
        <View style={styles.buttons}>
          {previous}
          {next}
        </View>
      </View>
    );
  }
  return (
    <View style={styles.row}>
      {previous}
      {range}
      {next}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.weekNav,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.md,
  },
  stacked: { paddingHorizontal: space.md, gap: space.xxs },
  buttons: { flexDirection: "row", justifyContent: "space-between" },
  button: {
    width: size.hit,
    height: size.hit,
    alignItems: "center",
    justifyContent: "center",
  },
  range: {
    ...font.headline,
    flex: 1,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
});
