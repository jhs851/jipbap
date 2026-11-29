/**
 * v2 D1 싫어하는 재료 문장 (B2-12, v2 Q21). 설정의 자유 문장 한 칸이다. 값과 검사만 둔다.
 *
 * - 레시피 폼의 안내 문구와 AI 레시피 초안(A2)이 이 문장을 읽는다. 식단 생성·교체 후보에는 쓰지 않는다 (v2 Q21, Q32).
 * - 저장은 v1 설정(칼로리·단백질·치팅)과 따로 한다. 웹 설정 화면은 v1 네 항목만 저장하므로 이 문장을 지우지 않는다.
 */

/** 문장의 최대 길이 (글자 수, 앞뒤 공백을 뗀 뒤). 심바의 문장(SPEC 3장)은 120자 안쪽이다. DB 검사와 같은 값이다. */
export const DISLIKED_INGREDIENTS_MAX_LENGTH = 500;

/**
 * 저장 거절의 항목별 오류 코드.
 * - not_text: 문장이 글자가 아님 (빠졌거나 숫자·null 등)
 * - too_long: 최대 길이를 넘음
 */
export const DISLIKED_INGREDIENTS_ERROR_CODES = [
  "not_text",
  "too_long",
] as const;
export type DislikedIngredientsErrorCode =
  (typeof DISLIKED_INGREDIENTS_ERROR_CODES)[number];

/** 저장 입력. 앱이 보내는 본문 `{ text }` 그대로다. */
export type SaveDislikedIngredientsInput = { text: string };

/** 싫어하는 재료 문장 저장(data/settings.ts의 saveDislikedIngredients)의 결과. */
export type SaveDislikedIngredientsResult =
  /** dislikedIngredients: 저장된 문장 (앞뒤 공백을 뗀 값). */
  | { ok: true; dislikedIngredients: string }
  | {
      ok: false;
      reason: "invalid_input";
      errors: [{ field: "text"; code: DislikedIngredientsErrorCode }];
    };

export type ParseDislikedIngredientsResult =
  | { ok: true; text: string }
  | Extract<SaveDislikedIngredientsResult, { ok: false }>;

/** 글자 수. 한글·이모지를 한 글자로 센다 (DB의 char_length와 같은 셈). */
function countCharacters(text: string): number {
  return [...text].length;
}

/** 입력에서 문장을 꺼내 검사한다. 앞뒤 공백을 떼고, 빈 문장도 받는다 (B2-12 2번). */
export function parseDislikedIngredientsInput(
  input: unknown,
): ParseDislikedIngredientsResult {
  const text =
    typeof input === "object" && input !== null
      ? (input as Record<string, unknown>).text
      : undefined;
  if (typeof text !== "string") {
    return {
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "text", code: "not_text" }],
    };
  }
  const trimmed = text.trim();
  if (countCharacters(trimmed) > DISLIKED_INGREDIENTS_MAX_LENGTH) {
    return {
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "text", code: "too_long" }],
    };
  }
  return { ok: true, text: trimmed };
}
