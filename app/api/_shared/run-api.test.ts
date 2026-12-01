import { notFound } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiJson } from "./api-json.ts";
import { runApi } from "./run-api.ts";

// B2-01 공통 응답 규칙: 예상 못 한 오류는 500 { ok: false, reason: "unexpected" } (docs/api-v2.md 2.2).

// 로그인 검사(B3-02)는 app/api/session-required.b3-02.test.ts가 본다. 여기서는 전환 전 모드의 세션 없는 요청으로 둔다.
vi.mock("../../../data/access.ts", () => ({
  resolveApiAccess: async () => ({ ok: true, access: { kind: "legacy" } }),
}));

function request(headers: Record<string, string> = {}): Request {
  return new Request(
    "http://localhost/api/weeks/2026-12-07/plan?secret=query-value-xyz",
    { headers },
  );
}

function loggedText(): string {
  return vi
    .mocked(console.error)
    .mock.calls.map((args) => args.map(String).join(" "))
    .join("\n");
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("runApi", () => {
  it("일이 끝나면 그 응답을 그대로 돌려준다", async () => {
    const response = await runApi(request(), async () => apiJson({ ok: true }));
    expect(response.status).toBe(200);
    expect(console.error).not.toHaveBeenCalled();
  });

  it("예외가 나면 500 unexpected이고 응답에 오류 내용을 싣지 않는다", async () => {
    const response = await runApi(request(), async () => {
      throw new Error("connect ECONNREFUSED 10.0.0.1:6543");
    });

    expect(response.status).toBe(500);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe(
      JSON.stringify({ ok: false, reason: "unexpected" }),
    );
  });

  it("로그에는 메서드, 경로, X-Jipbap-Client를 남기고 질의 문자열과 Authorization은 남기지 않는다", async () => {
    await runApi(
      request({
        "X-Jipbap-Client": "ios/42",
        authorization: "Bearer unlock-key-xyz",
      }),
      async () => {
        throw new Error("boom");
      },
    );

    const text = loggedText();
    expect(text).toContain("GET /api/weeks/2026-12-07/plan");
    expect(text).toContain("ios/42");
    expect(text).not.toContain("query-value-xyz");
    expect(text).not.toContain("unlock-key-xyz");
  });

  it("X-Jipbap-Client가 길면 잘라서 남긴다", async () => {
    await runApi(request({ "X-Jipbap-Client": "x".repeat(500) }), async () => {
      throw new Error("boom");
    });
    expect(loggedText()).not.toContain("x".repeat(65));
  });

  it("Next.js의 내부 오류(notFound 등)는 잡지 않고 다시 던진다", async () => {
    await expect(runApi(request(), async () => notFound())).rejects.toThrow();
    expect(console.error).not.toHaveBeenCalled();
  });
});
