import { useQueryClient } from "@tanstack/react-query";
import type { AssistantProposalLine } from "../../../domain/assistant-action.ts";
import { weekStartOf } from "../../../domain/date.ts";
import type { Slot } from "../../../domain/recipe.ts";
import type { WeekPlanView } from "../../../domain/week-plan-view.ts";
import { weekPlanQueryKey } from "../plan/use-week-plan";
import { useFormIngredients } from "../recipes/recipe-requests";
import { useRecipeList } from "../recipes/use-recipe-list";
import type { LineFormatContext } from "./assistant-line-format";
import type { EntityNames } from "./assistant-settings-format";

/**
 * 할 일 줄의 글자에 필요한 것 (말로 시키기 시트 16.4, 대화 기록 46.3).
 * 설정·레시피 줄의 이름은 줄에 id만 와서(18.1) 그런 줄이 있을 때만 레시피·재료 목록을 읽는다.
 * 평가 줄의 메뉴 이름은 이미 읽어 둔 그 주 식단에서 찾는다 (없으면 null).
 */
export function useLineFormat(
  lines: readonly AssistantProposalLine[],
  today: string,
): LineFormatContext {
  const queryClient = useQueryClient();
  const recipeList = useRecipeList(
    lines.some((line) => line.preview.action.type === "set_recipe_active"),
  ).data;
  const ingredients = useFormIngredients(
    lines.some((line) =>
      ["set_staple", "set_ingredient_query"].includes(line.preview.action.type),
    ),
  ).data;
  const names: EntityNames = {
    recipeName: (id) =>
      recipeList?.groups
        .flatMap((group) => group.recipes)
        .find((recipe) => recipe.id === id)?.name ?? null,
    ingredientName: (id) =>
      ingredients?.find((item) => item.id === id)?.name ?? null,
  };
  const recipeNameOf = (date: string, slot: Slot) => {
    const day = queryClient
      .getQueryData<WeekPlanView>(weekPlanQueryKey(weekStartOf(date)))
      ?.plan?.days.find((item) => item.date === date);
    const meal = day?.meals.find((item) => item.slot === slot);
    return meal?.kind === "recipe" ? meal.recipe.name : null;
  };
  return { today, recipeNameOf, names };
}
