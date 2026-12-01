import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { aiUsage } from "../db/schema.ts";
import {
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../db/testing/test-database.ts";
import { insertApprovedUser, TEST_OWNER } from "../db/testing/test-owner.ts";
import type { UserId } from "../domain/account.ts";
import { AI_MONTHLY_ALERT_USD } from "../domain/ai-usage.ts";
import { listApprovedUsers } from "./admin.ts";
import {
  getMonthlyAiTotalUsd,
  getMonthlyAiUsageByUser,
  recordAiUsage,
  reportMonthlyAiCost,
} from "./ai-usage.ts";
import { createSeededDatabase } from "./testing/seeded-database.ts";

// B3-14 4~6번: 사용자별 AI 호출 기록, 이번 달(한국 1일 00:00부터) 합계, 전체 월 비용 경보.

const OTHER = "other-user" as UserId;
/** 한국 12월 1일 00:00 = UTC 11월 30일 15:00. */
const DECEMBER_START = new Date("2026-11-30T15:00:00.000Z");
const IN_DECEMBER = new Date("2026-12-15T03:00:00.000Z");

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
  await insertApprovedUser(test.db, OTHER);
}, MIGRATED_DATABASE_TIMEOUT_MS);

afterAll(async () => {
  await test.close();
});

beforeEach(async () => {
  await test.db.delete(aiUsage);
  vi.restoreAllMocks();
});

/** 대략 금액이 usd가 되는 호출 하나 (출력 토큰만, $10 / 100만 토큰). */
function usageOf(usd: number) {
  return { input_tokens: 0, output_tokens: Math.round(usd * 100_000) };
}

function record(userId: UserId, usd: number, at: Date) {
  return recordAiUsage(
    {
      userId,
      kind: "assistant",
      model: "claude-sonnet-5-5",
      usage: usageOf(usd),
    },
    test.db,
    at,
  );
}

describe("B3-14 4번: 호출마다 사용자별로 호출 수·토큰·대략 금액이 남는다", () => {
  it("한 줄에 누가·언제·어느 길·토큰(캐시 포함)·대략 금액", async () => {
    await recordAiUsage(
      {
        userId: TEST_OWNER,
        kind: "sunday_judge",
        model: "claude-sonnet-5-5",
        usage: {
          input_tokens: 1_000,
          output_tokens: 500,
          cache_creation_input_tokens: 2_000,
          cache_read_input_tokens: 10_000,
        },
      },
      test.db,
      IN_DECEMBER,
    );
    const rows = await test.db.select().from(aiUsage);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      userId: TEST_OWNER,
      kind: "sunday_judge",
      model: "claude-sonnet-5-5",
      calledAt: IN_DECEMBER,
      inputTokens: 1_000,
      outputTokens: 500,
      cacheWriteTokens: 2_000,
      cacheReadTokens: 10_000,
    });
    // 1000×2 + 500×10 + 2000×2.5 + 10000×0.1 = 13,000 / 100만 달러
    expect(rows[0]?.approxUsd).toBeCloseTo(0.013, 6);
  });

  it("기록이 실패해도 던지지 않고 서버 기록에 오류만 남긴다", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      recordAiUsage(
        {
          userId: "no-such-user" as UserId,
          kind: "assistant",
          model: "claude-sonnet-5-5",
          usage: usageOf(1),
        },
        test.db,
        IN_DECEMBER,
      ),
    ).resolves.toBeUndefined();
    expect(logged).toHaveBeenCalledWith(
      "[AI 사용량] 기록하지 못했습니다",
      expect.anything(),
    );
  });
});

describe("B3-14 5번: 이번 달은 한국 날짜 1일 00:00부터", () => {
  it("12월 1일 00:00(한국) 정각의 호출은 12월, 1밀리초 전은 11월이다", async () => {
    await record(TEST_OWNER, 1, new Date(DECEMBER_START.getTime() - 1));
    await record(TEST_OWNER, 2, DECEMBER_START);
    await record(TEST_OWNER, 4, IN_DECEMBER);
    await record(OTHER, 8, IN_DECEMBER);

    const usage = await getMonthlyAiUsageByUser(test.db, IN_DECEMBER);
    expect(usage.get(TEST_OWNER)?.calls).toBe(2);
    expect(usage.get(TEST_OWNER)?.approxUsd).toBeCloseTo(6, 6);
    expect(usage.get(OTHER)?.calls).toBe(1);
    expect(await getMonthlyAiTotalUsd(test.db, IN_DECEMBER)).toBeCloseTo(14, 6);

    // 11월 30일 23:59(한국)에 보면 11월 호출 하나뿐
    const november = await getMonthlyAiUsageByUser(
      test.db,
      new Date(DECEMBER_START.getTime() - 1),
    );
    expect(november.get(TEST_OWNER)).toEqual({ calls: 1, approxUsd: 1 });
  });

  it("승인 화면 사용자 목록에 사람마다 이번 달 호출 수와 대략 금액이 온다(호출 없으면 0)", async () => {
    await record(TEST_OWNER, 0.5, IN_DECEMBER);
    await record(TEST_OWNER, 0.25, IN_DECEMBER);
    const users = await listApprovedUsers(test.db, IN_DECEMBER);
    const owner = users.find((user) => user.userId === TEST_OWNER);
    const other = users.find((user) => user.userId === OTHER);
    expect(owner?.aiThisMonth.calls).toBe(2);
    expect(owner?.aiThisMonth.approxUsd).toBeCloseTo(0.75, 6);
    expect(other?.aiThisMonth).toEqual({ calls: 0, approxUsd: 0 });
  });
});

describe("B3-14 6번: 전체 월 비용 경보", () => {
  it("모든 사용자의 이번 달 합이 경보 값을 처음 넘는 호출에서 한 번 경보가 남는다", async () => {
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    const half = AI_MONTHLY_ALERT_USD / 2;
    await record(TEST_OWNER, half, IN_DECEMBER);
    await record(OTHER, half, IN_DECEMBER);
    expect(alert).not.toHaveBeenCalled();
    // 지난달 호출은 이번 달 합에 들지 않는다
    await record(OTHER, AI_MONTHLY_ALERT_USD, new Date("2026-11-15T00:00:00Z"));
    expect(alert).not.toHaveBeenCalled();

    await record(OTHER, 0.01, IN_DECEMBER);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(String(alert.mock.calls[0]?.[0])).toContain("[AI 비용 경보]");
    await record(TEST_OWNER, 1, IN_DECEMBER);
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it("매일 보고: 넘었으면 경보 줄, 아니면 합계 한 줄만", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    await record(TEST_OWNER, 1, IN_DECEMBER);
    expect(await reportMonthlyAiCost(test.db, IN_DECEMBER)).toBeCloseTo(1, 6);
    expect(info).toHaveBeenCalledTimes(1);
    expect(alert).not.toHaveBeenCalled();

    await record(TEST_OWNER, AI_MONTHLY_ALERT_USD, IN_DECEMBER);
    alert.mockClear();
    await reportMonthlyAiCost(test.db, IN_DECEMBER);
    expect(alert).toHaveBeenCalledTimes(1);
    // 로그에 사용자 id를 남기지 않는다
    for (const call of [...info.mock.calls, ...alert.mock.calls]) {
      expect(String(call[0])).not.toContain(TEST_OWNER);
    }
  });
});
