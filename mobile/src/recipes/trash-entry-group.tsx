import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { font, fontScale, radius, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";

type TrashEntryGroupProps = {
  count: number;
  onOpen: () => void;
};

/**
 * 레시피 목록 맨 아래의 휴지통 칸 (design-v3 36.4): 묶음 하나·칸 하나. `trash` + 휴지통, 오른쪽 `{3}개` + chevron.right.
 * 휴지통이 비어 있으면 부르는 쪽이 그리지 않는다. 큰 글자(배율 1.5 이상)면 개수를 라벨 아래로 (v2 1.5).
 */
export function TrashEntryGroup({ count, onOpen }: TrashEntryGroupProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const countText = (
    <Text
      lineBreakStrategyIOS="hangul-word"
      style={[styles.body, { color: colors.inkMuted }]}
    >{`${count}개`}</Text>
  );
  return (
    <View style={[styles.group, { backgroundColor: colors.surface }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`휴지통, ${count}개`}
        onPress={onOpen}
        testID="recipe-trash-entry"
        style={({ pressed }) => [
          styles.row,
          pressed && { backgroundColor: colors.surfaceMuted },
        ]}
      >
        <SfSymbol name="trash" textStyle="body" color={colors.inkMuted} />
        <View style={stacked ? styles.labelStacked : styles.labelLine}>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.body, styles.label, { color: colors.ink }]}
          >
            휴지통
          </Text>
          {stacked && countText}
        </View>
        {!stacked && countText}
        <SfSymbol
          name="chevron.right"
          size={size.iconSmall}
          color={colors.inkMuted}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    marginTop: space.lg,
    marginHorizontal: space.md,
    borderRadius: radius.group,
    overflow: "hidden",
  },
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  labelLine: { flex: 1, marginLeft: space.xxs },
  labelStacked: { flex: 1, marginLeft: space.xxs, paddingVertical: space.xs },
  label: { flexShrink: 1 },
  body: { ...font.body },
});
