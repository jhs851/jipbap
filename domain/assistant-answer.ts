/**
 * T1 묻는 말에 답하기 (B2-30, docs/api-v2.md 10.11)의 답 검사. 순수한 값과 함수만 둔다.
 *
 * AI가 쓴 답에 나온 숫자가 이번 문장에서 읽은 값(읽기 도구 결과, 문맥, 사용자 문장)에 있는지 본다 (B2-30 6번).
 * 없는 숫자가 하나라도 있으면 답을 내보내지 않는다. 숫자를 지어낸 답(예: 단백질 152 g인데 155 g이라고 함)을 막는다.
 * 날짜("2026-12-09", "12월 9일")의 숫자도 읽은 값의 날짜에서 나오므로 같은 방법으로 통과한다.
 */

/** 답의 최대 글자 수. 넘으면 내보내지 않는다 (화면의 답 영역, 질문 하나의 답으로 충분한 길이). */
export const ASSISTANT_ANSWER_MAX_LENGTH = 1_000;

/**
 * 읽은 값에 없어도 되는 작은 수. 날 수·끼니 수처럼 답이 세어서 말하는 수다 ("모자란 날은 2일").
 * 한 주는 7일이라 7까지다. 그보다 큰 수(칼로리·단백질·분량)는 읽은 값에 있어야 한다.
 */
const COUNT_MAX = 7;

/** 숫자 하나: 1,685 / 148.5 / 510 / 09. 쉼표는 세 자리 묶음일 때만 숫자의 일부다. 말로 시키기 기록의 가림(domain/assistant-log.ts)도 같은 숫자를 읽는다. */
export const NUMBER_PATTERN = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;

/** 글 안의 숫자를 모두 꺼낸다. "09"는 9, "1,685"는 1685, "148.50"은 148.5다. */
export function numbersIn(text: string): number[] {
  return [...text.matchAll(NUMBER_PATTERN)].map((match) =>
    Number(match[0].replaceAll(",", "")),
  );
}

export type AnswerCheck =
  | { ok: true; text: string }
  | {
      ok: false;
      reason: "empty" | "too_long" | "unverified_numbers";
      numbers: readonly number[];
    };

/**
 * 답을 검사한다. sources는 이번 문장에서 AI에게 보여 준 글(읽기 도구 결과 JSON, 문맥, 사용자 문장)이다.
 * 앞뒤 공백을 뗀 답을 돌려준다. 거절이면 읽은 값에 없던 숫자를 함께 준다 (테스트·로그용, 답 글자는 남기지 않는다).
 */
export function checkAssistantAnswer(
  answer: string,
  sources: readonly string[],
): AnswerCheck {
  const text = answer.trim();
  if (text === "") return { ok: false, reason: "empty", numbers: [] };
  if ([...text].length > ASSISTANT_ANSWER_MAX_LENGTH) {
    return { ok: false, reason: "too_long", numbers: [] };
  }
  const known = new Set(sources.flatMap(numbersIn));
  const unknown = numbersIn(text).filter(
    (value) =>
      !known.has(value) && !(Number.isInteger(value) && value <= COUNT_MAX),
  );
  if (unknown.length > 0) {
    return { ok: false, reason: "unverified_numbers", numbers: unknown };
  }
  return { ok: true, text };
}
