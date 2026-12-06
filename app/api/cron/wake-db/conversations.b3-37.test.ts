import { afterEach, describe, expect, it, vi } from "vitest";
import { recordAiUsage } from "../../../../data/ai-usage.ts";
import {
  beginConversationTurn,
  listConversations,
  startConversation,
} from "../../../../data/conversations.ts";
import { setUpRouteTestDatabase } from "../../../../data/testing/route-test-database.ts";

// B3-37 3번: 대화 기록 90일 정리는 매일 작업(/api/cron/wake-db)에서 돈다 (docs/api-v3.md 8.3).
// 실제 route.ts를 부르고 DB만 메모리 DB로 바꾼다. 경계(89일 23시간·90일 0분)는 data/conversations.b3-37.test.ts가 본다.

vi.mock(
  "../../../../db/client.ts",
  async () =>
    (await import("../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { GET } = await import("./route.ts");

const test = setUpRouteTestDatabase({ today: "2026-12-06" });
const SECRET = "test-secret-0123456789abcdef";
const DAY_MS = 24 * 60 * 60 * 1000;
const OLD_TEXT = "100일 전 대화의 글";

function request(authorization?: string): Request {
  return new Request("http://localhost/api/cron/wake-db", {
    headers: authorization === undefined ? {} : { authorization },
  });
}

/** 100일 전에 끝난 대화 하나와 어제 대화 하나. */
async function oldAndRecent(): Promise<{ old: number; recent: number }> {
  const now = Date.now();
  const reply = {
    kind: "clarification" as const,
    text: "언제요?",
    lines: null,
  };
  const old = await startConversation(
    test.userId,
    { userText: OLD_TEXT, reply },
    undefined,
    new Date(now - 100 * DAY_MS),
  );
  const recent = await startConversation(
    test.userId,
    { userText: "어제 대화", reply },
    undefined,
    new Date(now - DAY_MS),
  );
  return { old: old.id, recent: recent.id };
}

function captureLogs(): string[] {
  const logged: string[] = [];
  for (const level of ["log", "info", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      logged.push(args.map(String).join(" "));
    });
  }
  return logged;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("B3-37 3번: 매일 정리의 대화 기록 지우기", () => {
  it("예약 작업 비밀 값이 없거나 틀리면 401이고 아무것도 지우지 않는다", async () => {
    captureLogs();
    const { old, recent } = await oldAndRecent();
    vi.stubEnv("CRON_SECRET", undefined);
    expect((await GET(request("Bearer undefined"))).status).toBe(401);
    vi.stubEnv("CRON_SECRET", SECRET);
    expect((await GET(request("Bearer wrong-secret"))).status).toBe(401);
    expect((await GET(request())).status).toBe(401);
    expect(
      (await listConversations(test.userId)).map((item) => item.id).sort(),
    ).toEqual([old, recent].sort());
  });

  it("맞는 비밀 값이면 90일 지난 대화만 지우고, 서버 기록에는 지운 개수만 남는다", async () => {
    const logged = captureLogs();
    const { recent } = await oldAndRecent();
    vi.stubEnv("CRON_SECRET", SECRET);
    expect((await GET(request(`Bearer ${SECRET}`))).status).toBe(200);
    expect(
      (await listConversations(test.userId)).map((item) => item.id),
    ).toEqual([recent]);
    expect(logged).toContain("[대화 기록 정리] 90일 지난 대화 1개 지움");
    for (const line of logged) {
      expect(line).not.toContain(OLD_TEXT);
      expect(line).not.toContain(test.userId);
    }
  });

  it("지울 것이 0개여도 200이고 0개라고 남긴다", async () => {
    const logged = captureLogs();
    vi.stubEnv("CRON_SECRET", SECRET);
    expect((await GET(request(`Bearer ${SECRET}`))).status).toBe(200);
    expect(logged).toContain("[대화 기록 정리] 90일 지난 대화 0개 지움");
    expect(logged).toContain("[지운 일 기록 정리] 90일 지난 줄 0개 지움");
  });
});

describe("B3-38: 매일 정리의 오래된 대기 턴 지우기와 캐시 감시 한 줄 (api-v3 8.4)", () => {
  it("만든 지 6분 지난 pending 턴만 지우고(6분 안의 것은 남김), 서버 기록에 개수만 남긴다", async () => {
    const logged = captureLogs();
    const reply = {
      kind: "clarification" as const,
      text: "언제요?",
      lines: null,
    };
    const y = await test.signUpApprovedUser("y@example.com");
    const stale = await startConversation(test.userId, {
      userText: "a",
      reply,
    });
    const fresh = await startConversation(y.userId, { userText: "b", reply });
    const now = Date.now();
    await beginConversationTurn(
      test.userId,
      stale.id,
      { userText: OLD_TEXT, idempotencyKey: null },
      undefined,
      new Date(now - 6 * 60 * 1000 - 1000),
    );
    await beginConversationTurn(
      y.userId,
      fresh.id,
      { userText: "지금 도는 말", idempotencyKey: null },
      undefined,
      new Date(now - 5 * 60 * 1000),
    );
    vi.stubEnv("CRON_SECRET", SECRET);
    expect((await GET(request(`Bearer ${SECRET}`))).status).toBe(200);
    expect(logged).toContain("[대화 턴 정리] 오래된 대기 턴 1개 지움");
    for (const line of logged) expect(line).not.toContain(OLD_TEXT);
    const pending = (
      await test.db.execute(
        "select conversation_id from conversation_turns where status = 'pending'",
      )
    ).rows as { conversation_id: number }[];
    expect(pending.map((row) => row.conversation_id)).toEqual([fresh.id]);
  });

  it("어제(한국 날짜) 대화 턴 호출 수와 캐시를 하나도 읽지 않은 호출 수를 한 줄로 남긴다 (첫 문장 호출·오늘 호출은 세지 않는다)", async () => {
    const logged = captureLogs();
    const usage = (cacheRead: number) => ({
      input_tokens: 100,
      output_tokens: 10,
      cache_read_input_tokens: cacheRead,
    });
    const yesterday = new Date(Date.now() - DAY_MS);
    for (const cacheRead of [0, 500, 500, 500]) {
      await recordAiUsage(
        {
          userId: test.userId,
          kind: "assistant_turn",
          model: "claude-sonnet-5-5",
          usage: usage(cacheRead),
        },
        undefined,
        yesterday,
      );
    }
    await recordAiUsage(
      {
        userId: test.userId,
        kind: "assistant",
        model: "claude-sonnet-5-5",
        usage: usage(0),
      },
      undefined,
      yesterday,
    );
    vi.stubEnv("CRON_SECRET", SECRET);
    expect((await GET(request(`Bearer ${SECRET}`))).status).toBe(200);
    expect(logged).toContain(
      "[AI 캐시] 어제 대화 호출 4개 중 캐시 안 걸림 1개(25%)",
    );
  });
});
