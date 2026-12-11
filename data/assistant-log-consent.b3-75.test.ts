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

// B3-75 기록 동의 (data 층): 끄기의 지우기, 복원 때 다시 지우기, 실제 버전 목록이 비어 있음. 설계: docs/api-v3.md 19.5~19.7.
// 주소·/api/me·섞임은 app/api/me/assistant-log-consent.b3-75.test.ts.

const versions = vi.hoisted(() => ({ accepted: ["v1"] as string[] }));
vi.mock("../domain/assistant-log-consent-versions.ts", () => ({
  ASSISTANT_LOG_CONSENT_VERSIONS: versions.accepted,
  ASSISTANT_LOG_CONSENT_VERSION: "v1",
  ASSISTANT_LOG_CONSENT_E2E_VERSION: "e2e-test",
}));

const {
  agreeToAssistantLogConsent,
  hasValidAssistantLogConsent,
  withdrawAssistantLogConsent,
} = await import("./assistant-log-consent.ts");

const X = "log-x" as UserId;
const Y = "log-y" as UserId;
const T0 = new Date("2027-01-04T03:00:00.000Z");
const at = (offsetMs: number) => new Date(T0.getTime() + offsetMs);
const HOUR_MS = 60 * 60 * 1000;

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

/** 기록 줄 하나(한 문장 일, 남긴 때 createdAt). */
async function insertLog(userId: UserId, createdAt: Date): Promise<void> {
  await test.db.insert(assistantLogs).values({
    userId,
    createdAt,
    path: "sentence",
    entry: "first",
    userText: "시험 문장",
    context: {},
    durationMs: 1000,
    promptRef: {},
  });
}

async function logCount(userId: UserId): Promise<number> {
  return (
    await test.db
      .select({ id: assistantLogs.id })
      .from(assistantLogs)
      .where(eq(assistantLogs.userId, userId))
  ).length;
}

async function logConsentRows(userId: UserId) {
  return test.db
    .select({
      agreedAt: consentRecords.agreedAt,
      withdrawnAt: consentRecords.withdrawnAt,
    })
    .from(consentRecords)
    .where(
      and(
        eq(consentRecords.userId, userId),
        eq(consentRecords.kind, "assistant_log"),
      ),
    )
    .orderBy(consentRecords.id);
}

describe("B3-75 4번: 끄면 거둔 시각이 남고 그 전 기록이 같은 한 번에 모두 지워진다", () => {
  it("대화에 이어진 줄과 한 문장 일 줄이 모두 지워지고, 대화 기록과 다른 사람의 줄은 그대로다", async () => {
    await agreeToAssistantLogConsent(X, "v1", test.db, T0);
    await agreeToAssistantLogConsent(Y, "v1", test.db, T0);
    await insertLog(X, at(HOUR_MS));
    await insertLog(Y, at(HOUR_MS));
    const [conversation] = await test.db
      .insert(conversations)
      .values({ userId: X, lastActivityAt: T0, turnCount: 1 })
      .returning({ id: conversations.id });
    await test.db.insert(assistantLogs).values({
      userId: X,
      path: "conversation",
      entry: "first",
      conversationId: conversation?.id,
      turnNo: 1,
      userText: "시험 대화",
      context: {},
      durationMs: 1000,
      promptRef: {},
    });

    await withdrawAssistantLogConsent(X, test.db, at(2 * HOUR_MS));

    expect(await logCount(X)).toBe(0);
    expect(await logCount(Y)).toBe(1);
    expect(await logConsentRows(X)).toEqual([
      { agreedAt: T0, withdrawnAt: at(2 * HOUR_MS) },
    ]);
    expect(await hasValidAssistantLogConsent(X, test.db)).toBe(false);
    expect(await hasValidAssistantLogConsent(Y, test.db)).toBe(true);
    // 대화 기록은 기록 끄기로 지우지 않는다 (지우는 것은 대화 지우기, 19.6)
    expect(
      await test.db
        .select({ id: conversations.id })
        .from(conversations)
        .where(eq(conversations.userId, X)),
    ).toHaveLength(1);
    expect(await test.db.select().from(personalDataErasures)).toEqual([
      {
        userId: X,
        kind: "assistant_logs",
        conversationId: null,
        erasedAt: at(2 * HOUR_MS),
      },
    ]);
  });

  it("동의도 기록도 없으면 지운 일을 남기지 않는다", async () => {
    await withdrawAssistantLogConsent(X, test.db, T0);
    expect(await test.db.select().from(personalDataErasures)).toEqual([]);
  });
});

describe("B3-75 4번·19.7: 끄기는 지우기 전 백업으로 복원해도 되살아나지 않는다 (기록도 동의도)", () => {
  it("백업 → 끄기 → 복원 → 그 전 기록 0줄, 동의는 꺼짐. 다른 사람은 그대로이고, 다시 켠 뒤의 기록은 다음 복원에도 남는다", async () => {
    await agreeToAssistantLogConsent(X, "v1", test.db, T0);
    await agreeToAssistantLogConsent(Y, "v1", test.db, T0);
    await insertLog(X, at(HOUR_MS));
    await insertLog(X, at(HOUR_MS));
    await insertLog(Y, at(HOUR_MS));
    const backup = await exportBackup(test.db, "test");

    await withdrawAssistantLogConsent(X, test.db, at(2 * HOUR_MS));
    const restored = await restoreBackup(test.db, backup);

    expect(restored.reErasedAssistantLogs).toBe(2);
    expect(await logCount(X)).toBe(0);
    expect(await logCount(Y)).toBe(1);
    expect(await hasValidAssistantLogConsent(X, test.db)).toBe(false);
    expect(await logConsentRows(X)).toEqual([
      { agreedAt: T0, withdrawnAt: at(2 * HOUR_MS) },
    ]);
    expect(await hasValidAssistantLogConsent(Y, test.db)).toBe(true);

    // 다시 켜고 남긴 기록은 지운 시각 뒤라 다음 복원에서도 남는다
    await agreeToAssistantLogConsent(X, "v1", test.db, at(3 * HOUR_MS));
    await insertLog(X, at(4 * HOUR_MS));
    const second = await restoreBackup(
      test.db,
      await exportBackup(test.db, "test"),
    );
    expect(second.reErasedAssistantLogs).toBe(0);
    expect(await logCount(X)).toBe(1);
    expect(await hasValidAssistantLogConsent(X, test.db)).toBe(true);
  });
});

describe("B3-75 1번: 동의 시각·버전이 남고 두 번 눌러도 한 줄", () => {
  it("같은 버전으로 두 번 → 한 줄", async () => {
    expect(await agreeToAssistantLogConsent(X, "v1", test.db, T0)).toEqual({
      ok: true,
    });
    expect(
      await agreeToAssistantLogConsent(X, "v1", test.db, at(HOUR_MS)),
    ).toEqual({ ok: true });
    expect(await logConsentRows(X)).toEqual([
      { agreedAt: T0, withdrawnAt: null },
    ]);
  });
});
