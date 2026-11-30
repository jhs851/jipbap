import { useState } from "react";
import { useRecipeAppliedNotice } from "../assistant/recipe-applied-notice";

/**
 * 이 수정 폼의 레시피가 말로 시키기 적용으로 바뀌었는가 (docs/design-v2.md 18.2).
 * 한 번 바뀌면 이 폼이 닫힐 때까지 남는다 (목록의 완료 알림이 지워져도 폼의 알림은 남는다).
 */
export function useChangedByAssistant(recipeId: string | null): boolean {
  const applied = useRecipeAppliedNotice();
  const [changed, setChanged] = useState(false);
  const hit =
    recipeId !== null && applied?.recipeIds.includes(Number(recipeId)) === true;
  if (hit && !changed) setChanged(true);
  return changed || hit;
}
