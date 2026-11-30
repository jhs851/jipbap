import { useQuery } from "@tanstack/react-query";
import type { RecipeListSuccess } from "../../../domain/api-responses.ts";
import type { RecipeListView } from "../../../domain/recipe-pool-view.ts";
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
