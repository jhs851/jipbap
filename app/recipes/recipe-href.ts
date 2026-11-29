/** 레시피 화면의 주소 (docs/design.md 1.1: 폼 주소는 fe가 정한다. 수정 주소 모양은 심바 결정, docs/decisions.md) */
export const RECIPE_LIST_HREF = "/recipes";
export const NEW_RECIPE_HREF = "/recipes/new";

/** 수정 폼: `/recipes/12` */
export function editRecipeHref(recipeId: number) {
  return `/recipes/${recipeId}`;
}
