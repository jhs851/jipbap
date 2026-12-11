/**
 * 재료 지우기·단위 바꾸기를 실제로 하고 결과대로 화면을 옮긴다 (design-v3 58.5·58.6-5 결과 표).
 * 확인 화면과 짧은 경고창(쓰는 레시피 없음)이 함께 쓴다. 그 자리에 남으면 실패 문구(없으면 null), 떠나야 하면 갈 곳을 돌려준다.
 * 떠나는 것은 부르는 쪽이 leaveTo로 한다 (확인 화면은 처리 중 막힘(usePreventRemove)을 푼 다음 그리기 뒤에 떠난다).
 */
import type { QueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import type { IngredientUnit } from "../../../domain/ingredient.ts";
import { SAVE_FAILED } from "../plan/plan-messages";
import { haptic } from "../theme/tokens";
import { unitChangedNotice } from "./change-confirm-text";
import {
  ALREADY_DELETED,
  CANNOT_NOW,
  deletedNotice,
  onlyIngredientFailure,
} from "./ingredient-messages";
import { setIngredientNotice, setManageListNotice } from "./ingredient-notice";
import {
  changeIngredientUnit,
  deleteIngredient,
  refreshAfterIngredientWrite,
} from "./ingredient-requests";

const MANAGE_LIST = "/settings/ingredients";

/** list: 재료 관리 목록으로 (지우기 성공·not_found), ingredient: 재료 화면으로 (단위 바꾸기 성공) */
export type LeaveTo = "list" | "ingredient";
export type PerformResult =
  | { kind: "stay"; failure: string | null }
  | { kind: "leave"; to: LeaveTo };

export function leaveTo(to: LeaveTo): void {
  if (to === "list") router.dismissTo(MANAGE_LIST);
  else router.back();
}

/** 다른 기기에서 지운 재료 (`not_found`): 재료 관리 목록으로 돌아가 알림. 진동 없음 */
export function markDeletedElsewhere(queryClient: QueryClient): PerformResult {
  refreshAfterIngredientWrite(queryClient);
  setManageListNotice({ kind: "notice", text: ALREADY_DELETED });
  return { kind: "leave", to: "list" };
}

const stay = (failure: string | null): PerformResult => ({
  kind: "stay",
  failure,
});

export async function performDelete(
  queryClient: QueryClient,
  ingredient: { id: number; name: string },
): Promise<PerformResult> {
  const outcome = await deleteIngredient(ingredient.id);
  if (outcome.kind === "success") {
    refreshAfterIngredientWrite(queryClient);
    haptic.success();
    setManageListNotice({
      kind: "done",
      text: deletedNotice(
        ingredient.name,
        outcome.body.recalculatedCount,
        outcome.body.keptCount,
      ),
    });
    return { kind: "leave", to: "list" };
  }
  if (outcome.kind === "unexpected") {
    // 서버에서는 지워졌을 수도 있어 목록을 조용히 다시 읽는다 (v2 1.17). 화면은 그대로
    refreshAfterIngredientWrite(queryClient);
    haptic.error();
    return stay(SAVE_FAILED);
  }
  const refusal = outcome.body;
  if (refusal.reason === "not_found") return markDeletedElsewhere(queryClient);
  haptic.error();
  if (refusal.reason === "only_ingredient" && "recipes" in refusal) {
    return stay(
      onlyIngredientFailure(
        ingredient.name,
        refusal.recipes.map((recipe) => recipe.name),
      ),
    );
  }
  return stay(CANNOT_NOW);
}

/**
 * 단위 바꾸기. fromConfirm이면 성공 때 재료 화면으로 돌아간다 (경고창에서 시작했으면 이미 재료 화면이다).
 * 같은 단위(changed: false)면 알림 줄·진동 없이 다시 읽기만 한다 (58.6-1).
 */
export async function performUnitChange(
  queryClient: QueryClient,
  ingredient: { id: number; from: IngredientUnit | null },
  to: IngredientUnit | null,
  fromConfirm: boolean,
): Promise<PerformResult> {
  const outcome = await changeIngredientUnit(ingredient.id, to);
  if (outcome.kind === "success") {
    refreshAfterIngredientWrite(queryClient);
    const body = outcome.body;
    if (body.changed) {
      haptic.success();
      setIngredientNotice({
        kind: "done",
        text: unitChangedNotice(
          ingredient.from,
          to,
          body.recipeCount,
          body.keptCount,
        ),
      });
    }
    return fromConfirm ? { kind: "leave", to: "ingredient" } : stay(null);
  }
  if (outcome.kind === "unexpected") {
    refreshAfterIngredientWrite(queryClient);
    haptic.error();
    return stay(SAVE_FAILED);
  }
  if (outcome.body.reason === "not_found") {
    return markDeletedElsewhere(queryClient);
  }
  haptic.error();
  return stay(CANNOT_NOW);
}
