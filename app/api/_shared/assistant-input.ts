/**
 * 대화 입력 본문 `{ text, viewedWeek, selectedDay, features }`을 읽는다 (B2-19 docs/api-v2.md 10.7, 이어 말하기 B3-38 api-v3 8.5).
 * 첫 문장(`POST /api/assistant/proposals`)과 이어 말하기(`POST /api/conversations/{id}/messages`)가 같은 모양을 받는다.
 * - text는 앞뒤 공백을 뗀 뒤 1~4,000자, viewedWeek는 월요일 날짜, selectedDay는 날짜나 null. 모양이 틀리면 null(부르는 쪽이 400 invalid_input).
 * - features는 앱이 그릴 줄 아는 기능 (선택). 글자 배열이 아니면 없는 것으로 본다.
 */
import { ASSISTANT_TEXT_MAX_LENGTH } from "../../../data/assistant/proposal.ts";
import { isDateString, isWeekStart } from "../../../domain/date.ts";

export type AssistantInput = {
  text: string;
  viewedWeek: string;
  selectedDay: string | null;
  features: string[];
};

export function readAssistantInput(
  body: Record<string, unknown>,
): AssistantInput | null {
  const { text, viewedWeek, selectedDay } = body;
  if (typeof text !== "string") return null;
  const trimmed = text.trim();
  if (trimmed === "" || [...trimmed].length > ASSISTANT_TEXT_MAX_LENGTH) {
    return null;
  }
  if (!isWeekStart(viewedWeek)) return null;
  if (selectedDay !== null && !isDateString(selectedDay)) return null;
  // 앱이 그릴 줄 아는 기능 (B3-33, 선택). 글자 배열이 아니면 없는 것으로 본다
  const features = Array.isArray(body.features)
    ? body.features.filter((item): item is string => typeof item === "string")
    : [];
  return { text: trimmed, viewedWeek, selectedDay, features };
}
