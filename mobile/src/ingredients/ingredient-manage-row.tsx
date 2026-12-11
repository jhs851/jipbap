import { Pressable, StyleSheet, Text, View } from "react-native";
import type { IngredientManageItem } from "../../../domain/ingredient-manage.ts";
import { forReader } from "../plan/plan-format";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { OutlinePill } from "../ui/outline-pill";
import { SfSymbol } from "../ui/sf-symbol";
import { BLANK_LABEL, manageRowParts } from "./ingredient-format";
import { ROW_PADDING } from "./ingredient-sizes";

type IngredientManageRowProps = {
  item: IngredientManageItem;
  onPress: () => void;
};

/**
 * 재료 관리의 재료 칸 (design-v3 58.2): 이름(+ 분량 빈 레시피가 있으면 **분량 빔** 알약) → 단위 · 레시피 수 · 분량 빈 레시피 수 · 기본 품목/상시 재고,
 * 오른쪽 끝 chevron.right. 칸 전체가 단추이고 누르면 재료 화면.
 */
export function IngredientManageRow({
  item,
  onPress,
}: IngredientManageRowProps) {
  const colors = useColors();
  const parts = manageRowParts(item);
  const blank = item.blankRecipeCount > 0;
  const label = [item.name, ...(blank ? [BLANK_LABEL] : []), ...parts].join(
    ", ",
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={forReader(label)}
      accessibilityHint="두 번 탭하면 재료를 엽니다"
      onPress={onPress}
      testID={`ingredient-${item.id}`}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <View style={styles.text}>
        <View style={styles.nameLine}>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.name, { color: colors.ink }]}
          >
            {item.name}
          </Text>
          {blank && <OutlinePill label={BLANK_LABEL} />}
        </View>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.meta, { color: colors.inkMuted }]}
        >
          {parts.join(" · ")}
        </Text>
      </View>
      <SfSymbol
        name="chevron.right"
        size={size.iconSmall}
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
    paddingVertical: ROW_PADDING,
    paddingHorizontal: space.md,
  },
  text: { flex: 1 },
  nameLine: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.xs,
  },
  name: { ...font.body, flexShrink: 1 },
  meta: { ...font.subheadline, marginTop: space.xxs },
});
