import "server-only";

/**
 * 대화 기록 저장·읽기·지우기·90일 정리 (v3 B-8, B3-37, docs/api-v3.md 8.1·8.3·8.5·8.9). 서버 전용이다.
 *
 * - 사용자별: 첫 인자는 요청의 주인이다. 다른 사람의 대화 번호는 없는 번호와 같다(읽기는 not_found, 지우기는 아무것도 안 함).
 * - 쓰기는 사람마다 한 줄로 선다(권고 잠금 CONVERSATION_WRITE_LOCK, 둘째 번호는 사용자). 새 대화가 열린 대화를 끝내는 일과
 *   턴 번호 매기기가 같은 사람의 다른 요청과 엇갈리지 않게.
 * - 대화를 만드는 것은 되묻기 응답이 온 때뿐이다(대화 입력이 startConversation을 부른다, data/assistant/conversation-turn.ts). 한 문장 일은 이 파일을 부르지 않는다.
 * - 이어 말하기(B3-38)는 begin → (AI) → complete 또는 cancel이다. begin이 pending 줄로 턴 번호를 잡아 두어 같은 키로 다시 보낸 말이
 *   AI를 두 번 부르지 않게 한다 (api-v3 8.4). AI를 부르는 동안에는 트랜잭션·잠금을 쥐지 않는다.
 * - 지우기는 personal_data_erasures에 "지운 일"을 남긴다. 백업 복원 때 다시 지우기 위해서다 (db/backup/backup-data.ts).
 * - 서버 기록(로그)을 남기지 않는다. 대화 글이 Vercel 로그에 찍히지 않게 (B3-37 7번). 정리는 개수만 돌려준다.
 * - 테스트는 마지막 인자로 메모리 DB와 시각을 넘긴다. 앱에서는 생략한다.
 */
import { and, asc, desc, eq, lt, lte, max, sql } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import {
  assistantLogs,
  conversations,
  conversationTurns,
  personalDataErasures,
} from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import type { ApplyLine } from "../domain/assistant-action.ts";
import {
  type AppendConversationTurnResult,
  CONVERSATION_MAX_TURNS,
  CONVERSATION_PENDING_STALE_MS,
  CONVERSATION_RETENTION_MS,
  type ConversationListView,
  type ConversationReadResult,
  type ConversationReply,
  type ConversationReplyKind,
  conversationFirstText,
  type RecordConversationAppliedResult,
} from "../domain/conversation.ts";
import { DELETED_ACCOUNT_RETENTION_MS } from "./account-deletion.ts";
import { userLockKeyOf } from "./week-store.ts";

/**
 * 대화 쓰기를 한 줄로 세우는 잠금의 첫 번호. 뜻이 있는 숫자가 아니라 이 용도로 정해 둔 값이다
 * (식단 7001, 레시피 7002와 겹치지 않게 했다). 둘째 번호는 사용자다.
 */
const CONVERSATION_WRITE_LOCK = 7003;

/**
 * "지운 일" 줄을 두는 기간: 암호화 백업 보관 기간(90일)과 같다. 그보다 오래된 백업이 없으니 다시 지울 것도 없다
 * (지운 계정 번호와 같은 이유, data/account-deletion.ts).
 */
export const PERSONAL_DATA_ERASURE_RETENTION_MS = DELETED_ACCOUNT_RETENTION_MS;

/**
 * 그 사람의 대화 쓰기를 한 줄로 세운다. 트랜잭션 안에서 부른다.
 * 말로 시키기 기록(넣기·동의 끄기, data/assistant-log-consent.ts)도 같은 잠금을 쓴다: 대화 지우기·기록 끄기·기록 넣기가 엇갈리지 않게 (api-v3 19.3).
 */
