import { useQuery } from "@tanstack/react-query";
import type { RecipeListSuccess } from "../../../domain/api-responses.ts";
import type {
  RecipeListItem,
  RecipeListView,
} from "../../../domain/recipe-pool-view.ts";
import { requestApi } from "../api/request-api";

/** 레시피 목록의 캐시 열쇠. 저장·비활성화 뒤 무효로 한다 (4.1 "폼에서 저장하고 돌아오면 다시 불러온다"). */
export const RECIPE_LIST_QUERY_KEY = ["recipes"] as const;

async function fetchRecipeList(): Promise<RecipeListView> {
  const result = await requestApi<RecipeListSuccess>("/api/recipes");
  if (result.kind !== "success")
    throw new Error("레시피 목록을 불러오지 못했다");
  return result.body.view;
}

/** 레시피 목록 (`GET /api/recipes`, docs/api-v2.md 5.3). enabled가 false면 읽지 않는다 (캐시에 있으면 그 값) */
export function useRecipeList(enabled = true) {
  return useQuery({
    queryKey: RECIPE_LIST_QUERY_KEY,
    queryFn: fetchRecipeList,
    enabled,
  });
}

type CountedGroup<T> = T & {
  activeCount: number;
  totalCount: number;
  recipes: readonly RecipeListItem[];
};

function withoutInGroup<T>(
  group: CountedGroup<T>,
  id: number,
): CountedGroup<T> {
  const removed = group.recipes.find((recipe) => recipe.id === id);
  if (removed === undefined) return group;
  return {
    ...group,
    activeCount: group.activeCount - (removed.isActive ? 1 : 0),
    totalCount: group.totalCount - 1,
    recipes: group.recipes.filter((recipe) => recipe.id !== id),
  };
}

/**
 * 삭제(휴지통으로)에 성공한 레시피를 캐시된 목록에서 바로 뺀다 (design-v3 36.1 "목록에서 빠진다").
 * 다시 읽기(invalidate)가 늦거나 실패해도 돌아온 목록에 지운 레시피가 남아 보이지 않게 한다. 다시 읽은 값이 오면 그것으로 바뀐다
 */
export function withoutRecipe(
  view: RecipeListView,
  id: number,
): RecipeListView {
  return {
    ...view,
    groups: view.groups.map((group) => withoutInGroup(group, id)),
    sections: view.sections?.map((section) => withoutInGroup(section, id)),
  };
}
