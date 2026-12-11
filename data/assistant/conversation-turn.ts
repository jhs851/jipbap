import "server-only";

import { getDb } from "../../db/client.ts";
/**
 * 되묻기와 이어지는 대화 (v3 N3, B3-38, docs/api-v3.md 8.4·8.5·8.6·8.9). 서버 전용이다.
 *
 * - 첫 문장(`POST /api/assistant/proposals`): features에 "conversation"이 없으면 v2 그대로(createAssistantProposal).
 *   있으면 되묻기 도구를 주고, AI가 되물으면 그때만 대화와 1턴을 만든다(startConversation). 할 일 목록·답·초안이면 대화가 생기지 않는다.
 * - 이어 말하기(`POST /api/conversations/{id}/messages`): begin(pending 줄로 턴 번호를 잡음) → AI → complete(done) 또는 cancel(실패).
 *   AI에게는 앞 턴들의 사용자 말과 AI가 보인 것만 다시 보낸다(요약 없음, 도구 왕복 없음). 문맥은 턴마다 새로 읽는다.
 * - 대화 중간에는 식단·설정·레시피에 아무것도 저장하지 않는다. 적용은 확인 요청(…/apply의 conversationId)에서만 (233행).
 * - 대화 글은 로그에 남기지 않는다 (B3-37 7번).
 * - 말로 시키기 기록 (B3-76, api-v3 19.1): 기록 동의가 있으면 AI를 부르기 시작한 요청마다 기록 줄 하나를 남긴다(data/assistant-log.ts).
 *   AI를 부르기 전의 거절과 같은 키로 저장된 응답을 다시 받은 요청은 남기지 않는다. 기록이 실패해도 응답은 같다.
 */
import type { Database } from "../../db/database.ts";
import type { UserId } from "../../domain/account.ts";
import type { AssistantProposal } from "../../domain/assistant-action.ts";
import {
  BODY_INFO_FEATURE,
  isBodyAction,
} from "../../domain/assistant-body-action.ts";
import {
  type AssistantTurnResult,
  CONVERSATION_FEATURE,
  type ConversationMessageResult,
  type ConversationReply,
  type ConversationReplyPayload,
  conversationInfo,
  type FirstSentenceResult,
} from "../../domain/conversation.ts";
import {
  isWeightChangeAnswer,
  WEIGHT_CHANGE_SHOWN_TO_AI,
} from "../../domain/weight-change.ts";
import {
  type AssistantLogRecorder,
  saveAssistantLog,
  startAssistantLog,
  withAssistantLog,
} from "../assistant-log.ts";
import {
  beginConversationTurn,
  cancelConversationTurn,
  completeConversationTurn,
  findFirstTurnByKey,
  loadConversationTurns,
  type StoredConversationTurn,
  startConversation,
} from "../conversations.ts";
import { aiViewOfBodyLine } from "./body-actions.ts";
import {
  type ConversationHistoryTurn,
  type CreateAssistantProposalDeps,
  type CreateAssistantProposalInput,
  createAssistantProposal,
  createAssistantTurn,
} from "./proposal.ts";

type TurnDeps = CreateAssistantProposalDeps & {
  /** 앱이 보낸 Idempotency-Key (없으면 null: 옛 앱이거나 다시 보내기를 막지 않음). */
  idempotencyKey: string | null;
  /** 요청을 받은 때 (기록의 걸린 시간, 19.1). 생략하면 이 함수를 부른 때. */
  startedAt?: number;
};

/**
 * AI를 부르는 부분을 기록과 함께 돌린다 (B3-76). 서버 예외면 failedAt(대화 번호·턴 번호)으로 server_error 줄을 남기고 그대로 던진다.
 * 결과가 나오면 남기는 것은 부르는 쪽이다(대화를 만든 뒤에야 번호가 있다).
 */
async function runLogged<T extends AssistantTurnResult>(
  log: AssistantLogRecorder | null,
  db: Database,
  attempt: () => Promise<T>,
  failedAt: { conversationId: number | null; turnNo: number | null },
): Promise<T> {
  try {
    return await withAssistantLog(log, attempt);
  } catch (error) {
    await saveAssistantLog(log, { result: null, ...failedAt }, db);
    throw error;
  }
}

