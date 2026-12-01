/**
 * Apple·Google ID 토큰을 흉내 내는 테스트 준비물 (B3-04·05).
 *
 * 테스트마다 RSA 키를 만들어 토큰에 서명하고, 로그인 라이브러리가 공개 키를 받으러 가는 주소
 * (Apple `appleid.apple.com/auth/keys`, Google `www.googleapis.com/oauth2/v3/certs`)만 가짜 응답으로 바꾼다.
 * 네트워크에 나가지 않는다. 다른 주소를 부르면 테스트가 실패하도록 던진다.
 */
import {
  createPrivateKey,
  generateKeyPairSync,
  type KeyObject,
  sign,
} from "node:crypto";

export const APPLE_ISSUER = "https://appleid.apple.com";
export const GOOGLE_ISSUER = "https://accounts.google.com";
const KEY_URLS = [
  "https://appleid.apple.com/auth/keys",
  "https://www.googleapis.com/oauth2/v3/certs",
];

type SigningKey = { kid: string; privateKey: KeyObject; jwk: JsonWebKey };

function newKey(kid: string): SigningKey {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const jwk = publicKey.export({ format: "jwk" });
  return {
    kid,
    privateKey: createPrivateKey(
      privateKey.export({ format: "pem", type: "pkcs8" }),
    ),
    jwk: { ...jwk, kid, alg: "RS256", use: "sig" } as JsonWebKey,
  };
}

function base64url(value: string | Buffer): string {
  return Buffer.from(value).toString("base64url");
}

/** 공개된 키(제공자가 내놓은 키)와, 공개되지 않은 키(위조용)를 만든다. */
export function createFakeIdTokenIssuer() {
  const published = newKey("published-key");
  const forger = newKey("published-key"); // 같은 kid, 다른 키: 서명이 맞지 않는다

  function signToken(
    claims: Record<string, unknown>,
    key: SigningKey = published,
  ): string {
    const header = base64url(
      JSON.stringify({ alg: "RS256", kid: key.kid, typ: "JWT" }),
    );
    const payload = base64url(JSON.stringify(claims));
    const signature = sign(
      "sha256",
      Buffer.from(`${header}.${payload}`),
      key.privateKey,
    );
    return `${header}.${payload}.${base64url(signature)}`;
  }

  /** globalThis.fetch 자리에 넣는다. 공개 키 주소에만 답한다. */
  const fetchStub = async (
    input: string | URL | Request,
  ): Promise<Response> => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    if (!KEY_URLS.includes(url)) {
      throw new Error(`테스트에서 밖으로 나가는 요청: ${url}`);
    }
    return Response.json({ keys: [published.jwk] });
  };

  return {
    fetchStub,
    /** 지금 시각 기준으로 유효한 토큰. overrides로 칸을 바꾸거나 지운다(undefined). */
    token(claims: Record<string, unknown>): string {
      const now = Math.floor(Date.now() / 1000);
      return signToken({ iat: now, exp: now + 600, ...claims });
    },
    /** 공개되지 않은 키로 서명한 토큰 (위조). */
    forgedToken(claims: Record<string, unknown>): string {
      const now = Math.floor(Date.now() / 1000);
      return signToken({ iat: now, exp: now + 600, ...claims }, forger);
    },
    /** 만료된 토큰. */
    expiredToken(claims: Record<string, unknown>): string {
      const now = Math.floor(Date.now() / 1000);
      return signToken({ iat: now - 7200, exp: now - 3600, ...claims });
    },
  };
}
