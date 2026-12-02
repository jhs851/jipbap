import { Fragment } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { RecipeListItem } from "../../../domain/recipe-pool-view.ts";
import { font, radius, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { RecipeRow } from "./recipe-row";

type RecipeSlotGroupProps = {
  /** 묶음 제목: `점심·저녁`, `간식` (design-v3 37.3) */
  title: string;
  group: {
    activeCount: number;
    totalCount: number;
    recipes: readonly RecipeListItem[];
  };
  /** 칸 둘째 줄에 끼니 글자를 둘지 (점심·저녁 묶음만, 37.3) */
  showMeals: boolean;
  onOpen: (recipeId: number) => void;
};

/**
 * 끼니 묶음 (docs/design-v2.md 4.1, 4.2, design-v3 37.3): 제목 줄(묶음 이름 + `활성 7 / 전체 8`) 8 아래 묶음 목록.
 * 순서는 서버가 준 그대로(이름 가나다순). 레시피가 없는 묶음은 묶음 안에 "이 끼니의 레시피가 없습니다." 한 줄.
 */
export function RecipeSlotGroup({
  title,
  group,
  showMeals,
  onOpen,
}: RecipeSlotGroupProps) {
  const colors = useColors();
  return (
    <View style={styles.section}>
      <View style={styles.titleLine}>
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: colors.ink }]}
        >
          {title}
        </Text>
        <Text style={[styles.count, { color: colors.inkMuted }]}>
          {`활성 ${group.activeCount} / 전체 ${group.totalCount}`}
        </Text>
      </View>
      <View style={[styles.group, { backgroundColor: colors.surface }]}>
        {group.recipes.length === 0 ? (
          <Text style={[styles.empty, { color: colors.inkMuted }]}>
            이 끼니의 레시피가 없습니다.
          </Text>
        ) : (
          group.recipes.map((recipe, index) => (
            <Fragment key={recipe.id}>
              {index > 0 && (
                <View
                  style={[styles.separator, { backgroundColor: colors.line }]}
                />
              )}
              <RecipeRow
                recipe={recipe}
                showMeals={showMeals}
                onPress={() => onOpen(recipe.id)}
              />
            </Fragment>
          ))
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space.lg },
  titleLine: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    paddingHorizontal: space.md,
  },
  title: { ...font.headline },
  count: { ...font.footnote, fontVariant: ["tabular-nums"] },
  group: {
    marginTop: space.xs,
    marginHorizontal: space.md,
    borderRadius: radius.group,
    overflow: "hidden",
  },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: space.md },
  empty: {
    ...font.footnote,
    minHeight: size.row,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
});
