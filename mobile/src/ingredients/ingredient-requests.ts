/**
 * 재료 관리의 API (docs/api-v3.md 13.2~13.4, design-v3 58장): 목록, 재료 하나, 지우기·단위 바꾸기와 그 미리 보기.
 * 바꾸는 쪽은 쓰기 뒤에 레시피·장보기·설정 캐시를 무효로 한다 (refreshAfterIngredientWrite).
 */
import { type QueryClient, useQuery } from "@tanstack/react-query";
import type {
  ChangeIngredientUnitResponse,
  DeleteIngredientResponse,
  IngredientDeletePreviewResponse,
  IngredientDetailResponse,
  IngredientManageListResponse,
  UnitChangePreviewResponse,
} from "../../../domain/api-responses.ts";
import type { IngredientUnit } from "../../../domain/ingredient.ts";
import type { IngredientDetailView } from "../../../domain/ingredient-manage.ts";
import { type ApiResult, requestApi } from "../api/request-api";
import { INGREDIENTS_QUERY_KEY } from "../recipes/recipe-requests";
import { RECIPE_TRASH_QUERY_KEY } from "../recipes/recipe-trash-requests";
import { RECIPE_LIST_QUERY_KEY } from "../recipes/use-recipe-list";
import { STAPLES_QUERY_KEY } from "../settings/settings-requests";

type Success<T> = Extract<T, { ok: true }>;
type Refusal<T> = Extract<T, { ok: false; reason: string }>;

export const INGREDIENT_MANAGE_QUERY_KEY = ["ingredient-manage"] as const;
export function ingredientQueryKey(ingredientId: string) {
  return ["ingredient-manage", ingredientId] as const;
}

/** 재료 관리 목록 (`GET /api/ingredients/manage`). 카테고리 순서 뒤 이름순 */
export function useIngredientManageList() {
  return useQuery({
    queryKey: INGREDIENT_MANAGE_QUERY_KEY,
    queryFn: async () => {
      const result = await requestApi<Success<IngredientManageListResponse>>(
        "/api/ingredients/manage",
      );
      if (result.kind !== "success") {
        throw new Error("재료 목록을 불러오지 못했다");
      }
      return result.body.view.ingredients;
    },
  });
}

/** 재료 하나 (`GET /api/ingredients/{id}`). 없는 재료면 null (`not_found`, 다른 기기에서 지움) */
export function useIngredientDetail(ingredientId: string) {
  return useQuery({
    queryKey: ingredientQueryKey(ingredientId),
    queryFn: async (): Promise<IngredientDetailView | null> => {
      const result = await requestApi<
        Success<IngredientDetailResponse>,
        Refusal<IngredientDetailResponse>
      >(`/api/ingredients/${ingredientId}`, {
        rejectionReasons: ["not_found", "invalid_input"],
      });
      if (result.kind === "rejected") return null;
      if (result.kind !== "success") throw new Error("재료를 불러오지 못했다");
      return result.body.view;
    },
  });
}

/** 지우기 미리 보기 (B3-67 2번). 아무것도 바꾸지 않는다. 시간 한도 timeout.read */
export function fetchDeletePreview(
  ingredientId: number,
): Promise<
  ApiResult<
    Success<IngredientDeletePreviewResponse>,
    Refusal<IngredientDeletePreviewResponse>
  >
> {
  return requestApi(`/api/ingredients/${ingredientId}/delete-preview`, {
    rejectionReasons: ["not_found", "invalid_input"],
  });
}

/** 지우기 (`DELETE /api/ingredients/{id}`). 시간 한도 timeout.write */
export function deleteIngredient(
  ingredientId: number,
): Promise<
  ApiResult<
    Success<DeleteIngredientResponse>,
    Refusal<DeleteIngredientResponse>
  >
> {
  return requestApi(`/api/ingredients/${ingredientId}`, {
    method: "DELETE",
    rejectionReasons: ["not_found", "only_ingredient", "invalid_input"],
  });
}

/** 단위 바꾸기 미리 보기 (B3-68 2번). 분량 없음은 주소에서 `none` */
export function fetchUnitPreview(
  ingredientId: number,
  unit: IngredientUnit | null,
): Promise<
  ApiResult<
    Success<UnitChangePreviewResponse>,
    Refusal<UnitChangePreviewResponse>
  >
> {
  const value = encodeURIComponent(unit ?? "none");
  return requestApi(
    `/api/ingredients/${ingredientId}/unit-preview?unit=${value}`,
    {
      rejectionReasons: ["not_found", "invalid_input"],
    },
  );
}

/** 단위 바꾸기 (`PUT /api/ingredients/{id}/unit`). 분량 없음은 본문에서 null */
export function changeIngredientUnit(
  ingredientId: number,
  unit: IngredientUnit | null,
): Promise<
  ApiResult<
    Success<ChangeIngredientUnitResponse>,
    Refusal<ChangeIngredientUnitResponse>
  >
> {
  return requestApi(`/api/ingredients/${ingredientId}/unit`, {
    method: "PUT",
    body: { unit },
    rejectionReasons: [
      "not_found",
      "invalid_input",
      "unsupported_media_type",
      "payload_too_large",
    ],
  });
}

/**
 * 지우기·단위 바꾸기 뒤: 레시피 줄·영양 값, 장보기, 상시 재고, 폼 재료 목록이 바뀐다 (58.5 "다시 나타날 때 다시 읽어 바뀌어 보인다").
 * 식단 화면의 하루 판정도 레시피 영양 값을 쓰므로 함께 무효로 한다 (B3-67 3-2).
 */
export function refreshAfterIngredientWrite(queryClient: QueryClient): void {
  for (const queryKey of [
    INGREDIENT_MANAGE_QUERY_KEY,
    INGREDIENTS_QUERY_KEY,
    RECIPE_LIST_QUERY_KEY,
    RECIPE_TRASH_QUERY_KEY,
    STAPLES_QUERY_KEY,
    ["recipe"],
    ["week-plan"],
    ["shopping-list"],
  ]) {
    queryClient.invalidateQueries({ queryKey });
  }
}
