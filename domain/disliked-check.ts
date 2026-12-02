/**
 * 손으로 만든 레시피의 싫어하는 재료 검사 (v3 B3-28, B-4, design-v3 43장). 결과 타입과 순수 함수만 둔다.
 *
 * - 레시피 폼의 저장 전에 앱이 부른다. 막지 않는다 (SPEC 3장 "앱이 막지는 않고"): 걸리면 앱이 확인을 보이고, 저장은 따로 부른다.
 * - AI가 켜지고 첫 사용 동의를 마친 사용자만 AI로 검사한다 (290행). 그 밖, 싫어하는 재료 문장이 빔, 재료 줄이 그대로인 수정은
 *   AI를 부르지 않고 "검사 안 함"이다.
 * - 판정 실패(시간 초과, AI 오류, 이상한 응답, 서버에 AI 키 없음)는 "검사 못 함"이고 앱은 그대로 저장한다.
 */

/** 판정을 기다리는 시간 한도 (B3-28 4번). 앱의 토큰 timeout.dislikeCheck도 이 값이다 (design-v3 43.2, designer 가정 8초). */
export const DISLIKED_CHECK_TIMEOUT_MS = 8_000;

/** AI를 부르지 않은 이유. */
export const DISLIKED_CHECK_SKIPS = [
  /** AI가 꺼져 있다 */
  "ai_disabled",
  /** AI 첫 사용 동의 전이거나 동의를 거뒀다 */
  "ai_consent_required",
  /** 설정의 싫어하는 재료 문장이 비어 있다 */
  "no_disliked_text",
  /** 수정인데 재료 줄(재료 종류)이 그대로다. 분량만 바꾼 것도 그대로다 (design-v3 43.1 3번) */
  "ingredients_unchanged",
  /** 재료 줄이 하나도 없다 */
  "no_ingredients",
] as const;
export type DislikedCheckSkip = (typeof DISLIKED_CHECK_SKIPS)[number];

export type DislikedCheckResult =
  | {
      ok: true;
      /**
       * - found: 걸린 재료가 있다 (ingredients, 레시피 폼의 재료 이름 그대로, 가나다순)
       * - clean: 걸린 재료가 없다
       * - not_checked: AI를 부르지 않았다 (skipped가 이유). 앱은 확인 없이 저장한다
       * - failed: 판정을 하지 못했다 (시간 초과, AI 오류, 이상한 응답, 서버에 키 없음). 앱은 확인 없이 저장한다
       */
      status: "found" | "clean" | "not_checked" | "failed";
      ingredients: string[];
      skipped: DislikedCheckSkip | null;
    }
  /** invalid_input: 본문이 객체가 아니거나 재료 줄 모양이 틀림. not_found: 수정할 레시피가 없음(다른 사람의 레시피 포함). */
  | { ok: false; reason: "invalid_input" | "not_found" };

/** 재료 종류가 바뀌었는가: 기존 재료 id 묶음이 다르거나 새 재료 줄이 있다. 분량은 보지 않는다. */
export function ingredientsChanged(
  storedIds: readonly number[],
  lines: readonly (
    | { kind: "existing"; ingredientId: number }
    | { kind: "new" }
  )[],
): boolean {
  if (lines.some((line) => line.kind === "new")) return true;
  const now = new Set(
    lines.flatMap((line) =>
      line.kind === "existing" ? [line.ingredientId] : [],
    ),
  );
  const before = new Set(storedIds);
  return now.size !== before.size || [...now].some((id) => !before.has(id));
}