/** AI 응답을 대화 기록에 남길 모양으로 (api-v3 8.9). 답만 있으면 answer, 그 밖의 목록은 proposal. */
export function conversationReplyOf(
  result: Extract<AssistantTurnResult, { ok: true }>,
): ConversationReply {
  if ("clarification" in result) {
    return {
      kind: "clarification",
      text: result.clarification.question,
      lines: null,
    };
  }
  if ("recipeDraft" in result) {
    return {
      kind: "recipe_draft",
      text: null,
      lines: null,
      recipeDraft: result.recipeDraft,
    };
  }
  const { lines, notes, answer } = result.proposal;
  const onlyAnswer = lines.length === 0 && answer !== null;
  return {
    kind: onlyAnswer ? "answer" : "proposal",
    text: answer,
    lines: onlyAnswer && notes.length === 0 ? null : { lines, notes },
  };
}

/** 저장한 응답을 앱이 받은 응답 칸으로 되돌린다 (같은 키로 다시 보냄). conversationReplyOf의 반대. */
export function replyPayloadOf(
  reply: ConversationReply,
): ConversationReplyPayload {
  switch (reply.kind) {
    case "clarification":
      return { clarification: { question: reply.text ?? "" } };
    case "recipe_draft":
      if (reply.recipeDraft == null) throw new Error("초안이 없는 초안 턴");
      return { recipeDraft: reply.recipeDraft };
    case "answer":
    case "proposal": {
      const proposal: AssistantProposal = {
        lines: reply.lines?.lines ?? [],
        notes: reply.lines?.notes ?? [],
        answer: reply.text,
      };
      return { proposal };
    }
  }
}

/**
 * 앞 턴에서 AI가 보인 것을 AI에게 다시 보낼 글로 (api-v3 8.4). 되묻기·답은 그 글 그대로.
 * 할 일 목록은 줄의 할 일과 사유 코드만 적는다(미리 보기의 바뀐 칸·기준 값 같은 도구 결과는 넣지 않는다).
 */
/**
 * 앞 턴의 답을 AI에게 다시 보낼 때의 글. 서버가 지은 몸무게 변화 답(B3-63)은 숫자(건강 앱 값, 오래된 기록 포함)를
 * 사용자에게만 보였으므로 가린다. 그 밖의 답은 그대로다.
 */
function aiViewOfAnswer(text: string): string {
  return isWeightChangeAnswer(text) ? WEIGHT_CHANGE_SHOWN_TO_AI : text;
}

export function shownTextOf(reply: ConversationReply): string {
  switch (reply.kind) {
    case "clarification":
      return reply.text ?? "";
    case "answer":
      return aiViewOfAnswer(reply.text ?? "");
    case "recipe_draft":
      return `[레시피 초안을 보였다: ${reply.recipeDraft?.input.name ?? ""}]`;
    case "proposal": {
      const parts = ["[할 일 목록을 보였다. 사용자는 아직 적용하지 않았다]"];
      for (const line of reply.lines?.lines ?? []) {
        // 몸 정보 줄은 AI에게 보여도 되는 값만 (건강 앱 출처 값으로 계산한 숫자 빼고, B3-44 5번)
        const shown = isBodyAction(line.preview.action)
          ? aiViewOfBodyLine(line.preview)
          : line.preview.action;
        parts.push(`할 일: ${JSON.stringify(shown)}`);
      }
      for (const note of reply.lines?.notes ?? []) {
        parts.push(
          `할 수 없음: ${note.reason}${note.quote === null ? "" : ` (${note.quote})`}`,
        );
      }
      if (reply.text !== null) parts.push(`답: ${aiViewOfAnswer(reply.text)}`);
      return parts.join("\n");
    }
  }
}

function historyOf(
  turns: readonly (StoredConversationTurn & { userText: string })[],
): ConversationHistoryTurn[] {
  return turns.map((turn) => ({
    userText: turn.userText,
    shownText: shownTextOf(turn.reply),
  }));
}

/**
 * 첫 문장 (`POST /api/assistant/proposals`). 되묻기면 대화를 만들고 `{ ok: true, clarification, conversation }`.
 * 그 밖에는 v2 응답 그대로이고 대화 기록이 없다. 같은 키로 이미 되물은 대화가 있으면 AI를 부르지 않고 그 되묻기를 돌려준다.
 */
