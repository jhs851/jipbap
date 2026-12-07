import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { OutlinePill } from "./outline-pill";

type ValueRowProps = {
  label: string;
  value: string;
  /** 글자 크기와 상관없이 늘 값을 라벨 아래 줄에 둔다 (design-v3 31.6 로그인 방법: 이메일이 낱말 중간에서 끊기지 않게) */
  alwaysStacked?: boolean;
  /** 값 글자 색: 기본 inkMuted. 켜짐처럼 쓸 수 있는 상태를 알리는 값은 ink (v2 14.5) */
  valueTone?: "inkMuted" | "ink";
  /** 라벨 글자 색: 기본 ink. 값이 없음을 알리는 라벨(**기록 없음**, design-v3 49.1)은 inkMuted */
  labelTone?: "ink" | "inkMuted";
  /** 값 앞의 알약 (레시피 보기의 탄수·지방 "추정", design-v3 42.2). VoiceOver 이름에도 붙는다 */
  valuePill?: string;
  testID?: string;
};

/**
 * 누를 수 없는 값 칸 (docs/design-v2.md 11.5 "칸 알림, 값 켜짐"): 왼쪽 라벨 `body` `ink`, 오른쪽 값 `body` `inkMuted`.
 * 글자 배율 1.5 이상이면 값이 라벨 아래 줄로 온다 (5.1). VoiceOver는 "알림, 켜짐"처럼 한 덩어리로 읽는다.
 */
export function ValueRow({
  label,
  value,
  alwaysStacked = false,
  valueTone = "inkMuted",
  labelTone = "ink",
  valuePill,
  testID,
}: ValueRowProps) {
  const colors = useColors();
  const { fontScale: scale } = useWindowDimensions();
  const stacked = alwaysStacked || scale >= fontScale.stackAt;
  return (
    <View
      accessible
      accessibilityLabel={
        valuePill !== undefined
          ? `${label}, ${valuePill}, ${value}`
          : value === ""
            ? label
            : `${label}, ${value}`
      }
      testID={testID}
      style={[styles.row, stacked && styles.stacked]}
    >
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.text, { color: colors[labelTone] }]}
      >
        {label}
      </Text>
      <View style={[styles.valueLine, !stacked && styles.value]}>
        {valuePill !== undefined && <OutlinePill label={valuePill} />}
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[
            styles.text,
            !stacked && styles.value,
            { color: colors[valueTone] },
          ]}
        >
          {value}
        </Text>
      </View>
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
    paddingVertical: space.xs,
  },
  stacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    justifyContent: "center",
    gap: space.xxs,
  },
  text: { ...font.body },
  valueLine: { flexDirection: "row", alignItems: "center", gap: space.xs },
  // 긴 값(이메일 주소 등)은 칸 밖으로 넘지 않고 라벨 옆에서 줄을 바꾼다
  value: { flexShrink: 1, textAlign: "right" },
});
