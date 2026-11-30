/**
 * 레시피 화면의 API (docs/api-v2.md 5.3): 폼용 재료 목록, 수정용 읽기, 추가, 수정, 비활성화·다시 활성화.
 */
import { useQuery } from "@tanstack/react-query";
import type {
  RecipeEditResponse,
  RecipeFormIngredientsSuccess,
} from "../../../domain/api-responses.ts";
import type {
  AddRecipeResult,
  RecipeFormInput,
  RecipeLineInput,
  SetRecipeActiveResult,
  UpdateRecipeResult,
} from "../../../domain/recipe-input.ts";
import type { EstimateRecipeNutritionResult } from "../../../domain/recipe-nutrition.ts";
import type {
  RecipeEditView,
  RecipeFormIngredient,
} from "../../../domain/recipe-pool-view.ts";
import { type ApiResult, requestApi } from "../api/request-api";

type Success<T> = Extract<T, { ok: true }>;
type Refusal<T> = Extract<T, { ok: false }>;

export const INGREDIENTS_QUERY_KEY = ["ingredients"] as const;
export function recipeQueryKey(recipeId: string) {
  return ["recipe", recipeId] as const;
}

/** 폼용 재료 목록 (`GET /api/ingredients`, 가나다순). 추가 폼이 쓴다 */
export function useFormIngredients(enabled: boolean) {
  return useQuery({
    queryKey: INGREDIENTS_QUERY_KEY,
    enabled,
    queryFn: async (): Promise<readonly RecipeFormIngredient[]> => {
      const result =
        await requestApi<RecipeFormIngredientsSuccess>("/api/ingredients");
      if (result.kind !== "success")
        throw new Error("재료 목록을 불러오지 못했다");
      return result.body.view;
    },
  });
}

/** 수정용 읽기. 없는 레시피면 null (`not_found`) */
export function useRecipeEdit(recipeId: string | null) {
  return useQuery({
    queryKey: recipeQueryKey(recipeId ?? ""),
    enabled: recipeId !== null,
    queryFn: async (): Promise<RecipeEditView | null> => {
      const result = await requestApi<
        Success<RecipeEditResponse>,
        { ok: false; reason: "not_found" }
      >(`/api/recipes/${recipeId}`, { rejectionReasons: ["not_found"] });
      if (result.kind === "rejected") return null;
      if (result.kind !== "success")
        throw new Error("레시피를 불러오지 못했다");
      return result.body.view;
    },
  });
}

export function addRecipe(
  input: RecipeFormInput,
): Promise<ApiResult<Success<AddRecipeResult>, Refusal<AddRecipeResult>>> {
  return requestApi("/api/recipes", {
    method: "POST",
    body: input,
    rejectionReasons: ["invalid_input"],
  });
}

/** 재료로 계산 (`POST /api/recipes/nutrition-estimate`, api-v2 5.3). 아무것도 저장하지 않는다 */
export function estimateNutrition(
  ingredients: readonly RecipeLineInput[],
): Promise<
  ApiResult<
    Success<EstimateRecipeNutritionResult>,
    Refusal<EstimateRecipeNutritionResult>
  >
> {
  return requestApi("/api/recipes/nutrition-estimate", {
    method: "POST",
    body: { ingredients },
    rejectionReasons: ["invalid_input"],
  });
}

export function updateRecipe(
  recipeId: string,
  input: RecipeFormInput,
): Promise<
  ApiResult<Success<UpdateRecipeResult>, Refusal<UpdateRecipeResult>>
> {
  return requestApi(`/api/recipes/${recipeId}`, {
    method: "PUT",
    body: input,
    rejectionReasons: ["invalid_input", "not_found", "slot_locked"],
  });
}

export function setRecipeActive(
  recipeId: string,
  isActive: boolean,
): Promise<
  ApiResult<Success<SetRecipeActiveResult>, Refusal<SetRecipeActiveResult>>
> {
  return requestApi(`/api/recipes/${recipeId}/active`, {
    method: "PUT",
    body: { isActive },
    rejectionReasons: ["invalid_input", "not_found"],
  });
}
