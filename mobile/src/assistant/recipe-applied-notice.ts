/**
 * 대화로 레시피 줄을 적용한 뒤의 알림 (docs/design-v2.md 18.2): 레시피 목록 위 완료 알림,
 * 그 레시피의 수정 폼이 열려 있으면 폼 맨 위 알림(warn).
 */
import { createAppliedNoticeStore } from "./applied-notice-store";

type RecipeAppliedNotice = {
  /** 목록 위 완료 알림 */
  text: string;
  /** 적용으로 바뀐 레시피 */
  recipeIds: readonly number[];
};

const store = createAppliedNoticeStore<RecipeAppliedNotice>();

export const setRecipeAppliedNotice = store.set;
export const clearRecipeAppliedNotice = store.clear;
export const useRecipeAppliedNotice = store.use;
