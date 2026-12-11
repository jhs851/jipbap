import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { and, eq } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { exportBackup, restoreBackup } from "../db/backup/backup-data.ts";
import {
  assistantLogs,
  authUsers,
  consentRecords,
  conversations,
  personalDataErasures,
} from "../db/schema.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../db/testing/test-database.ts";
import { insertApprovedUser } from "../db/testing/test-owner.ts";
import type { UserId } from "../domain/account.ts";
import { AI_CONSENT_VERSION } from "../domain/ai-consent.ts";
import { ASSISTANT_LOG_RETENTION_MS } from "../domain/assistant-log.ts";

// B3-78 기록 보관·지우기·복원 (data 층): 90일 경계, 한 대화 지우기, 모두 지우기(한 문장 줄까지·지운 일 조건), 복원 뒤 되살아나지 않음,
// 두 사용자 섞임, 앱 주소에 기록을 읽어 돌려주는 것이 없음. 설계 docs/api-v3.md 19.6·19.7.
// 끄기(4번)·★25(6번)·계정 삭제(5번)는 B3-75 테스트(data/assistant-log-consent.b3-75.test.ts, app/api/me/assistant-log-consent.b3-75.test.ts,
// data/account-deletion.b3-15.test.ts)가 본다. 여기서는 끄기의 복원만 다른 둘과 함께 다시 본다.

vi.mock("../domain/assistant-log-consent-versions.ts", () => ({
  ASSISTANT_LOG_CONSENT_VERSIONS: ["v1"],
  ASSISTANT_LOG_CONSENT_VERSION: "v1",
  ASSISTANT_LOG_CONSENT_E2E_VERSION: "e2e-test",
}));

const { purgeExpiredAssistantLogs } = await import("./assistant-log.ts");
const { agreeToAssistantLogConsent, withdrawAssistantLogConsent } =
  await import("./assistant-log-consent.ts");
const { deleteAllConversations, deleteConversation } = await import(
  "./conversations.ts"
);

const X = "log78-x" as UserId;
const Y = "log78-y" as UserId;
const T0 = new Date("2027-01-04T03:00:00.000Z");
const at = (offsetMs: number) => new Date(T0.getTime() + offsetMs);
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
}, MIGRATED_DATABASE_TIMEOUT_MS);

afterAll(async () => {
  await test.close();
});

beforeEach(async () => {
  await test.db.delete(personalDataErasures);
  await test.db.delete(authUsers);
  for (const userId of [X, Y]) {
    await insertApprovedUser(test.db, userId);
    await test.db
      .update(authUsers)
      .set({ aiEnabled: true })
      .where(eq(authUsers.id, userId));
    await test.db
      .insert(consentRecords)
      .values({ userId, kind: "ai", version: AI_CONSENT_VERSION });
  }
});

/** 그 사람의 대화 하나 (시작 때 startedAt). */
async function insertConversation(
  userId: UserId,
  startedAt: Date = T0,
): Promise<number> {
  const [row] = await test.db
    .insert(conversations)
    .values({ userId, startedAt, lastActivityAt: startedAt, turnCount: 1 })
    .returning({ id: conversations.id });
  if (row === undefined) throw new Error("대화를 만들지 못했다");
  return row.id;
}

/** 기록 줄 하나. 대화 번호가 있으면 그 대화의 1턴 줄, 없으면 한 문장 일 줄. 줄 번호를 돌려준다. */
async function insertLog(
  userId: UserId,
  createdAt: Date,
  conversationId: number | null = null,
): Promise<number> {
  const [row] = await test.db
    .insert(assistantLogs)
    .values({
      userId,
      createdAt,
      path: conversationId === null ? "sentence" : "conversation",
      entry: "first",
      conversationId,
      turnNo: conversationId === null ? null : 1,
      userText: "시험 문장",
      context: {},
      durationMs: 1000,
      promptRef: {},
    })
    .returning({ id: assistantLogs.id });
  if (row === undefined) throw new Error("기록 줄을 넣지 못했다");
  return row.id;
}

