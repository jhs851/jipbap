import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route.ts";

// B2-01 2번: 보여줄 주를 v1 B-20(F5)과 같은 판단으로 돌려준다. 서버의 오늘은 2026-12-06(일)이다.
// 4번: 오늘 고정과 머리글 X-E2E-Today도 이 API에 걸린다.

function request(
  query: Record<string, string> = {},
  headers: Record<string, string> = {},
): Request {
  const url = new URL("http://localhost/api/week-to-show");
  for (const [name, value] of Object.entries(query)) {
    url.searchParams.set(name, value);
  }
  return new Request(url, { headers });
}

async function show(
  query: Record<string, string> = {},
  headers: Record<string, string> = {},
): Promise<unknown> {
  const response = await GET(request(query, headers));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  return response.json();
}

beforeEach(() => {
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("VERCEL_URL", undefined);
  vi.stubEnv("E2E_TODAY", "2026-12-06");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("B2-01 2번: GET /api/week-to-show", () => {
  it("보던 주 값 없이 물으면 오늘 주 2026-11-30이고, 골라진 날은 오늘이다", async () => {
    expect(await show()).toEqual({
      ok: true,
      today: "2026-12-06",
      weekStart: "2026-11-30",
      day: "2026-12-06",
    });
  });

  it("보던 주 2026-12-07을 오늘(2026-12-06) 골랐다면 2026-12-07이 온다. 다른 주라 골라진 날은 월요일이다", async () => {
    expect(await show({ week: "2026-12-07", pickedOn: "2026-12-06" })).toEqual({
      ok: true,
      today: "2026-12-06",
      weekStart: "2026-12-07",
      day: "2026-12-07",
    });
  });

  it("그 주를 고른 날이 2026-12-05(날짜가 바뀌었다)면 오늘 주 2026-11-30과 오늘이 온다 (F5)", async () => {
    expect(await show({ week: "2026-12-07", pickedOn: "2026-12-05" })).toEqual({
      ok: true,
      today: "2026-12-06",
      weekStart: "2026-11-30",
      day: "2026-12-06",
    });
  });

  it("오늘 고른 요일이 그 주 안에 있으면 그 날짜가 골라져 있다 (N8)", async () => {
    expect(
      await show({
        week: "2026-12-07",
        day: "2026-12-10",
        pickedOn: "2026-12-06",
      }),
    ).toEqual({
      ok: true,
      today: "2026-12-06",
      weekStart: "2026-12-07",
      day: "2026-12-10",
    });
  });

  it("고른 요일이 보여줄 주 밖이면 그 주의 기본 날(다른 주는 월요일)이다", async () => {
    const body = await show({
      week: "2026-12-07",
      day: "2026-12-03",
      pickedOn: "2026-12-06",
    });
    expect(body).toMatchObject({ weekStart: "2026-12-07", day: "2026-12-07" });
  });

  it("월요일이 아닌 보던 주는 그 날짜가 속한 주로 맞춘다 (v1과 같다)", async () => {
    const body = await show({ week: "2026-12-09", pickedOn: "2026-12-06" });
    expect(body).toMatchObject({ weekStart: "2026-12-07" });
  });

  it.each([
    ["주가 글자", { week: "abc", pickedOn: "2026-12-06" }],
    ["없는 날짜", { week: "2026-02-30", pickedOn: "2026-12-06" }],
    ["고른 날이 글자", { week: "2026-12-07", pickedOn: "abc" }],
    ["고른 요일이 글자", { day: "abc", pickedOn: "2026-12-06" }],
  ])(
    "모양이 틀린 값(%s)은 거절하지 않고 오늘 주·오늘로 돌아간다 (v1과 같다, 500이 아니다)",
    async (_label, query) => {
      expect(await show(query)).toEqual({
        ok: true,
        today: "2026-12-06",
        weekStart: "2026-11-30",
        day: "2026-12-06",
      });
    },
  );
});

describe("B2-01 1·4번: 이 API의 오늘도 서버의 오늘이다", () => {
  it("서버가 UTC 2026-12-05 16:00이면 오늘은 2026-12-06이다", async () => {
    vi.stubEnv("E2E_TODAY", undefined);
    vi.useFakeTimers({
      toFake: ["Date"],
      now: new Date("2026-12-05T16:00:00Z"),
    });

    expect(await show()).toMatchObject({
      today: "2026-12-06",
      weekStart: "2026-11-30",
    });
  });

  it("머리글 X-E2E-Today로 날짜가 바뀐 뒤를 만들면, 전날 고른 주는 버리고 오늘 주가 온다", async () => {
    const body = await show(
      { week: "2026-12-14", pickedOn: "2026-12-06" },
      { "X-E2E-Today": "2026-12-08" },
    );
    expect(body).toEqual({
      ok: true,
      today: "2026-12-08",
      weekStart: "2026-12-07",
      day: "2026-12-08",
    });
  });
});
