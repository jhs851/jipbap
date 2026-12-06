import "server-only";

/**
 * 대화 기록 저장·읽기·지우기·90일 정리 (v3 B-8, B3-37, docs/api-v3.md 8.1·8.3·8.5·8.9). 서버 전용이다.
 *
 * - 사용자별: 첫 인자는 요청의 주인이다. 다른 사람의 대화 번호는 없는 번호와 같다(읽기는 not_found, 지우기는 아무것도 안 함).
 * - 쓰기는 사람마다 한 줄로 선다(권고 잠금 CONVERSATION_WRITE_LOCK, 둘째 번호는 사용자). 새 대화가 열린 대화를 끝내는 일과
 *   턴 번호 매기기가 같은 사람의 다른 요청과 엇갈리지 않게.
 * - 대화를 만드는 것은 되묻기 응답이 온 때뿐이다(B3-38이 대화 입력에서 startConversation을 부른다). 한 문장 일은 이 파일을 부르지 않는다.
 * - 지우기는 personal_data_erasures에 "지운 일"을 남긴다. 백업 복원 때 다시 지우기 위해서다 (db/backup/backup-data.ts).
 * - 서버 기록(로그)을 남기지 않는다. 대화 글이 Vercel 로그에 찍히지 않게 (B3-37 7번). 정리는 개수만 돌려준다.
 * - 테스트는 마지막 인자로 메모리 DB와 시각을 넘긴다. 앱에서는 생략한다.
 */
import { and, asc, desc, eq, lt, lte, max, sql } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import {
  conversations,
  conversationTurns,
  personalDataErasures,
} from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import type { ApplyLine } from "../domain/assistant-action.ts";
import {
  type AppendConversationTurnResult,
  CONVERSATION_MAX_TURNS,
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

async function lockConversationWrites(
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
    replyKind: input.reply.kind,
    replyText: input.reply.text,
    replyLines: input.reply.lines,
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
 * 열린 대화에 턴 하나를 더한다 (이어 말하기의 AI 응답이 온 뒤, B3-38).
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

/** 그 사람의 대화 기록을 모두 지운다. 지운 것이 있으면 "지운 일"을 남긴다 (복원 때 다시 지움). */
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
    if (deleted.length === 0) return;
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