async function logIds(userId: UserId): Promise<number[]> {
  return (
    await test.db
      .select({ id: assistantLogs.id })
      .from(assistantLogs)
      .where(eq(assistantLogs.userId, userId))
      .orderBy(assistantLogs.id)
  ).map((row) => row.id);
}

async function erasureKinds(userId: UserId): Promise<string[]> {
  return (
    await test.db
      .select({ kind: personalDataErasures.kind })
      .from(personalDataErasures)
      .where(eq(personalDataErasures.userId, userId))
  ).map((row) => row.kind);
}

describe("B3-78 1번: 남긴 지 90일 경계", () => {
  it("89일 23시간인 줄은 남고 90일 0분인 줄은 지워진다. 지운 개수만 돌려주고 지운 일은 남기지 않는다", async () => {
    const now = at(100 * 24 * HOUR_MS);
    const kept = await insertLog(
      X,
      new Date(now.getTime() - ASSISTANT_LOG_RETENTION_MS + HOUR_MS),
    );
    await insertLog(X, new Date(now.getTime() - ASSISTANT_LOG_RETENTION_MS));
    const yKept = await insertLog(Y, now);

    expect(await purgeExpiredAssistantLogs(test.db, now)).toBe(1);
    expect(await logIds(X)).toEqual([kept]);
    expect(await logIds(Y)).toEqual([yKept]);
    expect(await erasureKinds(X)).toEqual([]);
  });
});

describe("B3-78 2번: 한 대화 지우기", () => {
  it("그 대화의 턴 기록이 지워지고, 같은 사람의 다른 대화와 한 문장 일 기록은 남는다", async () => {
    const gone = await insertConversation(X);
    const other = await insertConversation(X);
    await insertLog(X, T0, gone);
    const otherLog = await insertLog(X, T0, other);
    const sentence = await insertLog(X, T0);

    await deleteConversation(X, gone, test.db, at(HOUR_MS));
    expect(await logIds(X)).toEqual([otherLog, sentence]);
    expect(await erasureKinds(X)).toEqual(["conversation"]);
  });
});

describe("B3-78 3번: 대화 기록 모두 지우기", () => {
  it("그 사람의 기록이 한 문장 일까지 모두 지워지고 Y의 기록은 그대로다", async () => {
    const id = await insertConversation(X);
    await insertLog(X, T0, id);
    await insertLog(X, T0);
    const yLog = await insertLog(Y, T0);

    await deleteAllConversations(X, test.db, at(HOUR_MS));
    expect(await logIds(X)).toEqual([]);
    expect(await logIds(Y)).toEqual([yLog]);
    expect(await erasureKinds(X)).toEqual(["all_conversations"]);
  });

  it("대화는 없고 한 문장 기록만 있어도 지우고 지운 일(all_conversations)을 남긴다", async () => {
    await insertLog(X, T0);
    await deleteAllConversations(X, test.db, at(HOUR_MS));
    expect(await logIds(X)).toEqual([]);
    expect(await erasureKinds(X)).toEqual(["all_conversations"]);
  });

  it("지울 것이 하나도 없으면 지운 일을 남기지 않는다", async () => {
    await deleteAllConversations(X, test.db, at(HOUR_MS));
    expect(await erasureKinds(X)).toEqual([]);
  });
});

