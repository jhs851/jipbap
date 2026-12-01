import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleWakeRequest } from "./wake-request.ts";

// B-22 2번(거절되고 DB에 질의가 나가지 않는다)과 3번(맞는 값이면 질의가 실행되고 성공 응답)을
// 요청 처리 단위로 본다. DB 대신 wake를 바꿔 끼워 몇 번 불렸는지 센다.
const SECRET = "test-secret-0123456789abcdef";
const URL = "http://localhost/api/cron/wake-db";

function request(authorization?: string): Request {
  return new Request(URL, {
    headers: authorization === undefined ? {} : { authorization },
  });
}

/** console.* 로 찍힌 모든 인자를 문자열 하나로 모은다. 비밀 값이 로그에 없는지 볼 때 쓴다. */
function loggedText(): string {
  return [console.info, console.warn, console.error, console.log]
    .flatMap((fn) => vi.mocked(fn).mock.calls)
    .map((args) => args.map(String).join(" "))
    .join("\n");
}

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("handleWakeRequest: 거절 (2번)", () => {
  it.each([
    ["비밀 값 없이", undefined, SECRET],
    ["틀린 값으로", "Bearer wrong-secret", SECRET],
    ["서버에 CRON_SECRET이 없는데", "Bearer undefined", undefined],
    ["서버의 CRON_SECRET이 비었는데", "Bearer ", ""],
  ])(
    "%s 부르면 401이고 DB 질의를 보내지 않는다",
    async (_label, header, cronSecret) => {
      const wake = vi.fn(async () => ({ tables: ["settings", "recipes"] }));

      const response = await handleWakeRequest(request(header), {
        cronSecret,
        wake,
      });

      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ ok: false });
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(wake).not.toHaveBeenCalled();
    },
  );

  it("거절할 때 로그와 응답에 보낸 값도 서버의 비밀 값도 남기지 않는다", async () => {
    const sent = "Bearer sent-but-wrong-value-xyz";
    const response = await handleWakeRequest(request(sent), {
      cronSecret: SECRET,
      wake: async () => ({ tables: [] }),
    });

    const body = await response.text();
    for (const text of [body, loggedText()]) {
      expect(text).not.toContain(SECRET);
      expect(text).not.toContain("sent-but-wrong-value-xyz");
    }
  });
});

describe("handleWakeRequest: 맞는 값 (3번)", () => {
  it("DB 질의를 한 번 보내고 200과 읽은 테이블을 돌려준다", async () => {
    const wake = vi.fn(async () => ({ tables: ["settings", "recipes"] }));

    const response = await handleWakeRequest(request(`Bearer ${SECRET}`), {
      cronSecret: SECRET,
      wake,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      tables: ["settings", "recipes"],
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(wake).toHaveBeenCalledTimes(1);
    expect(loggedText()).not.toContain(SECRET);
  });

  it("질의가 실패하면 500이고 응답에 오류 내용을 싣지 않는다", async () => {
    const response = await handleWakeRequest(request(`Bearer ${SECRET}`), {
      cronSecret: SECRET,
      wake: async () => {
        throw new Error("connect ECONNREFUSED");
      },
    });

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ ok: false });
    expect(console.error).toHaveBeenCalled();
    expect(loggedText()).not.toContain(SECRET);
  });
});

describe("handleWakeRequest: 계정 정리 (B3-15 8번)", () => {
  it("깨우기 뒤 정리를 부르고, 로그에는 개수만 남긴다", async () => {
    const housekeep = vi.fn(async () => ({
      deletedIncomplete: 2,
      purgedDeletedAccountIds: 4,
      accounts: { incomplete: 1, pending: 3, approved: 1 },
    }));
    const response = await handleWakeRequest(request(`Bearer ${SECRET}`), {
      cronSecret: SECRET,
      wake: async () => ({ tables: ["settings", "recipes"] }),
      housekeep,
    });
    expect(response.status).toBe(200);
    expect(housekeep).toHaveBeenCalledTimes(1);
    expect(loggedText()).toContain(
      "[계정 정리] 신청서 전 24시간 지난 계정 2개 지움. 90일 지난 지운 계정 번호 4개 지움. 지금 계정: incomplete 1, pending 3, approved 1",
    );
  });

  it("정리가 실패해도 깨우기 응답은 200이고 실패가 로그에 남는다", async () => {
    const response = await handleWakeRequest(request(`Bearer ${SECRET}`), {
      cronSecret: SECRET,
      wake: async () => ({ tables: ["settings", "recipes"] }),
      housekeep: async () => {
        throw new Error("정리 실패");
      },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      tables: ["settings", "recipes"],
    });
    expect(vi.mocked(console.error)).toHaveBeenCalledWith(
      "[계정 정리] 실패했습니다",
      expect.any(Error),
    );
  });

  it("비밀 값이 없으면 정리도 돌지 않는다", async () => {
    const housekeep = vi.fn(async () => ({
      deletedIncomplete: 0,
      accounts: {},
    }));
    const response = await handleWakeRequest(request(), {
      cronSecret: SECRET,
      wake: async () => ({ tables: [] }),
      housekeep,
    });
    expect(response.status).toBe(401);
    expect(housekeep).not.toHaveBeenCalled();
  });
});
