/**
 * app/ 아래 말로 시키기 기록 테스트(B3-75 동의·끄기, B3-76~78)가 기록 줄을 준비하고 세려고 쓰는 함수.
 * 기록을 남기는 코드(B3-76)가 생기기 전에도 "끄면 지움"을 확인하려고 표에 바로 넣는다.
 * app/ 아래 테스트는 린트 규칙상 db/를 import하지 못해 이 파일이 대신한다. 테스트 파일에서만 쓴다.
 */
import { and, asc, count, eq } from "drizzle-orm";
import {
  aiUsage,
  assistantLogs,
  consentRecords,
  conversations,
  conversationTurns,
  personalDataErasures,
} from "../../db/schema.ts";
import type { TestDatabase } from "../../db/testing/test-database.ts";

type Db = TestDatabase["db"];

/** 그 사람의 기록 줄 n개(한 문장 일)를 넣는다. 문장은 지어낸 것이다(★24). */
export async function insertAssistantLogs(
  db: Db,
  userId: string,
  n: number,
): Promise<void> {
  await db.insert(assistantLogs).values(
    Array.from({ length: n }, (_, index) => ({
      userId,
      path: "sentence" as const,
      entry: "first" as const,
      userText: `시험 문장 ${index + 1}`,
      context: {},
      durationMs: 1000,
      promptRef: {},
    })),
  );
}

/** 그 사람의 대화 하나와 그 대화에 이어진 기록 줄 하나를 넣는다. 대화 번호를 돌려준다. */
export async function insertConversationWithLog(
  db: Db,
  userId: string,
): Promise<number> {
  const [conversation] = await db
    .insert(conversations)
    .values({ userId, lastActivityAt: new Date(), turnCount: 1 })
    .returning({ id: conversations.id });
  if (conversation === undefined) throw new Error("대화를 만들지 못했다");
  await db.insert(assistantLogs).values({
    userId,
    path: "conversation",
    entry: "first",
    conversationId: conversation.id,
    turnNo: 1,
    userText: "시험 대화 문장",
    context: {},
    durationMs: 1000,
    promptRef: {},
  });
  return conversation.id;
}

/** 그 사람의 기록 줄 수. */
export async function countAssistantLogs(
  db: Db,
  userId: string,
): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(assistantLogs)
    .where(eq(assistantLogs.userId, userId));
  return row?.n ?? 0;
}

/** 그 사람의 지운 일 종류들. */
export async function readErasureKinds(
  db: Db,
  userId: string,
): Promise<string[]> {
  const rows = await db
    .select({ kind: personalDataErasures.kind })
    .from(personalDataErasures)
    .where(eq(personalDataErasures.userId, userId));
  return rows.map((row) => row.kind);
}

/** 그 사람의 기록 동의 줄 하나 (버전 목록을 바꿔 끼운 테스트에서 그 버전으로). */
export async function insertAssistantLogConsent(
  db: Db,
  userId: string,
  version: string,
): Promise<void> {
  await db
    .insert(consentRecords)
    .values({ userId, kind: "assistant_log", version });
}

/** 그 사람의 기록 줄들 (남긴 순서). */
export async function readAssistantLogs(
  db: Db,
  userId: string,
): Promise<(typeof assistantLogs.$inferSelect)[]> {
  return db
    .select()
    .from(assistantLogs)
    .where(eq(assistantLogs.userId, userId))
    .orderBy(asc(assistantLogs.id));
}

/** 그 사람의 AI 사용량 줄 번호들 (넣은 순서). */
export async function readAiUsageIds(
  db: Db,
  userId: string,
): Promise<number[]> {
  const rows = await db
    .select({ id: aiUsage.id })
    .from(aiUsage)
    .where(eq(aiUsage.userId, userId))
    .orderBy(asc(aiUsage.id));
  return rows.map((row) => row.id);
}

/** 그 대화의 턴 번호들 (남은 턴만). */
export async function readTurnNumbers(
  db: Db,
  conversationId: number,
): Promise<number[]> {
  const rows = await db
    .select({ turnNo: conversationTurns.turnNo })
    .from(conversationTurns)
    .where(eq(conversationTurns.conversationId, conversationId))
    .orderBy(asc(conversationTurns.turnNo));
  return rows.map((row) => row.turnNo);
}

/** 그 대화 그 턴의 적용한 줄의 할 일들 (대화 기록 applied_lines, B3-77 4번과 맞춰 본다). */
export async function readAppliedActions(
  db: Db,
  conversationId: number,
  turnNo: number,
): Promise<unknown[] | null> {
  const [row] = await db
    .select({ appliedLines: conversationTurns.appliedLines })
    .from(conversationTurns)
    .where(
      and(
        eq(conversationTurns.conversationId, conversationId),
        eq(conversationTurns.turnNo, turnNo),
      ),
    );
  const lines = row?.appliedLines as { action: unknown }[] | null | undefined;
  return lines == null ? null : lines.map((line) => line.action);
}

/** 기록 줄 하나를 남긴 때를 바꾼다 (90일 경계 테스트). */
export async function setAssistantLogCreatedAt(
  db: Db,
  id: number,
  createdAt: Date,
): Promise<void> {
  await db
    .update(assistantLogs)
    .set({ createdAt })
    .where(eq(assistantLogs.id, id));
}
