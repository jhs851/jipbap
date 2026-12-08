import { StyleSheet, Text, View } from "react-native";
import type { LeftoverView } from "../../../domain/week-plan-view.ts";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";
import { firstMealLine, leftoverCellLine } from "./leftover-messages";

type MealLeftoverLineProps = {
  leftover: LeftoverView;
};

/**
 * 두 끼 칸의 넷째 줄 (design-v3 38.3): 처음 끼니는 `arrow.turn.down.right` + 남은 한 끼가 어디인지,
 * 남은 끼니 칸은 `arrow.turn.up.left` + 어디서 만든 것인지와 재료가 장보기에 없다는 것. 4 아래, 글자는 줄을 바꾼다.
 * VoiceOver는 칸 이름이 함께 읽는다 (meal-row.tsx).
 */
export function MealLeftoverLine({ leftover }: MealLeftoverLineProps) {
  const colors = useColors();
  const first = leftover.role === "first";
  return (
    <View style={styles.line}>
      <View style={styles.icon}>
        <SfSymbol
          name={first ? "arrow.turn.down.right" : "arrow.turn.up.left"}
          size={size.iconSmall}
          color={colors.inkMuted}
        />
      </View>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.text, { color: colors.inkMuted }]}
      >
        {first ? firstMealLine(leftover.at) : leftoverCellLine(leftover.of)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xxs,
    marginTop: space.xxs,
  },
  // 아이콘을 글자 첫 줄 가운데에
  icon: {
    minHeight: font.footnote.lineHeight,
    justifyContent: "center",
  },
  text: { ...font.footnote, flex: 1 },
});