describe("B3-78 7번: 백업 뒤 지우기 → 그 백업으로 복원해도 지운 기록이 없다", () => {
  it("모두 지우기: 복원 뒤 X가 지운 기록(한 문장 줄까지)이 없고, 지운 뒤 새 기록과 Y는 남는다", async () => {
    const id = await insertConversation(X);
    await insertLog(X, T0, id);
    await insertLog(X, T0);
    const yLog = await insertLog(Y, T0);
    const backup = await exportBackup(test.db, "test");

    await deleteAllConversations(X, test.db, at(HOUR_MS));
    // 지운 일 줄은 복원에서 지금 DB의 것과 합쳐진다(MERGED_TABLES)
    const restored = await restoreBackup(test.db, backup);
    // 대화 줄은 대화를 다시 지울 때 cascade로, 한 문장 줄은 기록 다시 지우기로
    expect(restored.reErasedAssistantLogs).toBe(1);
    expect(restored.reErasedConversations).toBe(1);
    expect(await logIds(X)).toEqual([]);
    expect(await logIds(Y)).toEqual([yLog]);
  });

  it("한 대화 지우기: 복원 뒤 그 대화의 기록 줄이 없고 다른 줄은 남는다", async () => {
    const gone = await insertConversation(X);
    await insertLog(X, T0, gone);
    const sentence = await insertLog(X, T0);
    const backup = await exportBackup(test.db, "test");

    await deleteConversation(X, gone, test.db, at(HOUR_MS));
    await restoreBackup(test.db, backup);
    expect(await logIds(X)).toEqual([sentence]);
  });

  it("기록 동의 끄기: 복원 뒤 기록이 없고 동의도 꺼져 있다", async () => {
    await agreeToAssistantLogConsent(X, "v1", test.db, T0);
    await insertLog(X, at(MINUTE_MS));
    const backup = await exportBackup(test.db, "test");

    await withdrawAssistantLogConsent(X, test.db, at(HOUR_MS));
    await restoreBackup(test.db, backup);
    expect(await logIds(X)).toEqual([]);
    const [consent] = await test.db
      .select({ withdrawnAt: consentRecords.withdrawnAt })
      .from(consentRecords)
      .where(
        and(
          eq(consentRecords.userId, X),
          eq(consentRecords.kind, "assistant_log"),
        ),
      );
    expect(consent?.withdrawnAt).toEqual(at(HOUR_MS));
  });
});

describe("B3-78 8번: 섞임", () => {
  it("X의 한 대화 지우기·모두 지우기·끄기가 Y의 기록을 지우지 않는다", async () => {
    await agreeToAssistantLogConsent(Y, "v1", test.db, T0);
    const yConversation = await insertConversation(Y);
    const yLogs = [
      await insertLog(Y, T0, yConversation),
      await insertLog(Y, T0),
    ];
    const xConversation = await insertConversation(X);
    await insertLog(X, T0, xConversation);

    // X가 Y의 대화 번호로 지우기를 불러도 Y의 것은 그대로다
    await deleteConversation(X, yConversation, test.db, at(HOUR_MS));
    await deleteConversation(X, xConversation, test.db, at(HOUR_MS));
    await deleteAllConversations(X, test.db, at(HOUR_MS));
    await withdrawAssistantLogConsent(X, test.db, at(HOUR_MS));

    expect(await logIds(Y)).toEqual(yLogs);
    expect(await erasureKinds(Y)).toEqual([]);
  });

  it("앱 주소(app/) 가운데 기록 표를 읽는 것이 없다 (Q-V3-62 A)", () => {
    const routes: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (name === "route.ts") routes.push(path);
      }
    };
    walk(join(import.meta.dirname, "..", "app"));
    expect(routes.length).toBeGreaterThan(10);
    for (const route of routes) {
      const source = readFileSync(route, "utf8");
      expect(source, route).not.toMatch(/assistantLogs|assistant_logs/);
    }
    // 기록을 다루는 data 함수들 가운데 줄을 읽어 돌려주는 것이 없다 (넣기·잇기·지우기뿐)
    const exported = [
      ...readFileSync(join(import.meta.dirname, "assistant-log.ts"), "utf8")
        .matchAll(/export (?:async )?function (\w+)/g)
        .map((match) => match[1]),
    ].sort();
    expect(exported).toEqual(
      [
        "assistantLogErrorKindOf",
        "purgeExpiredAssistantLogs",
        "recordAssistantLogApply",
        "saveAssistantLog",
        "startAssistantLog",
        "withAssistantLog",
      ].sort(),
    );
  });
});
