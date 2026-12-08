import { useEffect } from "react";
import {
  AccessibilityInfo,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SmallButton } from "../ui/small-button";
import { TABLESPOON_ML, TEASPOON_ML } from "./spoon-amount";

type SpoonHelpRowProps = {
  /** 머리말 "재료 {n}" (VoiceOver 이름 앞에 붙인다) */
  prefix: string;
  /** 분량 칸의 지금 값 (바뀌면 VoiceOver가 "분량 35 ml"로 읽는다) */
  amount: string;
  disabled: boolean;
  onAdd: (ml: number) => void;
};

/**
 * ml 줄의 숟가락 도움 칸 (design-v3 41.2): 왼쪽 "1큰술 = 15 ml · 1작은술 = 5 ml", 오른쪽 작은 단추 +1큰술·+1작은술 (사이 8).
 * 한 줄에 안 들어가면 안내가 첫 줄, 단추가 그 아래 줄 (왼쪽 정렬, 위 8). 서버를 부르지 않고 진동도 없다.
 */
export function SpoonHelpRow({
  prefix,
  amount,
  disabled,
  onAdd,
}: SpoonHelpRowProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;

  // 단추로 바뀐 값을 읽어 준다 (41.2)
  useEffect(() => {
    if (amount.trim() !== "") {
      AccessibilityInfo.announceForAccessibility(`분량 ${amount} ml`);
    }
  }, [amount]);

  return (
    <View style={[styles.row, stacked && styles.rowStacked]}>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.help, { color: colors.inkMuted }]}
        accessibilityLabel="1큰술은 15 ml, 1작은술은 5 ml"
      >
        1큰술 = 15 ml · 1작은술 = 5 ml
      </Text>
      <View style={styles.buttons}>
        <SmallButton
          label="+1큰술"
          accessibilityLabel={`${prefix} 1큰술 더하기`}
          accessibilityHint="분량에 15 ml를 더합니다"
          disabled={disabled}
          onPress={() => onAdd(TABLESPOON_ML)}
        />
        <SmallButton
          label="+1작은술"
          accessibilityLabel={`${prefix} 1작은술 더하기`}
          accessibilityHint="분량에 5 ml를 더합니다"
          disabled={disabled}
          onPress={() => onAdd(TEASPOON_ML)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: space.xs,
    rowGap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  rowStacked: { flexDirection: "column", alignItems: "flex-start" },
  help: { ...font.footnote, flexShrink: 1 },
  buttons: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.xs,
  },
});
