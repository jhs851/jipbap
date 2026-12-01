import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// 일요일 초안 예약 작업 주소 (B2-15 골격). 비밀 값 검사와 결과 응답만 본다.
// 초안을 만드는 판단은 data/sunday-draft.b2-15.test.ts가 메모리 DB로 본다.
const createSundayDraft = vi.fn();
const findSundayDraftUsers = vi.fn();
vi.mock("../../../../data/sunday-draft.ts", () => ({
  createSundayDraft,
  findSundayDraftUsers,
}));

const { GET } = await import("./route.ts");

const SECRET = "test-secret-0123456789abcdef";

function request(authorization?: string): Request {
  return new Request("http://localhost/api/cron/sunday-draft", {
    headers: authorization === undefined ? {} : { authorization },
  });
}

beforeEach(() => {
  findSundayDraftUsers.mockResolvedValue([
    { userId: "user-a", aiJudgeAllowed: true },
  ]);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  createSundayDraft.mockReset();
  findSundayDraftUsers.mockReset();
});

describe("GET /api/cron/sunday-draft", () => {
  it("CRON_SECRET이 맞지 않으면 401이고 초안을 만들지 않는다", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const response = await GET(request("Bearer wrong"));

    expect(response.status).toBe(401);
    expect(createSundayDraft).not.toHaveBeenCalled();
    expect(findSundayDraftUsers).not.toHaveBeenCalled();
  });

  it("키가 있으면 판정기를 넘긴다 (판정이 실패해도 빼지 않고 만드는 것은 data/가 한다, 172행)", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.spyOn(console, "info").mockImplementation(() => {});
    createSundayDraft.mockResolvedValue({
      ok: true,
      created: true,
      weekStart: "2026-12-07",
      missedDayCount: 0,
      judged: true,
      excludedRecipeIds: [],
      dislikedNotExcluded: null,
      rememberedApplied: 0,
      rememberedUnapplied: [],
    });

    const response = await GET(request(`Bearer ${SECRET}`));

    expect(response.status).toBe(200);
    expect(createSundayDraft).toHaveBeenCalledWith("user-a", {
      judgeDisliked: expect.any(Function),
    });
  });

  it("키가 없으면 판정기 없이 초안 만들기를 부르고(문장이 있으면 judge_failed로 만든다) 결과를 200으로 돌려준다", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    createSundayDraft.mockResolvedValue({
      ok: true,
      created: false,
      weekStart: "2026-12-07",
      reason: "already_exists",
    });

    const response = await GET(request(`Bearer ${SECRET}`));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      ok: true,
      results: [{ reason: "already_exists" }],
    });
    expect(createSundayDraft).toHaveBeenCalledWith("user-a", {
      judgeDisliked: undefined,
    });
  });

  it("생성이 거절되면(예: 점심 레시피 부족) 500으로 돌려줘 Vercel 로그에 실패로 보인다", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.spyOn(console, "info").mockImplementation(() => {});
    createSundayDraft.mockResolvedValue({
      ok: false,
      weekStart: "2026-12-07",
      reason: "lunch_recipes_too_few",
    });

    expect((await GET(request(`Bearer ${SECRET}`))).status).toBe(500);
  });

  it("예외(DB 연결 실패 등)는 500이다. 다음 주는 식단 없음으로 남는다 (B2-15 8번)", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.spyOn(console, "error").mockImplementation(() => {});
    createSundayDraft.mockRejectedValue(new Error("DB에 닿지 못했다"));

    expect((await GET(request(`Bearer ${SECRET}`))).status).toBe(500);
  });

  it("사용자마다 한 번씩 부르고, 한 사람이 예외여도 다음 사람은 만든다. 하나라도 실패면 500이고 응답·로그에 사용자 id가 없다 (B3-09)", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    findSundayDraftUsers.mockResolvedValue([
      { userId: "user-a", aiJudgeAllowed: true },
      { userId: "user-b", aiJudgeAllowed: true },
    ]);
    createSundayDraft
      .mockRejectedValueOnce(new Error("user-a의 DB 오류"))
      .mockResolvedValueOnce({
        ok: true,
        created: false,
        weekStart: "2026-12-07",
        reason: "already_exists",
      });

    const response = await GET(request(`Bearer ${SECRET}`));

    expect(response.status).toBe(500);
    expect(createSundayDraft).toHaveBeenNthCalledWith(1, "user-a", {
      judgeDisliked: undefined,
    });
    expect(createSundayDraft).toHaveBeenNthCalledWith(2, "user-b", {
      judgeDisliked: undefined,
    });
    const body = await response.text();
    expect(JSON.parse(body)).toEqual({
      ok: false,
      results: [
        { ok: false, reason: "unexpected" },
        {
          ok: true,
          created: false,
          weekStart: "2026-12-07",
          reason: "already_exists",
        },
      ],
    });
    expect(body).not.toContain("user-b");
    const logged = vi
      .mocked(console.info)
      .mock.calls.map((args) => args.join(" "))
      .join("\n");
    expect(logged).toContain("사용자 2/2");
    expect(logged).not.toContain("user-b");
  });

  it("B3-17 3번: 키가 있어도 AI 꺼짐·동의 전인 사람에게는 판정기를 넘기지 않는다 (AI를 부르지 않는다)", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.spyOn(console, "info").mockImplementation(() => {});
    findSundayDraftUsers.mockResolvedValue([
      { userId: "user-a", aiJudgeAllowed: true },
      { userId: "user-b", aiJudgeAllowed: false },
    ]);
    createSundayDraft.mockResolvedValue({
      ok: true,
      created: false,
      weekStart: "2026-12-07",
      reason: "already_exists",
    });

    const response = await GET(request(`Bearer ${SECRET}`));

    expect(response.status).toBe(200);
    expect(createSundayDraft).toHaveBeenNthCalledWith(1, "user-a", {
      judgeDisliked: expect.any(Function),
    });
    expect(createSundayDraft).toHaveBeenNthCalledWith(2, "user-b", {
      judgeDisliked: undefined,
    });
  });

  it("초안을 만들 사용자가 없으면 아무것도 부르지 않고 200이다", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    findSundayDraftUsers.mockResolvedValue([]);

    const response = await GET(request(`Bearer ${SECRET}`));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, results: [] });
    expect(createSundayDraft).not.toHaveBeenCalled();
  });
});
