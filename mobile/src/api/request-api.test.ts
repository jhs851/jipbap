import type { TodaySuccess } from "../../../domain/api-responses.ts";
import { requestApi } from "./request-api";
import { onUnauthenticated, setSessionCookieSource } from "./session-link";

jest.mock("expo-application", () => ({ nativeBuildVersion: "7" }));

const BASE_URL = "http://dev-server.test:3000";
const fetchMock = jest.fn<
  Promise<Response>,
  [input: RequestInfo | URL, init?: RequestInit]
>();

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  // 이 파일은 세션이 없는 요청을 본다 (세션 쿠키는 맨 아래 v3 묶음에서)
  setSessionCookieSource(async () => "");
  process.env.EXPO_PUBLIC_API_BASE_URL = BASE_URL;
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});

describe("F2-01 5번 빌드에 정해진 서버의 앱용 API를 부른다", () => {
  it("EXPO_PUBLIC_API_BASE_URL의 서버로 보내고 어느 빌드인지 머리글에 적는다", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, {
        ok: true,
        today: "2026-12-06",
        weekStart: "2026-11-30",
      }),
    );

    const result = await requestApi<TodaySuccess>("/api/today");

    expect(result).toEqual({
      kind: "success",
      body: { ok: true, today: "2026-12-06", weekStart: "2026-11-30" },
    });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${BASE_URL}/api/today`);
    expect(init?.method).toBe("GET");
    expect(init?.headers).toEqual({ "X-Jipbap-Client": "ios/7" });
    expect(init?.body).toBeUndefined();
  });

  it("서버 주소가 없는 빌드는 부르지 않고 예상 못 한 오류로 다룬다", async () => {
    delete process.env.EXPO_PUBLIC_API_BASE_URL;

    expect(await requestApi("/api/today")).toEqual({ kind: "unexpected" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("api-v2 2.4 쓰기는 언제나 JSON 객체 본문이다", () => {
  it("본문을 주지 않은 POST도 {}를 application/json으로 보낸다", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true }));

    await requestApi("/api/weeks/2026-11-30/plan/confirm", { method: "POST" });

    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.body).toBe("{}");
    expect(init?.headers).toEqual({
      "X-Jipbap-Client": "ios/7",
      "Content-Type": "application/json",
    });
  });

  it("PUT은 받은 본문을 JSON으로 보낸다", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true }));

    await requestApi("/api/settings", {
      method: "PUT",
      body: { proteinTarget: 150 },
    });

    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe('{"proteinTarget":150}');
  });

  it("DELETE는 본문이 없다", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true }));

    await requestApi("/api/meals/2026-12-02/lunch/out", { method: "DELETE" });

    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.body).toBeUndefined();
    expect(init?.headers).toEqual({ "X-Jipbap-Client": "ios/7" });
  });
});

describe("api-v2 2.2 거절과 예상 못 한 오류는 본문으로 나눈다", () => {
  it("그 API의 거절 사유이면 거절이다 (HTTP 상태와 무관)", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, { ok: false, reason: "past_week" }),
    );

    const result = await requestApi("/api/weeks/2026-11-23/plan/regenerate", {
      method: "POST",
      rejectionReasons: ["past_week"],
    });

    expect(result).toEqual({
      kind: "rejected",
      body: { ok: false, reason: "past_week" },
    });
  });

  it("API 층의 4xx 거절도 목록 안이면 거절이다", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(400, { ok: false, reason: "invalid_input" }),
    );

    const result = await requestApi("/api/weeks/abc/plan", {
      rejectionReasons: ["invalid_input"],
    });

    expect(result.kind).toBe("rejected");
  });

  it.each([
    [
      "모르는 reason",
      () => jsonResponse(200, { ok: false, reason: "something_new" }),
    ],
    [
      "500 unexpected",
      () => jsonResponse(500, { ok: false, reason: "unexpected" }),
    ],
    ["405 빈 본문", () => new Response(null, { status: 405 })],
    [
      "429 HTML (방화벽)",
      () => new Response("<html>Too Many Requests</html>", { status: 429 }),
    ],
    ["JSON이지만 객체가 아님", () => jsonResponse(200, [1, 2])],
    ["ok가 없는 객체", () => jsonResponse(200, { today: "2026-12-06" })],
  ])("%s → 예상 못 한 오류", async (_name, makeResponse) => {
    fetchMock.mockResolvedValue(makeResponse());

    const result = await requestApi("/api/weeks/2026-11-30/plan", {
      rejectionReasons: ["past_week"],
    });

    expect(result).toEqual({ kind: "unexpected" });
  });

  it("서버에 닿지 못하면 예상 못 한 오류다", async () => {
    fetchMock.mockRejectedValue(new TypeError("Network request failed"));

    expect(await requestApi("/api/today")).toMatchObject({
      kind: "unexpected",
    });
  });
});

describe("F2-23·F2-24 AI API의 잠금 풀기 값과 기다리는 한도", () => {
  it("bearer를 주면 Authorization 머리글로 보낸다 (api-v2 2.4, 9장)", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true }));

    await requestApi("/api/ai-lock/status", { bearer: "abc123" });

    expect(fetchMock.mock.calls[0]?.[1]?.headers).toEqual({
      "X-Jipbap-Client": "ios/7",
      Authorization: "Bearer abc123",
    });
  });

  it("한도 안에 답이 없으면 예상 못 한 오류로 끝난다 (1.17)", async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new Error("aborted")),
          );
        }),
    );

    const pending = requestApi("/api/assistant/proposals", {
      method: "POST",
      timeoutMs: 60_000,
    });
    jest.advanceTimersByTime(60_000);

    expect(await pending).toEqual({ kind: "unexpected" });
    jest.useRealTimers();
  });

  it("부른 쪽이 멈추면 늦게 온 답도 버리고 예상 못 한 오류다 (16.3 그만두기)", async () => {
    let answer: (response: Response) => void = () => {};
    fetchMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    const controller = new AbortController();

    const pending = requestApi("/api/assistant/proposals", {
      method: "POST",
      signal: controller.signal,
    });
    controller.abort();
    answer(jsonResponse(200, { ok: true }));

    expect(await pending).toEqual({ kind: "unexpected" });
  });
});

describe("F2-01 6번·design-v2 1.17 기본 시간 제한 (읽기 15초, 쓰기 20초)", () => {
  function neverAnswers() {
    fetchMock.mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new Error("aborted")),
          );
        }),
    );
  }

  it("읽기는 15초까지 기다리고 넘으면 예상 못 한 오류(읽기 실패)다", async () => {
    jest.useFakeTimers();
    neverAnswers();
    let settled = false;
    const pending = requestApi("/api/week-to-show").then((result) => {
      settled = true;
      return result;
    });

    jest.advanceTimersByTime(14_999);
    await Promise.resolve();
    expect(settled).toBe(false);
    jest.advanceTimersByTime(1);

    expect(await pending).toEqual({ kind: "unexpected" });
    jest.useRealTimers();
  });

  it("쓰기는 20초까지 기다린다", async () => {
    jest.useFakeTimers();
    neverAnswers();
    let settled = false;
    const pending = requestApi("/api/weeks/2026-11-30/plan/confirm", {
      method: "POST",
    }).then((result) => {
      settled = true;
      return result;
    });

    jest.advanceTimersByTime(15_000);
    await Promise.resolve();
    expect(settled).toBe(false);
    jest.advanceTimersByTime(5_000);

    expect(await pending).toEqual({ kind: "unexpected" });
    jest.useRealTimers();
  });
});

describe("v3 계정 (api-v3 1장, design-v3 31.7)", () => {
  it("기기에 둔 세션 쿠키를 Cookie 머리글로 싣고 iOS가 따로 기억한 쿠키는 섞지 않는다", async () => {
    setSessionCookieSource(async () => "jipbap.session_token=abc");
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true }));

    await requestApi("/api/today");

    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(init?.headers).toMatchObject({ Cookie: "jipbap.session_token=abc" });
    expect(init?.credentials).toBe("omit");
  });

  it("401 unauthenticated면 로그인 모듈에 알리고 예상 못 한 오류로 끝난다", async () => {
    const listener = jest.fn();
    const off = onUnauthenticated(listener);
    fetchMock.mockResolvedValue(
      jsonResponse(401, { ok: false, reason: "unauthenticated" }),
    );

    expect(await requestApi("/api/today")).toEqual({ kind: "unexpected" });
    expect(listener).toHaveBeenCalledTimes(1);
    off();
  });

  it("서버에 닿지 못하면 network 표시가 붙는다 (로그인 묶음의 인터넷 연결 문구, 31.3)", async () => {
    fetchMock.mockRejectedValue(new TypeError("Network request failed"));

    expect(await requestApi("/api/today")).toEqual({
      kind: "unexpected",
      network: true,
    });
  });
});
