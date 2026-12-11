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
  AssistantProposal,
  AssistantProposalLine,
  AssistantProposalNote,
  CreateAssistantProposalResult,
} from "./assistant-action.ts";
import type { RecipeDraft } from "./recipe-draft.ts";

/** 한 대화의 턴 상한 (Q-V3-22 A). 10턴째 응답 뒤로는 그 대화에 더 보낼 수 없다. */
export const CONVERSATION_MAX_TURNS = 10;

/**
 * 앱이 되묻기를 그릴 줄 안다는 표시 (v3 B3-38, 요청 본문 features, api-v3 8.5·8.7). 이것을 실은 요청에만 되묻기 도구를 AI에게 준다.
 * 싣지 않은 요청(옛 TestFlight 빌드)은 v2와 글자 하나 다르지 않다.
 */
export const CONVERSATION_FEATURE = "conversation";

/**
 * 응답을 기다리는(pending) 턴을 죽은 요청으로 보는 때: 만든 지 6분 (api-v3 8.4, be 판단).
 * Vercel 함수 최대 실행 시간(Hobby 기본·최대 300초, fluid compute)과 앱의 대화 시간 한도(60초)보다 길어야 한다.
 * 같은 300초면 아직 도는 요청의 줄을 지울 수 있어 1분을 더했다.
 */
export const CONVERSATION_PENDING_STALE_MS = 6 * 60 * 1000;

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
  // 말로 시키기 기록 동의 끄기: 기록을 모두 지우고 동의를 거둠 (묶음 바 B3-75, api-v3 19.7)
  "assistant_logs",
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
  /** 레시피 초안 턴의 초안 (B3-38: 같은 말을 다시 보냈을 때 그대로 돌려준다). 기록 화면에는 내보내지 않는다. */
  recipeDraft?: RecipeDraft | null;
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

// ── 되묻기와 이어 말하기 (B3-38, api-v3 8.4·8.5·8.6) ────────────────────────

/** AI의 되묻기. question은 사용자에게 보일 글 그대로다. */
export type AssistantClarification = { question: string };

/** 응답에 함께 오는 대화 정보. turn은 이 응답이 몇 번째 턴인지, limitReached는 10턴을 다 써 더 보낼 수 없음. */
export type ConversationInfo = {
  id: number;
  turn: number;
  maxTurns: typeof CONVERSATION_MAX_TURNS;
  limitReached: boolean;
};

/**
 * ② 몸 정보 AI 전송 동의가 필요함 (v3 B3-44 4번, api-v3 8.6). AI가 몸 정보 도구를 불렀는데 ②가 유효하지 않다.
 * 그 요청에서 AI에 저장된 몸 정보는 가지 않았고, 아무것도 저장하지 않았고, 턴으로 세지 않는다.
 * 앱은 ② 동의 시트를 열고, 동의하면 같은 말을 같은 대화(없으면 첫 문장)로 다시 보낸다. features에 "body_info"를 실은 요청에서만 온다.
 */
export type BodyAiConsentRequired = {
  ok: false;
  reason: "body_ai_consent_required";
};

/** AI 한 턴의 결과 (서버 안): v2의 할 일 목록·답·초안·실패에 되묻기와 ② 필요(B3-44)가 더해진 것. */
export type AssistantTurnResult =
  | CreateAssistantProposalResult
  | { ok: true; clarification: AssistantClarification }
  | BodyAiConsentRequired;

/** 되묻기 응답 (`POST /api/assistant/proposals`에서 features에 "conversation"이 있을 때만, 대화가 생김). */
export type ClarificationStarted = {
  ok: true;
  clarification: AssistantClarification;
  conversation: ConversationInfo;
};

/**
 * `POST /api/assistant/proposals`의 결과 (서버 안). 되묻기가 아니면 v2와 같다(대화가 생기지 않음).
 * ② 필요(B3-44)는 features에 "body_info"를 실은 요청에서만 온다(대화가 생기지 않는다).
 */
export type FirstSentenceResult =
  | CreateAssistantProposalResult
  | ClarificationStarted
  | BodyAiConsentRequired;

/** 대화에서 받은 AI 응답 하나 (이어 말하기 성공). 종류마다 v2와 같은 칸 하나와 conversation이 온다. */
export type ConversationReplyPayload =
  | { proposal: AssistantProposal }
  | { clarification: AssistantClarification }
  | { recipeDraft: RecipeDraft };

/** 이어 말하기 거절 (200). AI는 불리지 않았다. */
export type ConversationMessageRejection = {
  ok: false;
  reason:
    | "not_found"
    | "conversation_ended"
    | "conversation_turn_limit"
    | "turn_in_progress";
};

/** `POST /api/conversations/{conversationId}/messages`의 결과 (서버 안). AI 실패는 턴으로 세지 않는다. */
export type ConversationMessageResult =
  | ({ ok: true; conversation: ConversationInfo } & ConversationReplyPayload)
  | { ok: false; reason: "too_many_steps" | "ai_failed" }
  /** ② 필요 (B3-44): 이 말은 턴으로 세지 않았다. conversation.turn은 지금까지의 턴 수다. */
  | (BodyAiConsentRequired & { conversation: ConversationInfo })
  | ConversationMessageRejection;

/** 대화의 할 일 적용 거절 (`…/apply`에 conversationId를 실었을 때). 아무것도 저장하지 않는다. */
export type ConversationApplyRejection = {
  ok: false;
  reason: "not_found" | "conversation_ended";
};

/** 대화 정보를 만든다. */
export function conversationInfo(id: number, turn: number): ConversationInfo {
  return {
    id,
    turn,
    maxTurns: CONVERSATION_MAX_TURNS,
    limitReached: turn >= CONVERSATION_MAX_TURNS,
  };
}
