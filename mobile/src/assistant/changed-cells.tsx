import { useState } from "react";
import { LayoutAnimation, StyleSheet, Text, View } from "react-native";
import { duration, font, fontWeight, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";
import { SfSymbol } from "../ui/sf-symbol";
import { useReduceMotion } from "../ui/use-reduce-motion";
import { CHANGED_CELLS_HIDE, changedCellsShow } from "./assistant-messages";

type ChangedCellsProps = { cells: readonly string[] };

/**
 * 새로 짜기 줄의 바뀌는 칸 (docs/design-v2.md 16.5): 처음에는 접혀 있고, 글자 버튼 **바뀌는 칸 {N}개 보기**(accent)를
 * 누르면 칸마다 한 줄(`화 12.8 점심 · 제육볶음 + 밥 → 소고기 안심 + 밥`, subheadline inkMuted, 날짜 순)이 펼쳐진다.
 * 펼침 움직임 200ms, 움직임 줄이기면 바로. 시안대로 글자는 왼쪽, 화살표는 오른쪽 끝이다.
 */
export function ChangedCells({ cells }: ChangedCellsProps) {
  const colors = useColors();
  const reduceMotion = useReduceMotion();
  const [expanded, setExpanded] = useState(false);
  if (cells.length === 0) return null;

  function toggle() {
    if (!reduceMotion) {
      LayoutAnimation.configureNext(
        LayoutAnimation.create(
          duration.fold,
          LayoutAnimation.Types.easeInEaseOut,
          LayoutAnimation.Properties.opacity,
        ),
      );
    }
    setExpanded((current) => !current);
  }

  const label = expanded ? CHANGED_CELLS_HIDE : changedCellsShow(cells.length);
  return (
    <View>
      <FadePressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded }}
        onPress={toggle}
        testID="assistant-changed-cells-toggle"
        style={styles.toggle}
      >
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.toggleText, { color: colors.accent }]}
        >
          {label}
        </Text>
        <SfSymbol
          name={expanded ? "chevron.up" : "chevron.down"}
          size={size.iconSmall}
          color={colors.accent}
        />
      </FadePressable>
      {expanded && (
        <View style={styles.list} testID="assistant-changed-cells">
          {cells.map((cell) => (
            <Text
              lineBreakStrategyIOS="hangul-word"
              key={cell}
              style={[styles.cell, { color: colors.inkMuted }]}
            >
              {cell}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  toggle: {
    minHeight: size.hit,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.xs,
  },
  toggleText: {
    ...font.subheadline,
    fontWeight: fontWeight.semibold,
    flexShrink: 1,
  },
  list: { gap: space.xxs },
  cell: { ...font.subheadline },
});
