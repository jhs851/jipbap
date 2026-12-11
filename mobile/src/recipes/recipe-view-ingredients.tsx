import { StyleSheet, Text } from "react-native";
import type {
  RecipeDetail,
  RecipeFormIngredient,
} from "../../../domain/recipe-pool-view.ts";
import { formatAmount } from "../shopping/shopping-format";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormGroup } from "../ui/form-group";
import { ValueRow } from "../ui/value-row";
import { BLANK_PILL } from "./blank-amount-messages";

type RecipeViewIngredientsProps = {
  recipe: RecipeDetail;
  /** 재료 이름·단위를 찾을 목록 (한 개 읽기의 ingredients) */
  ingredients: readonly RecipeFormIngredient[];
};

/**
 * 레시피 보기의 재료 (design-v3 42.2 5번): 재료마다 칸 하나, 왼쪽 이름 오른쪽 분량(`400 g`, `1개`, `30 ml`, 분량 없음).
 * 순서는 레시피 폼의 재료 순서. 두 끼면 머리말 "재료 (두 끼 몫)". 쿠팡 검색어·재료 영양은 보이지 않는다.
 */
export function RecipeViewIngredients({
  recipe,
  ingredients,
}: RecipeViewIngredientsProps) {
  const colors = useColors();
  const header = recipe.twoMeals === true ? "재료 (두 끼 몫)" : "재료";
  if (recipe.lines.length === 0) {
    return (
      <FormGroup header={header}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.empty, { color: colors.inkMuted }]}
        >
          재료가 없습니다.
        </Text>
      </FormGroup>
    );
  }
  return (
    <FormGroup header={header}>
      {recipe.lines.map((line) => {
        const ingredient = ingredients.find(
          (item) => item.id === line.ingredientId,
        );
        // 분량 빈 줄은 "분량 빔" — 분량 없는 재료의 "분량 없음"과 글자로 갈린다 (58.7-3)
        const amount =
          line.amountBlank === true
            ? BLANK_PILL
            : line.amount === null || ingredient?.unit == null
              ? "분량 없음"
              : formatAmount(line.amount, ingredient.unit);
        return (
          <ValueRow
            key={line.ingredientId}
            label={ingredient?.name ?? ""}
            value={amount}
          />
        );
      })}
    </FormGroup>
  );
}

const styles = StyleSheet.create({
  empty: {
    ...font.body,
    minHeight: size.row,
    paddingHorizontal: space.md,
    paddingVertical: size.valueRowInset,
  },
});
