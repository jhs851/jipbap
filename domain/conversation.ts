/**
 * 대화 기록 (v3 B-8, B3-37, docs/api-v3.md 8.1·8.3·8.5). 값과 타입만 둔다. DB도 Next.js도 import하지 않는다. 앱도 import한다.
 *
 * - 대화: 되묻기가 한 번이라도 나온 주고받기 (tickets-v3 묶음 나 공통 용어). 한 문장 일은 대화가 아니고 기록에 남지 않는다.
 * - 턴: 사용자 말 하나와 그에 대한 AI 응답 하나. 한 대화는 10턴까지 (Q-V3-22 A).
 * - 대화 기록은 대화마다 마지막으로 주고받은 때(last_activity_at)부터 90일 남고, 매일 정리가 지운다(그래서 실제로는 90일 + 최대 하루).
 *   사용자가 한 대화나 모두를 먼저 지울 수 있다. AI가 꺼진 사람도 보기·지우기는 된다 (묶음 나 팀 기본값 7).
 * - 기록에 남기는 것: 사용자 말, AI가 보인 글(되묻기·답), 할 일 목록 줄과 사유(그 시점의 미리 보기), 적용한 줄, 시각.
 *   도구 원문·생각 블록·문맥은 남기지 않는다 (api-v3 8.9).
 */
import type {
  ApplyLine,
  AssistantProposalLine,
  AssistantProposalNote,
} from "./assistant-action.ts";

/** 한 대화의 턴 상한 (Q-V3-22 A). 10턴째 응답 뒤로는 그 대화에 더 보낼 수 없다. */
export const CONVERSATION_MAX_TURNS = 10;

/** 대화 기록을 두는 기간: 마지막으로 주고받은 때부터 90일 (Q-V3-6 A, decisions 330행, api-v3 8.3). */
export const CONVERSATION_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

/** 기록 목록 줄의 "처음 말" 글자 수 (api-v3 8.5). 글자(코드 포인트)로 센다. */
export const CONVERSATION_FIRST_TEXT_MAX = 80;

/**
 * 대화의 상태.
 * - open: 이어 말할 수 있다
 * - applied: 마지막 할 일 목록을 적용함
 * - abandoned: 시트를 닫아 그만둠
 * - turn_limit: 10턴을 다 씀
 * - superseded: 같은 사람이 새 대화를 시작해 끝남 (한 사람에게 열린 대화는 하나, api-v3 8.9)
 */
export const CONVERSATION_STATES = [
  "open",
  "applied",
  "abandoned",
  "turn_limit",
  "superseded",
] as const;

export type ConversationState = (typeof CONVERSATION_STATES)[number];

/** 턴 하나의 AI 응답 종류. clarification은 되묻기, proposal은 할 일 목록, answer는 묻는 말의 답, recipe_draft는 레시피 초안. */
export const CONVERSATION_REPLY_KINDS = [
  "clarification",
  "proposal",
  "answer",
  "recipe_draft",
] as const;

export type ConversationReplyKind = (typeof CONVERSATION_REPLY_KINDS)[number];

/**
 * 턴의 상태 (api-v3 8.4). done만 턴으로 센다. pending은 AI 응답을 기다리는 줄이고 기록 화면에 보이지 않는다
 * (같은 말을 다시 보냈을 때 AI를 두 번 부르지 않게 하는 자리, B3-38).
 */
export const CONVERSATION_TURN_STATUSES = ["pending", "done"] as const;

export type ConversationTurnStatus =
  (typeof CONVERSATION_TURN_STATUSES)[number];

/**
 * 사용자가 지운 일의 종류 (personal_data_erasures, api-v3 8.1). 백업에서 복원할 때 이 기록으로 다시 지운다.
 * - body_info: 몸 정보 저장 동의(①)를 거둬 몸 정보·몸무게 기록을 지움 (B3-40이 쓴다)
 * - conversation: 대화 하나를 지움
 * - all_conversations: 대화 기록을 모두 지움
 */
export const PERSONAL_DATA_ERASURE_KINDS = [
  "body_info",
  "conversation",
  "all_conversations",
] as const;

export type PersonalDataErasureKind =
  (typeof PERSONAL_DATA_ERASURE_KINDS)[number];

/** 그 턴에 AI가 보인 할 일 목록 줄과 사유 (그 시점의 미리 보기). 기록 화면은 읽기만 한다. */
export type ConversationReplyLines = {
  lines: readonly AssistantProposalLine[];
  notes: readonly AssistantProposalNote[];
};

/** 턴 하나에 남길 AI 응답. */
export type ConversationReply = {
  kind: ConversationReplyKind;
  /** 되묻기 글이나 답 글. 할 일 목록만 있거나 레시피 초안이면 null. */
  text: string | null;
  /** 할 일 목록 줄과 사유. 없으면 null. */
  lines: ConversationReplyLines | null;
};

/** `GET /api/conversations`의 줄 하나 (기록 목록, D3-15 1번: 날짜·처음 말·적용했는지). */
export type ConversationListItem = {
  id: number;
  /** 시작한 시각 (ISO 8601, UTC). */
  startedAt: string;
  /** 마지막으로 주고받은 시각 (ISO 8601, UTC). 90일은 여기서 센다. 목록은 이 값이 늦은 것부터. */
  lastActivityAt: string;
  /** 1턴 사용자 말의 앞 80글자. 더 길면 잘린 값이고 말줄임은 앱이 붙인다. */
  firstText: string;
  turnCount: number;
  /** applied면 "적용함". */
  state: ConversationState;
};

/** 최신순(마지막으로 주고받은 때가 늦은 것부터, 같으면 번호가 큰 것부터). 비어 있을 수 있다. */
export type ConversationListView = readonly ConversationListItem[];

/** 한 대화의 턴 하나 (읽기만). */
export type ConversationTurnView = {
  turnNo: number;
  userText: string;
  replyKind: ConversationReplyKind;
  replyText: string | null;
  replyLines: ConversationReplyLines | null;
  /** 확인 뒤 적용한 줄. 적용하지 않은 턴은 null. */
  appliedLines: readonly ApplyLine[] | null;
  /** AI 응답이 온 시각 (ISO 8601, UTC). */
  at: string;
};

/** `GET /api/conversations/{conversationId}`의 view. 턴은 순서대로(1턴부터). */
export type ConversationView = {
  id: number;
  state: ConversationState;
  startedAt: string;
  lastActivityAt: string;
  turns: readonly ConversationTurnView[];
};

/** 한 대화 읽기의 결과. 없는 번호와 남의 번호는 같은 not_found다 (api-v3 4.1). */
export type ConversationReadResult =
  | { ok: true; view: ConversationView }
  | { ok: false; reason: "not_found" };

/** 대화 하나에 턴을 더하는 결과 (서버 안, B3-38이 이어 말하기에서 쓴다). */
export type AppendConversationTurnResult =
  | { ok: true; turn: number; limitReached: boolean }
  | {
      ok: false;
      reason: "not_found" | "conversation_ended" | "conversation_turn_limit";
    };

/** 대화의 할 일을 적용했다고 남기는 결과 (서버 안, B3-38이 적용에서 쓴다). */
export type RecordConversationAppliedResult =
  | { ok: true }
  | { ok: false; reason: "not_found" | "conversation_ended" };

/** 기록 목록 줄의 "처음 말": 앞 80글자. 한글·이모지를 반으로 자르지 않게 코드 포인트로 센다. */
export function conversationFirstText(userText: string): string {
  return Array.from(userText).slice(0, CONVERSATION_FIRST_TEXT_MAX).join("");
}
