/**
 * 대화가 돌려준 레시피 초안을 레시피 추가 폼에 건넨다 (docs/design-v2.md 19.2, api-v2 10.8).
 * 받은 곳(대화 시트)과 들어주는 곳(레시피 추가 폼, F2-26)이 달라 이 작은 저장소로 건넨다 (plan-day-request.ts와 같은 방식).
 * 폼은 처음 그릴 때 보고(peek), 그린 뒤 치운다(clear). 그리기가 두 번 돌아도 같은 초안을 본다.
 */
import type { RecipeDraft } from "../../../domain/recipe-draft.ts";

let pending: RecipeDraft | null = null;

export function requestRecipeDraft(draft: RecipeDraft): void {
  pending = draft;
}

/** 들어온 초안 (치우지 않는다). 없으면 null */
export function peekRecipeDraft(): RecipeDraft | null {
  return pending;
}

/** 그 초안을 폼이 받았으면 치운다 (그사이 새 초안이 들어왔으면 그대로 둔다) */
export function clearRecipeDraft(draft: RecipeDraft): void {
  if (pending === draft) pending = null;
}
