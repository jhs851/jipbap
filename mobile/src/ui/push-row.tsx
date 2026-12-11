import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "./sf-symbol";

type PushRowProps = {
  label: string;
  /** 라벨 색: 기본 ink. 동작을 권하는 칸은 accent (설정·온보딩의 **몸 정보로 추천받기**, design-v3 48.1) */
  labelTone?: "ink" | "accent";
  /** 오른쪽 값 (`body` `inkMuted`). 빈 글자면 값 없이 화살표만 */
  value: string;
  /** 숫자 값이면 고정폭 숫자 (32.1 **신청 {n}**) */
  tabularValue?: boolean;
  accessibilityLabel: string;
  /** VoiceOver 힌트 (설정 **재료 관리** "두 번 탭하면 재료 목록을 엽니다", design-v3 58.1) */
  accessibilityHint?: string;
  onPress: () => void;
  testID?: string;
};

/**
 * 밀어 들어가는 묶음 칸 (설정 "계정" 묶음, design-v3 34.1·32.1): 왼쪽 라벨 `body`, 오른쪽 값 + 4 + `chevron.right` `inkMuted`.
 * 화살표는 글자 배율을 따라 커진다(13 × 배율, `footnote` 크기)이고 늘 칸 오른쪽 세로 가운데다.
 * 글자 배율 1.5 이상이면 값을 라벨 아래 줄에 두고, 라벨·값은 화살표 앞 8에서 줄을 바꾼다
 * (v2 1.5 쌓기, F3-27 designer 검토 1번: 화살표가 아랫줄 왼쪽으로 떨어지지 않게).
 */
export function PushRow({
  label,
  labelTone = "ink",
  value,
  tabularValue = false,
  accessibilityLabel,
  accessibilityHint,
  onPress,
  testID,
}: PushRowProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const valueText =
    value === "" ? null : (
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[
          styles.value,
          !stacked && styles.valueBeside,
          tabularValue && styles.tabular,
          { color: colors.inkMuted },
        ]}
      >
        {value}
      </Text>
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <View style={[styles.text, stacked && styles.textStacked]}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[
            styles.label,
            !stacked && styles.labelBeside,
            { color: colors[labelTone] },
          ]}
        >
          {label}
        </Text>
        {valueText}
      </View>
      <SfSymbol
        name="chevron.right"
        textStyle="footnote"
        color={colors.inkMuted}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  text: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xxs,
  },
  textStacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    gap: space.xxs,
  },
  label: { ...font.body },
  labelBeside: { flex: 1 },
  value: { ...font.body, flexShrink: 1 },
  valueBeside: { textAlign: "right" },
  tabular: { fontVariant: ["tabular-nums"] },
});
