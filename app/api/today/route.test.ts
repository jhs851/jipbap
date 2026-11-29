import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route.ts";

// B2-01 1번(오늘과 그 주의 월요일, 서버가 UTC여도 한국 날짜)과 4번(웹 E2E와 같은 방법으로 오늘 고정)을
// 실제 route.ts의 GET으로 본다. 서버를 띄우지 않고 Request를 넘겨 Response를 검사한다 (docs/api-v2.md 7.1).

function request(headers: Record<string, string> = {}): Request {
  return new Request("http://localhost/api/today", { headers });
}

beforeEach(() => {
  // 서버 시계: UTC 2026-12-05 16:00 = 한국 2026-12-06(일) 01:00
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-05T16:00:00Z") });
  vi.stubEnv("E2E_TODAY", undefined);
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("VERCEL_URL", undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("B2-01 1번: GET /api/today", () => {
  it("서버가 UTC 2026-12-05 16:00이면 한국 날짜 2026-12-06과 그 주의 월요일 2026-11-30이 온다", async () => {
    const response = await GET(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      today: "2026-12-06",
      weekStart: "2026-11-30",
    });
  });

  it("서버의 오늘이 2026-12-06(고정)이어도 같은 값이 온다", async () => {
    vi.useRealTimers();
    vi.stubEnv("E2E_TODAY", "2026-12-06");

    expect(await (await GET(request())).json()).toEqual({
      ok: true,
      today: "2026-12-06",
      weekStart: "2026-11-30",
    });
  });

  it("응답은 JSON이고 저장 금지(no-store)이며 CORS 허용 머리글이 없다 (docs/api-v2.md 6장, 8.3)", async () => {
    const response = await GET(request({ origin: "https://example.com" }));

    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("B2-01 4번: 웹 E2E와 같은 방법(B-21)으로 오늘을 고정한다", () => {
  it("E2E_TODAY를 주면 서버의 오늘이 그 날짜다", async () => {
    vi.stubEnv("E2E_TODAY", "2026-12-02");

    expect(await (await GET(request())).json()).toEqual({
      ok: true,
      today: "2026-12-02",
      weekStart: "2026-11-30",
    });
  });

  it("고정이 켜져 있으면 테스트 도중 머리글 X-E2E-Today로 날짜를 바꿀 수 있다 (웹의 쿠키 e2e-today 자리)", async () => {
    vi.stubEnv("E2E_TODAY", "2026-12-06");

    const body = await (
      await GET(request({ "X-E2E-Today": "2026-12-07" }))
    ).json();

    expect(body).toEqual({
      ok: true,
      today: "2026-12-07",
      weekStart: "2026-12-07",
    });
  });

  it("머리글 값이 날짜가 아니면 무시하고 E2E_TODAY를 쓴다", async () => {
    vi.stubEnv("E2E_TODAY", "2026-12-06");

    const body = await (await GET(request({ "X-E2E-Today": "abc" }))).json();

    expect(body.today).toBe("2026-12-06");
  });

  it("고정이 꺼져 있으면 머리글만으로는 날짜가 바뀌지 않는다", async () => {
    const body = await (
      await GET(request({ "X-E2E-Today": "2026-12-25" }))
    ).json();

    expect(body.today).toBe("2026-12-06");
  });

  it("Vercel에서는 E2E_TODAY와 머리글을 둘 다 읽지 않는다 (B-21과 같은 안전장치)", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("E2E_TODAY", "2026-12-25");

    const body = await (
      await GET(request({ "X-E2E-Today": "2026-12-25" }))
    ).json();

    expect(body.today).toBe("2026-12-06");
  });

  it("E2E_TODAY가 날짜가 아니면 500 unexpected다 (고정한 줄 알고 실제 날짜로 테스트가 돌지 않게)", async () => {
    vi.stubEnv("E2E_TODAY", "tomorrow");
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await GET(request());

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ ok: false, reason: "unexpected" });
  });
});

describe("B2-01 6번 (구현 뒤 추가된 조건): 연도가 넘어가는 주와 한국 자정 경계", () => {
  it("서버가 UTC 2027-01-02 15:00(한국 2027-01-03 00:00)이면 오늘은 2027-01-03(일)이고 그 주의 월요일은 2026-12-28이다", async () => {
    vi.setSystemTime(new Date("2027-01-02T15:00:00Z"));
    expect(await (await GET(request())).json()).toEqual({
      ok: true,
      today: "2027-01-03",
      weekStart: "2026-12-28",
    });
  });

  it("1초 전(UTC 2027-01-02 14:59:59, 한국 2027-01-02 23:59:59)은 아직 2027-01-02(토)이고 주는 같다", async () => {
    vi.setSystemTime(new Date("2027-01-02T14:59:59Z"));
    expect(await (await GET(request())).json()).toEqual({
      ok: true,
      today: "2027-01-02",
      weekStart: "2026-12-28",
    });
  });

  it("다음 주는 2027-01-04다: 한국 2027-01-04 00:00(UTC 2027-01-03 15:00)이 되면 그 주의 월요일이 2027-01-04다", async () => {
    vi.setSystemTime(new Date("2027-01-03T15:00:00Z"));
    expect(await (await GET(request())).json()).toEqual({
      ok: true,
      today: "2027-01-04",
      weekStart: "2027-01-04",
    });
  });
});
