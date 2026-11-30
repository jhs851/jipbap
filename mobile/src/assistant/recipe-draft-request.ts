/**
 * 대화가 돌려준 레시피 초안을 레시피 추가 폼에 건넨다 (docs/design-v2.md 19.2, api-v2 10.8).
 * 받은 곳(대화 시트)과 들어주는 곳(레시피 추가 폼, F2-26)이 달라 이 작은 저장소로 건넨다 (plan-day-request.ts와 같은 방식).
 */
import type { RecipeDraft } from "../../../domain/recipe-draft.ts";

let pending: RecipeDraft | null = null;

export function requestRecipeDraft(draft: RecipeDraft): void {
  pending = draft;
}

/** 들어온 초안을 꺼낸다 (한 번만). 없으면 null */
export function takeRecipeDraft(): RecipeDraft | null {
  const draft = pending;
  pending = null;
  return draft;
}
