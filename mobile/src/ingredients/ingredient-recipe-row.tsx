import type { Ref } from "react";
import {
  type HostInstance,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import type { IngredientRecipeUse } from "../../../domain/ingredient-manage.ts";
import { forReader } from "../plan/plan-format";
import { RecipeIcon } from "../recipes/recipe-icon";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { OutlinePill } from "../ui/outline-pill";
import { SfSymbol } from "../ui/sf-symbol";
import { BLANK_LABEL, recipeUseLineOf } from "./ingredient-format";
import { TRASH_USE_LINE } from "./ingredient-messages";

type IngredientRecipeRowProps = {
  use: IngredientRecipeUse;
  ingredientName: string;
  /** 다른 동작이 처리 중이라 누를 수 없음 (58.5 1번) */
  disabled: boolean;
  onOpen: () => void;
  /** 칸 뷰 (수정 폼에서 돌아온 뒤 스크롤이 잰다, 58.3-1) */
  ref?: Ref<HostInstance>;
};

/**
 * 재료 화면의 쓰는 레시피 칸 (design-v3 58.3-1): 그림 28 + 12 + 이름과 알약(두 끼·분량 빔·비활성·휴지통) →
 * 이 재료 줄(`간장 분량 빔 · 바꾸기 전 15 g`) → (휴지통이면) 안내 줄. 휴지통이 아니면 누르면 그 레시피의 수정 폼.
 */
export function IngredientRecipeRow({
  use,
  ingredientName,
  disabled,
  onOpen,
  ref,
}: IngredientRecipeRowProps) {
  const colors = useColors();
  const iconTop = useWindowDimensions().fontScale >= fontScale.stackAt;
  const blank = use.line.kind === "blank";
  const pills = [
    ...(use.twoMeals ? ["두 끼"] : []),
    ...(blank ? [BLANK_LABEL] : []),
    ...(use.isActive ? [] : ["비활성"]),
    ...(use.inTrash ? ["휴지통"] : []),
  ];
  const line = recipeUseLineOf(ingredientName, use.line);
  const label = forReader(
    [use.name, ...pills, line, ...(use.inTrash ? [TRASH_USE_LINE] : [])].join(
      ", ",
    ),
  );
  const body = (
    <>
      <View style={[styles.icon, iconTop && styles.iconTop]}>
        <RecipeIcon protein={use.mainProtein} size="list" />
      </View>
      <View style={styles.text}>
        <View style={styles.nameLine}>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.name, { color: colors.ink }]}
          >
            {use.name}
          </Text>
          {pills.map((pill) => (
            <OutlinePill key={pill} label={pill} />
          ))}
        </View>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.line, { color: colors.inkMuted }]}
        >
          {line}
        </Text>
        {use.inTrash && (
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.trash, { color: colors.inkMuted }]}
          >
            {TRASH_USE_LINE}
          </Text>
        )}
      </View>
    </>
  );
  // 휴지통 칸은 누를 수 없다 (되살린 뒤 고친다, 36.0·42.3). 누름 표시 없음
  if (use.inTrash) {
    return (
      <View
        ref={ref}
        style={styles.row}
        accessible
        accessibilityLabel={label}
        testID={`ingredient-recipe-${use.id}`}
      >
        {body}
      </View>
    );
  }
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="두 번 탭하면 레시피를 수정합니다"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onOpen}
      testID={`ingredient-recipe-${use.id}`}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      {body}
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
    paddingVertical: size.listRowInset,
    paddingHorizontal: space.md,
  },
  // 그림과 글자 사이 12 (칸의 gap 8 + 4, design-v3 39.3)
  icon: { marginRight: space.xxs },
  iconTop: { alignSelf: "flex-start" },
  text: { flex: 1 },
  nameLine: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.xxs,
  },
  name: { ...font.headline, flexShrink: 1, marginRight: space.xxs },
  line: { ...font.subheadline, marginTop: space.xxs },
  trash: { ...font.footnote, marginTop: space.xxs },
});