export async function lockConversationWrites(
  tx: Database,
  userId: UserId,
): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(${CONVERSATION_WRITE_LOCK}::int4, ${userLockKeyOf(userId)}::int4)`,
  );
}

/** 턴 하나에 남길 것: 사용자 말과 AI 응답. idempotencyKey는 앱이 보낸 Idempotency-Key(있으면, api-v3 8.4). */
export type ConversationTurnInput = {
  userText: string;
  reply: ConversationReply;
  idempotencyKey?: string | null;
};

function replyValues(reply: ConversationReply) {
  return {
    replyKind: reply.kind,
    replyText: reply.text,
    replyLines: reply.lines,
    replyRecipeDraft: reply.recipeDraft ?? null,
  };
}

function turnValues(
  conversationId: number,
  turnNo: number,
  input: ConversationTurnInput,
  now: Date,
) {
  return {
    conversationId,
    turnNo,
    userText: input.userText,
    ...replyValues(input.reply),
    idempotencyKey: input.idempotencyKey ?? null,
    status: "done" as const,
    createdAt: now,
    completedAt: now,
  };
}

/**
 * 새 대화를 만들고 1턴을 남긴다. 첫 문장의 AI 응답이 되묻기일 때만 부른다 (api-v3 8.4 "대화가 생기는 때").
 * 그 사람의 열린 대화는 모두 superseded로 끝난다(한 사람에게 열린 대화는 하나, api-v3 8.9).
 */
export async function startConversation(
  userId: UserId,
  first: ConversationTurnInput,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<{ id: number; turn: number; limitReached: boolean }> {
  return db.transaction(async (tx) => {
    await lockConversationWrites(tx, userId);
    // 같은 키로 이미 만든 대화가 있으면 그것 (첫 응답 전에 같은 키가 또 온 드문 경우에도 대화는 하나, api-v3 8.4)
    const key = first.idempotencyKey ?? null;
    if (key !== null) {
      const existing = await findFirstTurnByKey(userId, key, tx);
      if (existing !== null) {
        return { id: existing.conversationId, turn: 1, limitReached: false };
      }
    }
    await tx
      .update(conversations)
      .set({ state: "superseded", endedAt: now })
      .where(
        and(eq(conversations.userId, userId), eq(conversations.state, "open")),
      );
    const [created] = await tx
      .insert(conversations)
      .values({
        userId,
        startedAt: now,
        lastActivityAt: now,
        turnCount: 1,
        state: "open",
      })
      .returning({ id: conversations.id });
    if (created === undefined) throw new Error("대화를 만들지 못했다");
    await tx
      .insert(conversationTurns)
      .values(turnValues(created.id, 1, first, now));
    return { id: created.id, turn: 1, limitReached: false };
  });
}

/**
 * 그 사람의 대화 가운데 1턴을 이 키로 만든 대화 (첫 문장을 같은 키로 다시 보냄, api-v3 8.4). 없으면 null.
 * question은 그때 보인 되묻기 글이다.
 */
export async function findFirstTurnByKey(
  userId: UserId,
  idempotencyKey: string,
  db: Database = getDb(),
): Promise<{ conversationId: number; question: string } | null> {
  const [found] = await db
    .select({
      conversationId: conversations.id,
      question: conversationTurns.replyText,
    })
    .from(conversationTurns)
    .innerJoin(
      conversations,
      eq(conversations.id, conversationTurns.conversationId),
    )
    .where(
      and(
        eq(conversations.userId, userId),
        eq(conversationTurns.turnNo, 1),
        eq(conversationTurns.idempotencyKey, idempotencyKey),
        eq(conversationTurns.status, "done"),
        eq(conversationTurns.replyKind, "clarification"),
      ),
    )
    .orderBy(desc(conversations.id))
    .limit(1);
  if (found === undefined) return null;
  return {
    conversationId: found.conversationId,
    question: found.question ?? "",
  };
}

/** 이미 응답이 온 턴 (같은 키로 다시 보낸 말에 그대로 돌려준다). */
export type StoredConversationTurn = {
  turnNo: number;
  reply: ConversationReply;
};

/** 이어 말하기를 시작한 결과. */
export type BeginConversationTurnResult =
  | { ok: true; kind: "started"; turnNo: number }
  | { ok: true; kind: "replay"; turn: StoredConversationTurn }
  | {
      ok: false;
      reason:
        | "not_found"
        | "conversation_ended"
        | "conversation_turn_limit"
        | "turn_in_progress";
    };

/**
 * 이어 말하기의 앞 절반 (B3-38, api-v3 8.4): 대화 줄을 잠그고 턴 번호를 pending 줄로 잡는다. AI는 이 함수가 끝난 뒤 부른다.
 * 1. 없는·남의 대화: not_found.
 * 2. 같은 키의 done 턴: 그 응답을 그대로 (replay, AI를 부르지 않음). 대화가 그 뒤 끝났어도 돌려준다(앱이 응답을 못 받은 것이라).
 * 3. pending 줄: 만든 지 6분 안이면 turn_in_progress(같은 키든 다른 키든 한 대화에 도는 말은 하나), 지났으면 죽은 요청으로 보고 지운다.
 * 4. 10턴을 다 씀: conversation_turn_limit. 끝난 대화: conversation_ended.
 * 5. 다음 번호로 pending 줄을 넣는다.
 */
export async function beginConversationTurn(
  userId: UserId,
  conversationId: number,
  input: { userText: string; idempotencyKey: string | null },
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<BeginConversationTurnResult> {
  return db.transaction(async (tx) => {
    await lockConversationWrites(tx, userId);
    const [stored] = await tx
      .select({
        state: conversations.state,
        turnCount: conversations.turnCount,
      })
      .from(conversations)
      .where(
        and(
          eq(conversations.id, conversationId),
          eq(conversations.userId, userId),
        ),
      )
      .for("update");
    if (stored === undefined) return { ok: false, reason: "not_found" };
    const key = input.idempotencyKey;
    if (key !== null) {
      const [same] = await tx
        .select()
        .from(conversationTurns)
        .where(
          and(
            eq(conversationTurns.conversationId, conversationId),
            eq(conversationTurns.idempotencyKey, key),
            eq(conversationTurns.status, "done"),
          ),
        );
      if (same !== undefined) {
        return {
          ok: true,
          kind: "replay",
          turn: {
            turnNo: same.turnNo,
            reply: {
              kind: doneReplyKind(same.replyKind),
              text: same.replyText,
              lines: same.replyLines,
              recipeDraft: same.replyRecipeDraft,
            },
          },
        };
      }
    }
    const pending = await tx
      .select({
        id: conversationTurns.id,
        createdAt: conversationTurns.createdAt,
      })
      .from(conversationTurns)
      .where(
        and(
          eq(conversationTurns.conversationId, conversationId),
          eq(conversationTurns.status, "pending"),
        ),
      );
    const staleBefore = now.getTime() - CONVERSATION_PENDING_STALE_MS;
    if (pending.some((row) => row.createdAt.getTime() > staleBefore)) {
      return { ok: false, reason: "turn_in_progress" };
    }
    if (pending.length > 0) {
      await tx
        .delete(conversationTurns)
        .where(
          and(
            eq(conversationTurns.conversationId, conversationId),
            eq(conversationTurns.status, "pending"),
          ),
        );
    }
    if (
      stored.state === "turn_limit" ||
      stored.turnCount >= CONVERSATION_MAX_TURNS
    ) {
      return { ok: false, reason: "conversation_turn_limit" };
    }
    if (stored.state !== "open") {
      return { ok: false, reason: "conversation_ended" };
    }
    const turnNo = stored.turnCount + 1;
    await tx.insert(conversationTurns).values({
      conversationId,
      turnNo,
      userText: input.userText,
      idempotencyKey: key,
      status: "pending",
      createdAt: now,
    });
    return { ok: true, kind: "started", turnNo };
  });
}

/**
 * 이어 말하기의 뒤 절반: AI 응답이 온 pending 턴을 done으로 바꾸고 턴 수·마지막으로 주고받은 때를 고친다.
 * - 10턴째 응답이면 limitReached. 할 일 목록이면 적용할 수 있게 열어 두고(더 보내면 turn_limit), 아니면 turn_limit으로 끝낸다.
 * - AI를 부르는 사이에 대화가 끝났으면(그만둠·새 대화) 턴은 남기되(주고받은 일이라) 대화의 상태는 그대로 둔다.
 * - pending 줄이 없으면(6분이 지나 지워짐) 던진다. 함수 최대 실행 시간(300초)보다 길게 잡아 앱에서는 일어나지 않는다.
 */
export async function completeConversationTurn(
  userId: UserId,
  conversationId: number,
  turnNo: number,
  reply: ConversationReply,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<{ turn: number; limitReached: boolean }> {
  return db.transaction(async (tx) => {
    await lockConversationWrites(tx, userId);
    const [stored] = await tx
      .select({ state: conversations.state })
      .from(conversations)
      .where(
        and(
          eq(conversations.id, conversationId),
          eq(conversations.userId, userId),
        ),
      )
      .for("update");
    if (stored === undefined) throw new Error("대화가 없다");
    const done = await tx
      .update(conversationTurns)
      .set({ ...replyValues(reply), status: "done", completedAt: now })
      .where(
        and(
          eq(conversationTurns.conversationId, conversationId),
          eq(conversationTurns.turnNo, turnNo),
          eq(conversationTurns.status, "pending"),
        ),
      )
      .returning({ id: conversationTurns.id });
    if (done.length === 0) throw new Error("기다리던 턴이 없다");
    const limitReached = turnNo >= CONVERSATION_MAX_TURNS;
    const endsHere =
      stored.state === "open" && limitReached && reply.kind !== "proposal";
    await tx
      .update(conversations)
      .set({
        turnCount: turnNo,
        lastActivityAt: now,
        ...(endsHere ? { state: "turn_limit" as const, endedAt: now } : {}),
      })
      .where(eq(conversations.id, conversationId));
    return { turn: turnNo, limitReached };
  });
}

/** AI가 실패한 이어 말하기: pending 줄을 지운다. 턴으로 세지 않고 같은 말을 다시 보낼 수 있다 (B3-38 8번). */
export async function cancelConversationTurn(
  userId: UserId,
  conversationId: number,
  turnNo: number,
  db: Database = getDb(),
): Promise<void> {
  await db.transaction(async (tx) => {
    await lockConversationWrites(tx, userId);
    const [stored] = await tx
      .select({ id: conversations.id })
      .from(conversations)
      .where(
        and(
          eq(conversations.id, conversationId),
          eq(conversations.userId, userId),
        ),
      );
    if (stored === undefined) return;
    await tx
      .delete(conversationTurns)
      .where(
        and(
          eq(conversationTurns.conversationId, conversationId),
          eq(conversationTurns.turnNo, turnNo),
          eq(conversationTurns.status, "pending"),
        ),
      );
  });
}

/** 대화의 앞 턴들 (응답이 온 것만, 1턴부터). 이어 말하기가 AI에게 다시 보낼 사용자 말과 AI가 보인 것이다 (api-v3 8.4). */
export async function loadConversationTurns(
  userId: UserId,
  conversationId: number,
  db: Database = getDb(),
): Promise<(StoredConversationTurn & { userText: string })[]> {
  const rows = await db
    .select({
      turnNo: conversationTurns.turnNo,
      userText: conversationTurns.userText,
      replyKind: conversationTurns.replyKind,
      replyText: conversationTurns.replyText,
      replyLines: conversationTurns.replyLines,
      replyRecipeDraft: conversationTurns.replyRecipeDraft,
    })
    .from(conversationTurns)
    .innerJoin(
      conversations,
      eq(conversations.id, conversationTurns.conversationId),
    )
    .where(
      and(
        eq(conversations.id, conversationId),
        eq(conversations.userId, userId),
        eq(conversationTurns.status, "done"),
      ),
    )
    .orderBy(asc(conversationTurns.turnNo));
  return rows.map((row) => ({
    turnNo: row.turnNo,
    userText: row.userText,
    reply: {
      kind: doneReplyKind(row.replyKind),
      text: row.replyText,
      lines: row.replyLines,
      recipeDraft: row.replyRecipeDraft,
    },
  }));
}

/**
 * 열린 대화에 턴 하나를 더한다 (pending 없이 바로 done, B3-37의 저장 함수. 이어 말하기 주소는 begin·complete를 쓴다).
 * - 없는·남의 대화: not_found. 끝난 대화: conversation_ended. 10턴을 다 쓴 대화: conversation_turn_limit.
 * - 10턴째 응답이면 limitReached가 true다. 그 응답이 할 일 목록이면 적용할 수 있게 열어 두고(더 보내면 turn_limit),
 *   아니면(되묻기·답·초안) 대화를 turn_limit으로 끝낸다 (api-v3 8.6).
 */
export async function appendConversationTurn(
  userId: UserId,
  conversationId: number,
  input: ConversationTurnInput,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<AppendConversationTurnResult> {
  return db.transaction(async (tx) => {
    await lockConversationWrites(tx, userId);
    const [stored] = await tx
      .select({
        state: conversations.state,
        turnCount: conversations.turnCount,
      })
      .from(conversations)
      .where(
        and(
          eq(conversations.id, conversationId),
          eq(conversations.userId, userId),
        ),
      )
      .for("update");
    if (stored === undefined) return { ok: false, reason: "not_found" };
    if (
      stored.state === "turn_limit" ||
      stored.turnCount >= CONVERSATION_MAX_TURNS
    ) {
      return { ok: false, reason: "conversation_turn_limit" };
    }
    if (stored.state !== "open") {
      return { ok: false, reason: "conversation_ended" };
    }
    const turn = stored.turnCount + 1;
    await tx
      .insert(conversationTurns)
      .values(turnValues(conversationId, turn, input, now));
    const limitReached = turn >= CONVERSATION_MAX_TURNS;
    const endsHere = limitReached && input.reply.kind !== "proposal";
    await tx
      .update(conversations)
      .set({
        turnCount: turn,
        lastActivityAt: now,
        ...(endsHere ? { state: "turn_limit" as const, endedAt: now } : {}),
      })
      .where(eq(conversations.id, conversationId));
    return { ok: true, turn, limitReached };
  });
}

/**
 * 대화의 할 일을 적용했다고 남긴다: 마지막 턴에 적용한 줄을 적고 대화를 applied로 끝낸다. 마지막으로 주고받은 때도 지금이 된다.
 * 할 일 적용과 같은 트랜잭션에서 부른다(적용이 취소되면 기록도 남지 않게, B3-38). 없는·남의 대화: not_found, 끝난 대화: conversation_ended.
 */
export async function recordConversationApplied(
  userId: UserId,
  conversationId: number,
  appliedLines: readonly ApplyLine[],
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<RecordConversationAppliedResult> {
  return db.transaction(async (tx) => {
    await lockConversationWrites(tx, userId);
    const [stored] = await tx
      .select({ state: conversations.state })
      .from(conversations)
      .where(
        and(
          eq(conversations.id, conversationId),
          eq(conversations.userId, userId),
        ),
      )
      .for("update");
    if (stored === undefined) return { ok: false, reason: "not_found" };
    if (stored.state !== "open") {
      return { ok: false, reason: "conversation_ended" };
    }
    const [last] = await tx
      .select({ turnNo: max(conversationTurns.turnNo) })
      .from(conversationTurns)
      .where(
        and(
          eq(conversationTurns.conversationId, conversationId),
          eq(conversationTurns.status, "done"),
        ),
      );
    if (last?.turnNo != null) {
      await tx
        .update(conversationTurns)
        .set({ appliedLines, appliedAt: now })
        .where(
          and(
            eq(conversationTurns.conversationId, conversationId),
            eq(conversationTurns.turnNo, last.turnNo),
          ),
        );
    }
    await tx
      .update(conversations)
      .set({ state: "applied", endedAt: now, lastActivityAt: now })
      .where(eq(conversations.id, conversationId));
    return { ok: true };
  });
}

/**
 * 시트를 닫아 대화를 그만둔다 (abandoned). 이미 끝났거나 없는·남의 번호여도 그대로 ok다.
 * 그만둠은 주고받음이 아니라 마지막으로 주고받은 때를 바꾸지 않는다 (api-v3 8.3).
 */
export async function endConversation(
  userId: UserId,
  conversationId: number,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<{ ok: true }> {
  await db
    .update(conversations)
    .set({ state: "abandoned", endedAt: now })
    .where(
      and(
        eq(conversations.id, conversationId),
        eq(conversations.userId, userId),
        eq(conversations.state, "open"),
      ),
    );
  return { ok: true };
}

/** 그 사람의 대화 기록 목록. 마지막으로 주고받은 때가 늦은 것부터, 같으면 번호가 큰 것부터 (api-v3 8.5). */
export async function listConversations(
  userId: UserId,
  db: Database = getDb(),
): Promise<ConversationListView> {
  const rows = await db
    .select({
      id: conversations.id,
      startedAt: conversations.startedAt,
      lastActivityAt: conversations.lastActivityAt,
      turnCount: conversations.turnCount,
      state: conversations.state,
      firstText: conversationTurns.userText,
    })
    .from(conversations)
    .leftJoin(
      conversationTurns,
      and(
        eq(conversationTurns.conversationId, conversations.id),
        eq(conversationTurns.turnNo, 1),
      ),
    )
    .where(eq(conversations.userId, userId))
    .orderBy(desc(conversations.lastActivityAt), desc(conversations.id));
  return rows.map((row) => ({
    id: row.id,
    startedAt: row.startedAt.toISOString(),
    lastActivityAt: row.lastActivityAt.toISOString(),
    firstText: conversationFirstText(row.firstText ?? ""),
    turnCount: row.turnCount,
    state: row.state,
  }));
}

/** done 줄은 응답 종류가 있다 (conversation_turns_done_check). 없으면 DB가 규칙을 어긴 것이라 던진다. */
function doneReplyKind(
  kind: ConversationReplyKind | null,
): ConversationReplyKind {
  if (kind === null) throw new Error("응답 종류가 없는 done 턴");
  return kind;
}

/** 한 대화를 읽는다 (읽기만, 이어 보내지 않음). 응답이 온 턴(done)만 1턴부터 순서대로. 없는·남의 번호는 not_found. */
export async function readConversation(
  userId: UserId,
  conversationId: number,
  db: Database = getDb(),
): Promise<ConversationReadResult> {
  const [stored] = await db
    .select({
      id: conversations.id,
      state: conversations.state,
      startedAt: conversations.startedAt,
      lastActivityAt: conversations.lastActivityAt,
    })
    .from(conversations)
    .where(
      and(
        eq(conversations.id, conversationId),
        eq(conversations.userId, userId),
      ),
    );
  if (stored === undefined) return { ok: false, reason: "not_found" };
  const turns = await db
    .select()
    .from(conversationTurns)
    .where(
      and(
        eq(conversationTurns.conversationId, conversationId),
        eq(conversationTurns.status, "done"),
      ),
    )
    .orderBy(asc(conversationTurns.turnNo));
  return {
    ok: true,
    view: {
      id: stored.id,
      state: stored.state,
      startedAt: stored.startedAt.toISOString(),
      lastActivityAt: stored.lastActivityAt.toISOString(),
      turns: turns.map((turn) => ({
        turnNo: turn.turnNo,
        userText: turn.userText,
        replyKind: doneReplyKind(turn.replyKind),
        replyText: turn.replyText,
        replyLines: turn.replyLines,
        appliedLines: turn.appliedLines,
        at: (turn.completedAt ?? turn.createdAt).toISOString(),
      })),
    },
  };
}

/**
 * 대화 하나를 지운다. 없는 번호나 남의 번호면 아무것도 지우지 않고 그대로 ok다 (api-v3 8.5).
 * 지웠으면 "지운 일"을 남긴다: 백업에서 복원해도 이 대화가 되살아나지 않게 (B3-37 9번).
 */
export async function deleteConversation(
  userId: UserId,
  conversationId: number,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<{ ok: true }> {
  await db.transaction(async (tx) => {
    await lockConversationWrites(tx, userId);
    const deleted = await tx
      .delete(conversations)
      .where(
        and(
          eq(conversations.id, conversationId),
          eq(conversations.userId, userId),
        ),
      )
      .returning({ id: conversations.id });
    if (deleted.length === 0) return;
    await tx
      .insert(personalDataErasures)
      .values({ userId, kind: "conversation", conversationId, erasedAt: now })
      .onConflictDoNothing();
  });
  return { ok: true };
}

/**
 * 그 사람의 대화 기록을 모두 지운다. 말로 시키기 기록 줄도 한 문장 일·초안·실패 줄까지 모두 지운다(묶음 바 B3-78 3번, Q-V3-62 A).
 * 대화나 기록 줄 가운데 하나라도 지웠으면 "지운 일"(all_conversations)을 남긴다 (복원 때 둘 다 다시 지움, api-v3 19.7).
 */
export async function deleteAllConversations(
  userId: UserId,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<{ ok: true }> {
  await db.transaction(async (tx) => {
    await lockConversationWrites(tx, userId);
    const deleted = await tx
      .delete(conversations)
      .where(eq(conversations.userId, userId))
      .returning({ id: conversations.id });
    const deletedLogs = await tx
      .delete(assistantLogs)
      .where(eq(assistantLogs.userId, userId))
      .returning({ id: assistantLogs.id });
    if (deleted.length + deletedLogs.length === 0) return;
    await tx
      .insert(personalDataErasures)
      .values({ userId, kind: "all_conversations", erasedAt: now })
      .onConflictDoNothing();
  });
  return { ok: true };
}

/**
 * 마지막으로 주고받은 때부터 90일이 지난 대화를 지운다 (매일 정리, api-v3 8.3). 지운 개수만 돌려준다.
 * 90일 0분은 지우고 89일 23시간은 남긴다 (domain/conversation.ts isConversationExpired와 같은 경계).
 * 기간이 지나 지운 것은 "지운 일"을 남기지 않는다: 복원해도 다음 날 정리가 다시 지운다.
 */
export async function purgeExpiredConversations(
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - CONVERSATION_RETENTION_MS);
  const purged = await db
    .delete(conversations)
    .where(lte(conversations.lastActivityAt, cutoff))
    .returning({ id: conversations.id });
  return purged.length;
}

/** 90일이 지난 "지운 일" 줄을 지운다 (그 일 전의 백업이 더 없다). 지운 개수만 돌려준다. */
export async function purgeExpiredPersonalDataErasures(
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - PERSONAL_DATA_ERASURE_RETENTION_MS);
  const purged = await db
    .delete(personalDataErasures)
    .where(lt(personalDataErasures.erasedAt, cutoff))
    .returning({ userId: personalDataErasures.userId });
  return purged.length;
}

/**
 * 만든 지 6분이 지난 pending 턴을 지운다 (매일 정리, api-v3 8.4). 응답을 못 받고 죽은 요청의 줄이다. 지운 개수만 돌려준다.
 * 이어 말하기도 같은 대화의 오래된 pending 줄을 그 자리에서 지우므로, 이것은 다시 말하지 않은 대화에 남은 줄을 치운다.
 */
export async function purgeStalePendingTurns(
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - CONVERSATION_PENDING_STALE_MS);
  const purged = await db
    .delete(conversationTurns)
    .where(
      and(
        eq(conversationTurns.status, "pending"),
        lte(conversationTurns.createdAt, cutoff),
      ),
    )
    .returning({ id: conversationTurns.id });
  return purged.length;
}
