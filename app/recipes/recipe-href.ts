/** 레시피 화면의 주소 (docs/design.md 1.1: 폼 주소는 fe가 정한다) */
export const RECIPE_ID_PARAM = "id";

export const RECIPE_LIST_HREF = "/recipes";
export const NEW_RECIPE_HREF = "/recipes/new";

/** 수정 폼: `/recipes/edit?id=12` */
export function editRecipeHref(recipeId: number) {
  return `/recipes/edit?${RECIPE_ID_PARAM}=${recipeId}`;
}
