import { describe, expect, it } from "vitest";
import { requestApi } from "./request-api.ts";
import { fakeApi, json } from "./testing/fake-api.ts";

describe("서비스 워커의 API 호출 (docs/api-v2.md 2.2·2.4)", () => {
  it("ok: true면 성공이고, 확장 머리글을 붙인다", async () => {
    const { deps, calls } = fakeApi({
      "/api/today": json({ ok: true, today: "2026-12-06" }),
    });
    expect(await requestApi("/api/today", deps)).toEqual({
      kind: "success",
      body: { ok: true, today: "2026-12-06" },
    });
    expect(calls[0]?.headers["X-Jipbap-Client"]).toBe("chrome-extension/0.1.0");
  });

  it.each([
    ["500과 UnexpectedFailure", json({ ok: false, reason: "unexpected" }, 500)],
    ["400 invalid_input", json({ ok: false, reason: "invalid_input" }, 400)],
    ["JSON이 아님(405 빈 본문)", { status: 405, body: "" }],
    ["배열", json([1, 2])],
  ])("%s → 예상 못 한 오류", async (_, reply) => {
    const { deps } = fakeApi({ "/api/today": reply });
    expect(await requestApi("/api/today", deps)).toEqual({
      kind: "unexpected",
    });
  });

  it("서버에 닿지 못하면 unreachable (연결 칸의 문구가 다르다, design-v3 35.3)", async () => {
    const { deps } = fakeApi({ "/api/today": "network-error" });
    expect(await requestApi("/api/today", deps)).toEqual({
      kind: "unreachable",
    });
  });
});
