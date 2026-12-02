/**
 * v2 P1 일요일 초안 (B2-15). 순수한 값·타입·함수만 둔다. 예약 작업과 저장은 data/sunday-draft.ts가 한다.
 *
 * - 일요일 한국 시간 15시에 다음 주 초안을 만든다. 로컬 알림은 16시다 (v2 Q28).
 * - 다음 주 식단이 이미 있으면(초안이든 확정이든) 건드리지 않는다 (v2 Q29). 그래서 두 번 돌아도 초안은 하나다 (B2-15 5번).
 * - 생성은 평가 반영(B2-14)을 쓴다.
 * - 싫어하는 재료(자유 문장)가 든 레시피는 이 초안에서만 뺀다 (v2 Q32). 문장 해석은 AI가 한다:
 *   AI 판정은 DislikedRecipeJudge 모양으로 끼우고, 결과는 "뺄 레시피 id 목록"이다.
 *   수동 새로 짜기(4.2)에는 쓰지 않는다 (Q21 그대로).
 * - 싫어하는 재료를 빼지 못해도 초안은 만든다 (172·194행). 판정이 실패했거나(AI 서비스 오류, 답의 형식이 틀림,
 *   서버에 AI 키가 없음) 빼고 나니 생성이 거절되면 빼지 않은 풀로 만들고, 그 사실을 식단에 남겨 앱이 알린다 (B2-15 9·10번).
 */
import { addDays, weekStartOf } from "./date.ts";
import type { PoolRecipe, RecipeMeal } from "./recipe.ts";

/**
 * 일요일 초안이 싫어하는 재료를 빼지 못하고 만들어진 이유 (B2-15 9·10번). 식단에 남겨 앱이 알린다 (D2-08 4번).
 * - judge_failed: 판정을 하지 못했다 (AI 서비스 오류, 답의 형식이 틀림, 서버에 AI 키가 없음).
 * - too_few_recipes: 판정은 했지만 빼고 나니 생성이 거절됐다 (점심·저녁 활성 레시피가 2개 미만 등). 빼지 않은 풀로 만들었다.
 * 문장이 비어 있어 뺄 것이 없을 때는 이유가 없다 (null).
 */
export const DISLIKED_NOT_EXCLUDED_REASONS = [
  "judge_failed",
  "too_few_recipes",
] as const;
export type DislikedNotExcludedReason =
  (typeof DISLIKED_NOT_EXCLUDED_REASONS)[number];

/** 초안을 만드는 주: 오늘이 속한 주의 다음 주 월요일. 일요일 2026-12-06이면 2026-12-07이다. */
export function sundayDraftWeekOf(today: string): string {
  return addDays(weekStartOf(today), 7);
}

/** AI 판정에 넘기는 레시피 하나: 이름과 재료 이름. */
export type DislikedJudgeRecipe = {
  id: number;
  name: string;
  meal: RecipeMeal;
  ingredientNames: readonly string[];
};

/**
 * 싫어하는 재료 판정 (AI, B2-17 이후). 문장과 활성 레시피를 받아, 문장에 걸리는 레시피의 id를 돌려준다.
 * - ok: false는 판정을 하지 못했다는 뜻이다 (AI 서비스 실패, 시간 초과, 답의 형식이 틀림 등).
 *   그때는 빼지 않고 만들고 judge_failed를 남긴다 (172행, B2-15 9번).
 * - 돌려준 id 중 활성 레시피가 아닌 것은 무시한다.
 */
export type DislikedRecipeJudge = (input: {
  dislikedText: string;
  recipes: readonly DislikedJudgeRecipe[];
}) => Promise<
  { ok: true; excludedRecipeIds: readonly number[] } | { ok: false }
>;

/** 판정 결과로 풀에서 레시피를 뺀다. 빼는 것은 비활성으로 바꾸는 것과 같다 (생성은 활성 레시피만 쓴다). 순수 함수다. */
export function excludeRecipes(
  recipes: readonly PoolRecipe[],
  excludedRecipeIds: readonly number[],
): PoolRecipe[] {
  const excluded = new Set(excludedRecipeIds);
  return recipes.map((recipe) =>
    excluded.has(recipe.id) ? { ...recipe, isActive: false } : recipe,
  );
}
