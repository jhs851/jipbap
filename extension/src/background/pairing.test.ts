import { beforeEach, describe, expect, it } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { normalizePairingCode, pairWithCode, unpair } from "./pairing.ts";
import { requestApi } from "./request-api.ts";
import { fakeApi, json } from "./testing/fake-api.ts";
import { clearToken, readToken, saveToken } from "./token-store.ts";

// F3-10 앞부분 (api-v3 3.2, B3-18): 연결 코드 → 토큰 저장, Bearer, 401이면 로그인 안 됨. 화면은 design-v3 35장을 기다린다.

beforeEach(() => fakeBrowser.reset());

function withAuth(deps: ReturnType<typeof fakeApi>["deps"]) {
  return { ...deps, auth: { readToken, signedOut: clearToken } };
}

describe("연결 코드를 토큰으로 바꾼다", () => {
  it("성공하면 토큰을 저장하고 다음 요청부터 Bearer로 싣는다", async () => {
    const { deps, calls } = fakeApi({
      "/api/extension/token": json({
        ok: true,
        token: "t".repeat(43),
        expiresAt: "2027-03-01T00:00:00.000Z",
      }),
      "/api/today": json({ ok: true, today: "2026-12-06" }),
    });
    const auth = withAuth(deps);

    expect(await pairWithCode(auth, " 1234 5678 ")).toEqual({ kind: "paired" });
    expect(await readToken()).toBe("t".repeat(43));
    expect(calls[0]?.headers.Authorization).toBeUndefined();

    await requestApi("/api/today", auth);
    expect(calls[1]?.headers.Authorization).toBe(`Bearer ${"t".repeat(43)}`);
  });

  it.each([
    ["pairing_code_invalid", 400, { kind: "invalid-code" }],
    ["too_many_attempts", 429, { kind: "too-many", retryAfterSeconds: null }],
    ["unexpected", 500, { kind: "failed" }],
  ] as const)(
    "%s → %o, 토큰은 저장하지 않는다",
    async (reason, status, expected) => {
      const { deps } = fakeApi({
        "/api/extension/token": json({ ok: false, reason }, status),
      });
      expect(await pairWithCode(withAuth(deps), "12345678")).toEqual(expected);
      expect(await readToken()).toBeNull();
    },
  );

  it("429의 Retry-After(초)를 함께 준다", async () => {
    const { deps } = fakeApi({
      "/api/extension/token": {
        status: 429,
        body: JSON.stringify({ ok: false, reason: "too_many_attempts" }),
        headers: { "Retry-After": "125" },
      },
    });
    expect(await pairWithCode(withAuth(deps), "12345678")).toEqual({
      kind: "too-many",
      retryAfterSeconds: 125,
    });
  });

  it("서버에 닿지 못하면 unreachable", async () => {
    const { deps } = fakeApi({ "/api/extension/token": "network-error" });
    expect(await pairWithCode(withAuth(deps), "12345678")).toEqual({
      kind: "unreachable",
    });
  });

  it("코드의 빈칸·붙임표는 떼고 보낸다", () => {
    expect(normalizePairingCode(" 1234-5678 ")).toBe("12345678");
  });
});

describe("로그인이 끝나면 (F3-10 3·4번)", () => {
  it("401 unauthenticated면 토큰을 지우고 signed-out", async () => {
    await saveToken({ token: "old", expiresAt: "2027-01-01T00:00:00.000Z" });
    const { deps } = fakeApi({
      "/api/today": json({ ok: false, reason: "unauthenticated" }, 401),
    });
    expect(await requestApi("/api/today", withAuth(deps))).toEqual({
      kind: "signed-out",
    });
    expect(await readToken()).toBeNull();
  });

  it("403 auto_cart_disabled도 연결 끝남 (design-v3 35.4)", async () => {
    await saveToken({ token: "old", expiresAt: "2027-01-01T00:00:00.000Z" });
    const { deps } = fakeApi({
      "/api/today": json({ ok: false, reason: "auto_cart_disabled" }, 403),
    });
    expect(await requestApi("/api/today", withAuth(deps))).toEqual({
      kind: "signed-out",
    });
    expect(await readToken()).toBeNull();
  });

  it("확장 로그아웃: 서버에 보내고(실패해도) 토큰을 지운다", async () => {
    await saveToken({ token: "old", expiresAt: "2027-01-01T00:00:00.000Z" });
    const { deps, calls } = fakeApi({
      "/api/extension/token": "network-error",
    });
    expect(await unpair(withAuth(deps))).toBe("unreported");
    expect(calls[0]?.headers.Authorization).toBe("Bearer old");
    expect(await readToken()).toBeNull();
  });

  it.each([
    ["성공", json({ ok: true })],
    ["이미 끝남(401)", json({ ok: false, reason: "unauthenticated" }, 401)],
  ])("확장 로그아웃 %s → 서버가 받음", async (_, reply) => {
    await saveToken({ token: "old", expiresAt: "2027-01-01T00:00:00.000Z" });
    const { deps } = fakeApi({ "/api/extension/token": reply });
    expect(await unpair(withAuth(deps))).toBe("reported");
    expect(await readToken()).toBeNull();
  });
});
