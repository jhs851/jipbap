import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  type AppleRevokeKeys,
  appleClientSecret,
  appleRevokeKeysFromEnv,
  type RevocationDeps,
  revokeSocialAccounts,
} from "./social-token-revocation.ts";

// B3-15 3번: Apple·Google 토큰 취소. 네트워크에 나가지 않는다(가짜 fetch).

const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const PEM = privateKey.export({ format: "pem", type: "pkcs8" }).toString();
const KEYS: AppleRevokeKeys = {
  clientId: "com.jhs851.jipbap",
  teamId: "TEAM123456",
  keyId: "KEY1234567",
  privateKey: PEM,
};
const NOW = new Date("2026-12-01T00:00:00Z");

function deps(overrides: Partial<RevocationDeps> = {}): RevocationDeps & {
  calls: { url: string; body: URLSearchParams }[];
  logs: string[];
} {
  const calls: { url: string; body: URLSearchParams }[] = [];
  const logs: string[] = [];
  return {
    fetch: async (input, init) => {
      calls.push({
        url: String(input),
        body: new URLSearchParams(String(init?.body ?? "")),
      });
      return new Response(null, { status: 200 });
    },
    apple: KEYS,
    now: () => NOW,
    log: (message) => logs.push(message),
    ...overrides,
    calls,
    logs,
  };
}

describe("Apple", () => {
  it("refresh token을 번들 ID와 ES256 client_secret으로 취소한다", async () => {
    const d = deps();
    const outcomes = await revokeSocialAccounts(
      [{ providerId: "apple", accessToken: "a", refreshToken: "r" }],
      d,
    );
    expect(outcomes).toEqual(["revoked"]);
    expect(d.calls).toHaveLength(1);
    const call = d.calls[0];
    expect(call?.url).toBe("https://appleid.apple.com/auth/revoke");
    expect(call?.body.get("client_id")).toBe("com.jhs851.jipbap");
    expect(call?.body.get("token")).toBe("r");
    expect(call?.body.get("token_type_hint")).toBe("refresh_token");

    const [header, payload, signature] = (
      call?.body.get("client_secret") ?? ""
    ).split(".");
    const decode = (part: string | undefined) =>
      JSON.parse(Buffer.from(part ?? "", "base64url").toString("utf8"));
    expect(decode(header)).toEqual({ alg: "ES256", kid: "KEY1234567" });
    expect(decode(payload)).toEqual({
      iss: "TEAM123456",
      sub: "com.jhs851.jipbap",
      aud: "https://appleid.apple.com",
      iat: NOW.getTime() / 1000,
      exp: NOW.getTime() / 1000 + 300,
    });
    expect(
      verify(
        "sha256",
        Buffer.from(`${header}.${payload}`),
        { key: createPublicKey(privateKey), dsaEncoding: "ieee-p1363" },
        Buffer.from(signature ?? "", "base64url"),
      ),
    ).toBe(true);
  });

  it("서버에 키가 없으면 부르지 않고 건너뜀을 기록한다", async () => {
    const d = deps({ apple: null });
    expect(
      await revokeSocialAccounts(
        [{ providerId: "apple", accessToken: null, refreshToken: "r" }],
        d,
      ),
    ).toEqual(["skipped_no_keys"]);
    expect(d.calls).toEqual([]);
    expect(d.logs).toEqual([
      "[계정 삭제] Apple 토큰 취소: 건너뜀 — 서버에 Apple 키 없음",
    ]);
  });

  it("환경 변수: 넷 다 있어야 키로 본다. PEM의 \\n은 줄바꿈으로 바꾼다", () => {
    const env = {
      APPLE_CLIENT_ID: "com.jhs851.jipbap",
      APPLE_TEAM_ID: "T",
      APPLE_KEY_ID: "K",
      APPLE_PRIVATE_KEY: "-----BEGIN-----\\nabc\\n-----END-----",
    };
    expect(appleRevokeKeysFromEnv(env)?.privateKey).toBe(
      "-----BEGIN-----\nabc\n-----END-----",
    );
    expect(appleRevokeKeysFromEnv({ ...env, APPLE_KEY_ID: "" })).toBeNull();
    expect(appleClientSecret(KEYS, NOW).split(".")).toHaveLength(3);
  });
});

describe("Google과 공통", () => {
  it("access token만 있으면 그것을 취소한다 (비밀 값 없음)", async () => {
    const d = deps({ apple: null });
    expect(
      await revokeSocialAccounts(
        [{ providerId: "google", accessToken: "g", refreshToken: null }],
        d,
      ),
    ).toEqual(["revoked"]);
    expect(d.calls[0]?.url).toBe("https://oauth2.googleapis.com/revoke");
    expect(d.calls[0]?.body.toString()).toBe("token=g");
  });

  it("토큰이 없으면(ID 토큰 로그인) 건너뛰고, 이메일 수단은 무시한다", async () => {
    const d = deps();
    expect(
      await revokeSocialAccounts(
        [
          { providerId: "credential", accessToken: null, refreshToken: null },
          { providerId: "apple", accessToken: null, refreshToken: null },
          { providerId: "google", accessToken: null, refreshToken: null },
        ],
        d,
      ),
    ).toEqual(["skipped_no_token", "skipped_no_token"]);
    expect(d.calls).toEqual([]);
  });

  it("네트워크 오류는 던지지 않고 실패로 기록한다", async () => {
    const d = deps({
      fetch: async () => {
        throw new Error("offline");
      },
    });
    expect(
      await revokeSocialAccounts(
        [{ providerId: "google", accessToken: "g", refreshToken: null }],
        d,
      ),
    ).toEqual(["failed"]);
    expect(d.logs).toEqual([
      "[계정 삭제] Google 토큰 취소: 실패 — 삭제는 계속함",
    ]);
  });
});
