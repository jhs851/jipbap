/**
 * 레시피 삭제(서버 낱말 "숨기기")와 휴지통의 API (docs/api-v3.md 6.1·6.2, design-v3 36장):
 * 삭제·되살리기, 휴지통 목록, 완전히 삭제, 삭제 전 기준 조합 수.
 */
import { useQuery } from "@tanstack/react-query";
import type {
  HidePreviewResponse,
  RecipeTrashSuccess,
} from "../../../domain/api-responses.ts";
import type { HidePreview } from "../../../domain/daily-combos.ts";
import type {
  PurgeRecipeResult,
  RecipeTrashView,
  SetRecipeHiddenResult,
} from "../../../domain/recipe-trash.ts";
import { type ApiResult, requestApi } from "../api/request-api";
import { timeout } from "../theme/tokens";

type Success<T> = Extract<T, { ok: true }>;
type Refusal<T> = Extract<T, { ok: false }>;

/** 휴지통 목록의 캐시 열쇠. 삭제·되살리기·완전히 삭제 뒤 무효로 한다 (레시피 목록의 휴지통 칸도 이 값을 쓴다) */
export const RECIPE_TRASH_QUERY_KEY = ["recipe-trash"] as const;

async function fetchRecipeTrash(): Promise<RecipeTrashView> {
  const result = await requestApi<RecipeTrashSuccess>("/api/recipes/trash");
  if (result.kind !== "success") throw new Error("휴지통을 불러오지 못했다");
  return result.body.view;
}

/** 휴지통 목록 (`GET /api/recipes/trash`). 삭제한 시각이 늦은 것부터 온다 */
export function useRecipeTrash() {
  return useQuery({
    queryKey: RECIPE_TRASH_QUERY_KEY,
    queryFn: fetchRecipeTrash,
  });
}

/** 삭제(hidden true)·되살리기(false). 이미 그 상태여도 성공이다 (api-v3 6.1) */
export function setRecipeHidden(
  recipeId: string | number,
  hidden: boolean,
): Promise<
  ApiResult<Success<SetRecipeHiddenResult>, Refusal<SetRecipeHiddenResult>>
> {
  return requestApi(`/api/recipes/${recipeId}/hidden`, {
    method: "PUT",
    body: { hidden },
    rejectionReasons: ["invalid_input", "not_found"],
  });
}

/** 완전히 삭제 (`DELETE /api/recipes/{id}`). 휴지통에 있고 쓰인 적 없는 레시피만 (api-v3 6.2) */
export function purgeRecipe(
  recipeId: number,
): Promise<ApiResult<Success<PurgeRecipeResult>, Refusal<PurgeRecipeResult>>> {
  return requestApi(`/api/recipes/${recipeId}`, {
    method: "DELETE",
    rejectionReasons: ["not_found", "not_in_trash", "recipe_in_use"],
  });
}

/**
 * 삭제하면 기준 조합 수가 몇이 되는지 (`GET …/hide-preview`). 확인 창 앞에서 timeout.comboPreview(5초)까지만 기다린다.
 * 답이 없거나 읽지 못하면 null: 확인 창은 숫자 없이 뜬다 (design-v3 36.1·36.2)
 */
export async function fetchHidePreview(
  recipeId: string,
): Promise<HidePreview | null> {
  const result = await requestApi<Success<HidePreviewResponse>>(
    `/api/recipes/${recipeId}/hide-preview`,
    {
      timeoutMs: timeout.comboPreview,
    },
  );
  return result.kind === "success" ? result.body.view : null;
}
