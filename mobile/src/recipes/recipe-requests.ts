/**
 * 레시피 화면의 API (docs/api-v2.md 5.3): 폼용 재료 목록, 수정용 읽기, 추가, 수정, 비활성화·다시 활성화.
 */
import { useQuery } from "@tanstack/react-query";
import type {
  RecipeEditResponse,
  RecipeFormIngredientsSuccess,
} from "../../../domain/api-responses.ts";
import type { DislikedCheckResult } from "../../../domain/disliked-check.ts";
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
import { timeout } from "../theme/tokens";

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

/**
 * 레시피 추가. idempotencyKey는 폼을 열 때 하나 만들어 저장에 성공할 때까지 같은 값을 보낸다:
 * 시간 초과로 끝났는데 서버에는 저장된 경우 다시 저장해도 같은 레시피가 두 개 생기지 않는다 (api-v2 5.3)
 */
export function addRecipe(
  input: RecipeFormInput,
  idempotencyKey: string,
): Promise<ApiResult<Success<AddRecipeResult>, Refusal<AddRecipeResult>>> {
  return requestApi("/api/recipes", {
    method: "POST",
    body: input,
    rejectionReasons: ["invalid_input"],
    idempotencyKey,
  });
}

/** 폼 하나의 추가 요청 키: 시각 + 무작위 (8~200자 영문·숫자·`-`, api-v2 5.3) */
export function newIdempotencyKey(): string {
  const random = Math.random().toString(36).slice(2, 12);
  return `recipe-add-${Date.now().toString(36)}-${random}`;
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
    rejectionReasons: ["invalid_input", "not_found", "slot_locked", "in_trash"],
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
    rejectionReasons: ["invalid_input", "not_found", "in_trash"],
  });
}

/**
 * 저장 전 싫어하는 재료 검사 (`POST /api/recipes/disliked-check`, design-v3 43장). 걸린 재료 이름(가나다순)을 돌려준다.
 * 걸리지 않음·검사 안 함·검사 못 함·시간 초과(8초)·오류는 모두 빈 목록: 그대로 저장한다 (43.4, 문구 없음)
 */
export async function checkDislikedIngredients(
  ingredients: readonly RecipeLineInput[],
  recipeId: string | null,
): Promise<readonly string[]> {
  const result = await requestApi<Success<DislikedCheckResult>>(
    "/api/recipes/disliked-check",
    {
      method: "POST",
      body: {
        ingredients,
        ...(recipeId === null ? {} : { recipeId: Number(recipeId) }),
      },
      timeoutMs: timeout.dislikeCheck,
    },
  );
  if (result.kind !== "success" || result.body.status !== "found") return [];
  return result.body.ingredients;
}
