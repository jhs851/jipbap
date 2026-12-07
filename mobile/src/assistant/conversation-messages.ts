/**
 * 되묻기 대화의 문구 (design-v3 45장). 명세의 굵은 글자 그대로다. 한 문장 일의 문구는 assistant-messages.ts.
 */

/** 대화 모양에서만 기준 줄 아래 (45.2) */
export const HISTORY_NOTICE =
  "AI가 되물은 대화는 설정의 AI > 대화 기록에 90일 동안 남습니다.";

/** 아래 막대 입력칸의 안내 글자이자 VoiceOver 이름 (45.4, 45.11) */
export const CONTINUE_PLACEHOLDER = "이어서 말하기";

/** VoiceOver 말풍선 이름 (45.3) */
export function myBubbleLabel(text: string): string {
  return `내 말, ${text}`;
}
export function aiBubbleLabel(text: string): string {
  return `AI, ${text}`;
}

/** 지난 할 일 칸 (45.3) */
export const PAST_LINES_LABEL = "할 일 목록 · 적용하지 않음";
/**
 * VoiceOver 이름에서는 가운뎃점을 쉼표로 (v2 1.13). 적용한 턴(대화 기록 46.3)이면 머리가 "적용함"이고
 * 줄마다 제목 뒤에 "적용함" / "적용하지 않음"을 붙인다 (marks의 같은 순서)
 */
export function pastLinesAccessibilityLabel(
  titles: readonly string[],
  reasons: readonly string[],
  marks: readonly ("적용함" | "적용하지 않음")[] | null = null,
): string {
  return [
    marks === null ? "AI, 할 일 목록, 적용하지 않음" : "AI, 할 일 목록, 적용함",
    ...titles.flatMap((title, index) =>
      marks === null ? [title] : [title, marks[index] ?? ""],
    ),
    ...(reasons.length === 0 ? [] : ["할 수 없는 것", ...reasons]),
  ]
    .join(", ")
    .replaceAll("·", ", ");
}

/** 실패 (45.5) */
export const TURN_STILL_RUNNING =
  "앞에 보낸 말을 아직 처리하고 있습니다. 잠시 뒤 다시 보내 주세요.";
export const CONVERSATION_ENDED_ELSEWHERE =
  "이 대화는 끝나 더 말할 수 없습니다. 새 대화로 다시 말해 주세요.";

/** 남은 횟수 (45.7) */
export const TWO_TURNS_LEFT = "이 대화에서 2번 더 말할 수 있습니다.";
export const LAST_TURN_NEXT =
  "다음 말이 이 대화의 마지막입니다. 하려는 일을 한 번에 말해 주세요.";
export const TURN_LIMIT_REACHED =
  "이 대화에서 10번을 모두 주고받았습니다. 이어서 하려면 새 대화로 다시 말해 주세요.";
export const TURN_LIMIT_WITH_LINES =
  "이 대화에서는 더 말할 수 없습니다. 이 목록을 적용하거나 새 대화로 다시 말해 주세요.";
export const NEW_CONVERSATION = "새 대화로";

/** 적용 거절 (45.6) */
export const APPLY_REJECTED_CHANGED =
  "적용하지 않았습니다. 목록을 만든 뒤 식단이 바뀌었습니다. 다시 보내 새 목록을 받아 주세요.";
export const APPLY_CONVERSATION_ENDED =
  "이 대화가 끝나 적용하지 않았습니다. 새 대화로 다시 말해 주세요.";

/** 그만두기 경고창 (45.8) */
export const STOP_TITLE = "대화를 그만둘까요?";
export const STOP_BODY =
  "그만두면 이 대화에는 더 말할 수 없습니다. 주고받은 말은 대화 기록에 남습니다.";
export const STOP_BODY_LINES = "보이는 할 일은 적용되지 않습니다.";
export const STOP_KEEP = "계속하기";
export const STOP_CONFIRM = "그만두기";
