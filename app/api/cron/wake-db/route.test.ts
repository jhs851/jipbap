import { afterEach, describe, expect, it, vi } from "vitest";

// route.ts가 서버의 CRON_SECRET 환경 변수를 읽어 handleWakeRequest에 넘기는지 본다 (B-22 2번·3번).
// 실제 DB 대신 wakeDatabase를 바꿔 끼운다. DB 질의 자체는 data/wake-database.b22.test.ts가 본다.
const wakeDatabase = vi.fn(async () => ({ tables: ["settings", "recipes"] }));
vi.mock("../../../../data/wake-database.ts", () => ({ wakeDatabase }));

const { GET } = await import("./route.ts");

const SECRET = "test-secret-0123456789abcdef";

function request(authorization?: string): Request {
  return new Request("http://localhost/api/cron/wake-db", {
    headers: authorization === undefined ? {} : { authorization },
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
  wakeDatabase.mockClear();
});

describe("GET /api/cron/wake-db", () => {
  it("환경 변수의 CRON_SECRET과 맞는 헤더면 DB를 깨우고 200", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.spyOn(console, "info").mockImplementation(() => {});

    const response = await GET(request(`Bearer ${SECRET}`));

    expect(response.status).toBe(200);
    expect(wakeDatabase).toHaveBeenCalledTimes(1);
  });

  it("환경 변수에 CRON_SECRET이 없으면 401이고 DB를 부르지 않는다", async () => {
    vi.stubEnv("CRON_SECRET", undefined);
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const response = await GET(request("Bearer undefined"));

    expect(response.status).toBe(401);
    expect(wakeDatabase).not.toHaveBeenCalled();
  });
});
