/**
 * 재료 화면의 쓰는 레시피 칸에서 연 수정 폼이 무엇을 하고 돌아왔는지 (design-v3 58.3-1 "돌아온 뒤 스크롤").
 * 폼(설정 스택의 ingredient-recipe 경로)이 성공하면 적고, 재료 화면이 다시 나타날 때 한 번 꺼내 쓴다.
 */
export type IngredientReturn =
  /** 저장·비활성화·다시 활성화: 누른 레시피 칸 */
  | { kind: "row"; recipeId: number }
  /** 삭제: 칸이 없어졌으므로 쓰는 레시피 머리말 */
  | { kind: "deleted" };

let pending: IngredientReturn | null = null;

export function setIngredientReturn(next: IngredientReturn): void {
  pending = next;
}

/** 적힌 것을 꺼내고 지운다. 뒤로(고친 것 없음·버리기) 돌아왔으면 null */
export function takeIngredientReturn(): IngredientReturn | null {
  const taken = pending;
  pending = null;
  return taken;
}