export async function proposeFirstSentence(
  input: CreateAssistantProposalInput,
  deps: TurnDeps,
): Promise<FirstSentenceResult> {
  const startedAt = deps.startedAt ?? Date.now();
  const features = input.features ?? [];
  const db = deps.db ?? getDb();
  const startLog = () =>
    startAssistantLog(
      {
        userId: deps.userId,
        entry: "first",
        input,
        idempotencyKey: deps.idempotencyKey,
        today: deps.today,
        startedAt,
      },
      db,
    );
  const noConversation = { conversationId: null, turnNo: null };
  if (
    !features.includes(CONVERSATION_FEATURE) &&
    !features.includes(BODY_INFO_FEATURE)
  ) {
    const log = await startLog();
    const result = await runLogged(
      log,
      db,
      () => createAssistantProposal(input, { ...deps, db, log }),
      noConversation,
    );
    await saveAssistantLog(log, { result, ...noConversation }, db);
    return result;
  }
  const key = deps.idempotencyKey;
  if (key !== null) {
    const replay = await findFirstTurnByKey(deps.userId, key, db);
    if (replay !== null) {
      // 저장된 되묻기를 그대로 돌려준다: AI를 부르지 않았으므로 기록하지 않는다 (B3-76 5번)
      return {
        ok: true,
        clarification: { question: replay.question },
        conversation: conversationInfo(replay.conversationId, 1),
      };
    }
  }
  const log = await startLog();
  const result = await runLogged(
    log,
    db,
    () => createAssistantTurn(input, { ...deps, db, log }),
    noConversation,
  );
  if (!result.ok || !("clarification" in result)) {
    await saveAssistantLog(log, { result, ...noConversation }, db);
    return result;
  }
  const started = await startConversation(
    deps.userId,
    {
      userText: input.text,
      reply: conversationReplyOf(result),
      idempotencyKey: key,
    },
    db,
  );
  await saveAssistantLog(
    log,
    { result, conversationId: started.id, turnNo: started.turn },
    db,
  );
  return {
    ok: true,
    clarification: result.clarification,
    conversation: conversationInfo(started.id, started.turn),
  };
}

/** 이어 말하기 (`POST /api/conversations/{conversationId}/messages`). 거절이면 AI를 부르지 않는다. */
export async function continueConversation(
  conversationId: number,
  input: CreateAssistantProposalInput,
  deps: TurnDeps,
): Promise<ConversationMessageResult> {
  const startedAt = deps.startedAt ?? Date.now();
  const db: Database = deps.db ?? getDb();
  const userId: UserId = deps.userId;
  const begun = await beginConversationTurn(
    userId,
    conversationId,
    { userText: input.text, idempotencyKey: deps.idempotencyKey },
    db,
  );
  if (!begun.ok) return begun;
  if (begun.kind === "replay") {
    return {
      ok: true,
      ...replyPayloadOf(begun.turn.reply),
      conversation: conversationInfo(conversationId, begun.turn.turnNo),
    };
  }
  const { turnNo } = begun;
  const here = { conversationId, turnNo };
  let result: AssistantTurnResult;
  let log: AssistantLogRecorder | null = null;
  try {
    const before = await loadConversationTurns(userId, conversationId, db);
    const withHistory = { ...input, history: historyOf(before) };
    log = await startAssistantLog(
      {
        userId,
        entry: "continue",
        input: withHistory,
        idempotencyKey: deps.idempotencyKey,
        today: deps.today,
        startedAt,
      },
      db,
    );
    const recorder = log;
    result = await runLogged(
      recorder,
      db,
      () => createAssistantTurn(withHistory, { ...deps, db, log: recorder }),
      here,
    );
  } catch (error) {
    await cancelConversationTurn(userId, conversationId, turnNo, db);
    throw error;
  }
  // 실패한 턴도 시도한 턴 번호로 남긴다 (그 턴은 대화 기록에 없다, 19.1)
  await saveAssistantLog(log, { result, ...here }, db);
  if (!result.ok) {
    // AI 실패와 ② 필요는 턴으로 세지 않는다. 같은 말을 같은 대화에 다시 보낼 수 있다 (B3-38 8번, B3-44 4번)
    await cancelConversationTurn(userId, conversationId, turnNo, db);
    if (result.reason === "body_ai_consent_required") {
      return {
        ...result,
        conversation: conversationInfo(conversationId, turnNo - 1),
      };
    }
    return result;
  }
  const reply = conversationReplyOf(result);
  const completed = await completeConversationTurn(
    userId,
    conversationId,
    turnNo,
    reply,
    db,
  );
  return {
    ok: true,
    ...replyPayloadOf(reply),
    conversation: conversationInfo(conversationId, completed.turn),
  };
}
