import { afterEach, describe, expect, it, vi } from "vitest";
import {
  insertAssistantLogs,
  readAssistantLogs,
  setAssistantLogCreatedAt,
} from "../../../../data/testing/assistant-log-rows.ts";
import { setUpRouteTestDatabase } from "../../../../data/testing/route-test-database.ts";

// B3-78 1번: 말로 시키기 기록 90일 정리는 매일 작업(/api/cron/wake-db)에서 돈다 (docs/api-v3.md 19.6).
// 실제 route.ts를 부르고 DB만 메모리 DB로 바꾼다. 경계(89일 23시간·90일 0분)는 data/assistant-log.b3-78.test.ts가 본다.

vi.mock(
  "../../../../db/client.ts",
  async () =>
    (await import("../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { GET } = await import("./route.ts");

const test = setUpRouteTestDatabase({ today: "2027-01-04" });
const SECRET = "test-secret-0123456789abcdef";
const DAY_MS = 24 * 60 * 60 * 1000;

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

describe("B3-78 1번: 매일 정리의 말로 시키기 기록 지우기", () => {
  it("남긴 지 90일 지난 줄만 지우고, 서버 기록에는 지운 개수만 남는다(사용자 id·내용 없음)", async () => {
    const logged = captureLogs();
    await insertAssistantLogs(test.db, test.userId, 2);
    const [old, recent] = await readAssistantLogs(test.db, test.userId);
    if (old === undefined || recent === undefined) throw new Error("줄 없음");
    await setAssistantLogCreatedAt(
      test.db,
      old.id,
      new Date(Date.now() - 91 * DAY_MS),
    );
    vi.stubEnv("CRON_SECRET", SECRET);
    const response = await GET(
      new Request("http://localhost/api/cron/wake-db", {
        headers: { authorization: `Bearer ${SECRET}` },
      }),
    );
    expect(response.status).toBe(200);
    expect(
      (await readAssistantLogs(test.db, test.userId)).map((row) => row.id),
    ).toEqual([recent.id]);
    expect(logged).toContain("[말로 시키기 기록 정리] 90일 지난 줄 1개 지움");
    for (const line of logged) {
      expect(line).not.toContain(test.userId);
      expect(line).not.toContain("시험 문장");
    }
  });
});
