import { describe, expect, it, vi } from "vitest";
import { unlockKeyOf } from "../../../data/ai-lock-key.ts";
import { runAiApi } from "./ai-guard.ts";
import { apiJson } from "./api-json.ts";

// B2-16 2·6번: AI를 부르는 API는 runAiApi로 감싼다. 잠금을 풀지 않은 요청은 AI를 부르는 일(work)에 닿지 않는다.
// T1의 실제 AI API(B2-17 이후)는 아직 없어서, AI 서비스를 부르는 자리를 가짜 함수로 둔다.

// 로그인 검사(B3-02)는 app/api/session-required.b3-02.test.ts가 본다. 여기서는 전환 전 모드의 세션 없는 요청으로 둔다.
vi.mock("../../../data/access.ts", () => ({
  resolveApiAccess: async () => ({ ok: true, access: { kind: "legacy" } }),
}));

const CODE = "test-code-abcdefghijklmnopqrstuvwx";

function aiRequest(headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/assistant/command", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: "{}",
  });
}

describe("B2-16 2번: 잠금을 풀지 않은 요청", () => {
  it.each([
    ["값 없음", {}],
    ["틀린 값", { Authorization: "Bearer 0000" }],
    ["코드 자체를 보냄", { Authorization: `Bearer ${CODE}` }],
  ])(
    "%s → 403 ai_locked이고 AI 서비스는 불리지 않는다",
    async (_label, headers) => {
      vi.stubEnv("AI_LOCK_CODE", CODE);
      const callAi = vi.fn(async () => apiJson({ ok: true }));

      const response = await runAiApi(aiRequest(headers), callAi);

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ ok: false, reason: "ai_locked" });
      expect(callAi).not.toHaveBeenCalled();
      vi.unstubAllEnvs();
    },
  );

  it("서버에 코드가 없으면 어떤 값도 통과하지 않는다", async () => {
    vi.stubEnv("AI_LOCK_CODE", "");
    const callAi = vi.fn(async () => apiJson({ ok: true }));

    const response = await runAiApi(
      aiRequest({ Authorization: `Bearer ${unlockKeyOf("")}` }),
      callAi,
    );

    expect(response.status).toBe(403);
    expect(callAi).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it("풀린 값이면 AI를 부르는 일이 돈다", async () => {
    vi.stubEnv("AI_LOCK_CODE", CODE);
    const callAi = vi.fn(async () => apiJson({ ok: true }));

    const response = await runAiApi(
      aiRequest({ Authorization: `Bearer ${unlockKeyOf(CODE)}` }),
      callAi,
    );

    expect(response.status).toBe(200);
    expect(callAi).toHaveBeenCalledTimes(1);
    vi.unstubAllEnvs();
  });
});

describe("B2-16 6번: AI를 쓰지 않는 API는 잠금과 상관없다", () => {
  it("코드가 설정돼 있어도 값 없이 GET /api/today가 지금처럼 된다", async () => {
    vi.stubEnv("AI_LOCK_CODE", CODE);
    const { GET } = await import("../today/route.ts");

    const response = await GET(new Request("http://localhost/api/today"));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true });
    vi.unstubAllEnvs();
  });
});

describe("B2-16 5번: 저장소에는 코드의 이름만 있다", () => {
  it(".env.example에 AI_LOCK_CODE가 값 없이 있다", async () => {
    const { readFileSync } = await import("node:fs");
    const lines = readFileSync(".env.example", "utf8").split("\n");

    expect(lines).toContain("AI_LOCK_CODE=");
  });
});
