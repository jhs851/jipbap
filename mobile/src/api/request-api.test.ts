import type { TodaySuccess } from "../../../domain/api-responses.ts";
import { requestApi } from "./request-api";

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

    expect(await requestApi("/api/today")).toEqual({ kind: "unexpected" });
  });
});
