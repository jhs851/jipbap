/** 대화 기록 화면의 문구 (design-v3 46장). 합니다체 (31.1) */
import { CONVERSATION_FIRST_TEXT_MAX } from "../../../domain/conversation.ts";

export const HISTORY_TITLE = "대화 기록";
export const CONVERSATION_TITLE = "대화";

export const HISTORY_GUIDE =
  "AI가 되물어 이어진 대화만 여기에 보입니다. 한 번에 끝난 말로 시키기는 여기에 보이지 않습니다. 대화는 마지막으로 주고받은 때부터 90일이 지나면 저절로 지워집니다. 모두 지우기는 말로 시키기 기록(설정의 AI에서 켠 경우)도 함께 지웁니다.";

export const HISTORY_EMPTY_TITLE = "대화 기록이 없습니다";
export const HISTORY_EMPTY_BODY =
  "말로 시키기에서 AI가 되물어 이어진 대화가 여기에 90일 동안 남습니다. 한 번에 끝난 말로 시키기는 여기에 보이지 않습니다.";

export const NOT_FOUND_TITLE = "대화를 찾지 못했습니다";
export const NOT_FOUND_BODY = "지웠거나 90일이 지나 저절로 지워진 대화입니다.";

export const APPLIED = "적용함";
export const NOT_APPLIED = "적용 안 함";
export const LINE_NOT_APPLIED = "적용하지 않음";
export const APPLIED_LINES_LABEL = "할 일 목록 · 적용함";

export const ROW_HINT = "두 번 탭하면 대화를 엽니다";

export const STATE_SENTENCES = {
  applied: "할 일을 적용한 대화입니다.",
  abandoned: "그만둔 대화입니다.",
  turn_limit: "10번을 모두 주고받아 끝난 대화입니다.",
  superseded: "새 대화를 시작해 끝난 대화입니다.",
  open: "적용하지 않은 대화입니다.",
} as const;

export const RECIPE_DRAFT_REPLY =
  "레시피 초안을 만들어 레시피 추가 화면으로 보냈습니다.";

export const READ_ONLY = "기록은 보기만 할 수 있습니다.";
export const READ_ONLY_WITH_TALK =
  "기록은 보기만 할 수 있습니다. 이어서 하려면 말로 시키기에서 새로 말해 주세요.";

export const DELETE_ONE = "이 대화 지우기";
export const DELETE_ALL = "대화 기록 모두 지우기";
export const DELETING = "지우는 중…";

export const DELETE_ONE_ALERT = {
  title: "이 대화를 지울까요?",
  body: "지운 대화는 되돌릴 수 없습니다. 이 대화로 적용한 식단·설정은 그대로입니다.",
  cancel: "취소",
  confirm: "지우기",
} as const;

/**
 * 모두 지우기 경고창 (46.4). 본문은 마지막으로 읽은 /api/me의 말로 시키기 기록 상태로 고른다 (D3-38, decisions 456행):
 * none(켜지 않음·끔·칸 없는 서버)이면 대화만, agreed·outdated면 말로 시키기 기록도 지워진다고 말한다.
 */
export const DELETE_ALL_ALERT = {
  title: "대화 기록을 모두 지울까요?",
  body: (count: number, log: "none" | "agreed" | "outdated") => {
    if (log === "none") {
      return `대화 ${count}개가 지워지고 되돌릴 수 없습니다. 대화로 적용한 식단·설정은 그대로입니다.`;
    }
    if (count > 0) {
      return `대화 ${count}개와 말로 시키기 기록이 모두 지워지고 되돌릴 수 없습니다. 대화로 적용한 식단·설정은 그대로입니다.`;
    }
    return log === "agreed"
      ? "말로 시키기 기록이 모두 지워지고 되돌릴 수 없습니다. 기록을 켜 둔 채라 다음 말로 시키기부터 다시 남습니다."
      : "말로 시키기 기록이 모두 지워지고 되돌릴 수 없습니다.";
  },
  cancel: "취소",
  confirm: "모두 지우기",
} as const;

export const DELETED_ONE = "대화를 지웠습니다.";
export const DELETED_ALL = "대화 기록을 모두 지웠습니다.";
/** 대화 0개에서 모두 지우기 (46.4) */
export const DELETED_LOGS = "말로 시키기 기록을 모두 지웠습니다.";
export const DELETE_FAILED = "지우지 못했습니다. 잠시 뒤 다시 시도해 주세요.";

/** 처음 말: 80글자이면 말줄임(서버가 자른 값), 줄 바꿈은 빈칸 하나로 (46.2) */
export function firstTextLine(firstText: string): string {
  const flat = firstText.replace(/\s*\n\s*/g, " ");
  return Array.from(firstText).length >= CONVERSATION_FIRST_TEXT_MAX
    ? `${flat}…`
    : flat;
}
