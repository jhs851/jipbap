import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { font, fontWeight, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { OutlinePill } from "../ui/outline-pill";
import { SfSymbol } from "../ui/sf-symbol";
import { useSheetGroupColors } from "../ui/sheet-group-colors";
import { formatMealRefForReader } from "./leftover-format";
import {
  TARGET_BLOCKED,
  TARGET_CURRENT,
  WARNING_TAGS,
} from "./leftover-messages";
import type { LeftoverTargetCell } from "./leftover-targets";
import { SLOT_LABELS } from "./plan-format";

const FIXED_NAMES = { eat_out: "외식", skip: "스킵", cheat: "치팅밀" } as const;

type LeftoverTargetRowProps = {
  cell: LeftoverTargetCell;
  saving: boolean;
  /** 다른 칸을 저장하는 중 */
  disabled: boolean;
  onPress: () => void;
};

/**
 * 남은 끼니 고르기 시트의 칸 하나 (design-v3 38.4 표): 왼쪽 끼니 이름과 지금 메뉴, 오른쪽 경고·지금 남은 끼니·넣을 수 없음.
 * 넣을 수 없는 칸과 지금 남은 끼니 칸은 누를 수 없다. 색만으로 가르지 않는다(경고는 `!`와 글자, 지금 칸은 체크와 글자).
 */
export function LeftoverTargetRow({
  cell,
  saving,
  disabled,
  onPress,
}: LeftoverTargetRowProps) {
  const colors = useColors();
  // 누르는 동안 바탕은 시트 안 묶음 칸 규칙 (design-v3 33.2-1)
  const groupColors = useSheetGroupColors();
  const { meal } = cell;
  const slot = SLOT_LABELS[cell.slot];
  const menu =
    meal.kind === "recipe" ? meal.recipe.name : FIXED_NAMES[meal.kind];
  const pressable = cell.ok && !cell.isCurrent;
  const twoMealMenu = cell.ok && cell.warnings.includes("replaces_two_meal");
  const readerParts = [
    formatMealRefForReader(cell),
    twoMealMenu ? `${menu}, 두 끼` : menu,
  ];
  if (!cell.ok) readerParts.push(TARGET_BLOCKED);
  else if (cell.isCurrent) readerParts.push(TARGET_CURRENT);
  else {
    for (const warning of cell.warnings)
      readerParts.push(WARNING_TAGS[warning]);
  }

  function trailing() {
    if (saving) return <ActivityIndicator accessibilityLabel="저장 중" />;
    if (!cell.ok) {
      return (
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.trailing, { color: colors.inkMuted }]}
        >
          {TARGET_BLOCKED}
        </Text>
      );
    }
    if (cell.isCurrent) {
      return (
        <View style={styles.current}>
          <SfSymbol
            name="checkmark"
            textStyle="footnote"
            color={colors.accent}
          />
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.trailing, { color: colors.ink }]}
          >
            {TARGET_CURRENT}
          </Text>
        </View>
      );
    }
    if (cell.warnings.length === 0) return null;
    return (
      <View style={styles.warnings}>
        {cell.warnings.map((warning) => (
          <Text
            lineBreakStrategyIOS="hangul-word"
            key={warning}
            style={[styles.trailing, styles.warning, { color: colors.warn }]}
          >
            {`! ${WARNING_TAGS[warning]}`}
          </Text>
        ))}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={readerParts.join(", ")}
      accessibilityState={{ disabled: !pressable || disabled, busy: saving }}
      disabled={!pressable || disabled}
      onPress={onPress}
      testID={`leftover-target-${cell.date}-${cell.slot}`}
      style={({ pressed }) => [
        styles.row,
        pressed && pressable && { backgroundColor: groupColors.pressed },
      ]}
    >
      <View style={styles.text}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[
            styles.slot,
            { color: cell.ok ? colors.ink : colors.inkMuted },
          ]}
        >
          {slot}
        </Text>
        <View style={styles.menuLine}>
          {/* 메뉴 이름은 어느 칸이든 inkMuted (38.4 표) */}
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.menu, { color: colors.inkMuted }]}
          >
            {menu}
          </Text>
          {twoMealMenu && <OutlinePill label="두 끼" />}
        </View>
      </View>
      {trailing()}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // 최소 44, 안쪽 위아래 10(8 + 2)·좌우 16 (38.4)
  row: {
    minHeight: size.hit,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingVertical: space.xs + space.xxxs,
    paddingHorizontal: space.md,
  },
  text: { flex: 1 },
  slot: { ...font.subheadline, fontWeight: fontWeight.semibold },
  menuLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.xs,
  },
  menu: { ...font.subheadline, flexShrink: 1 },
  trailing: { ...font.footnote },
  warning: { fontWeight: fontWeight.semibold, textAlign: "right" },
  warnings: { alignItems: "flex-end" },
  current: { flexDirection: "row", alignItems: "center", gap: space.xxs },
});
