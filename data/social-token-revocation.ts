/**
 * Apple·Google 토큰 취소 (v3 B3-15 3번, docs/v3-auth-design.md 6장, docs/ops-setup-social-login.md 4장).
 *
 * 계정을 지울 때 그 사람의 Apple·Google 로그인 수단마다 부른다. **실패해도 던지지 않는다**: 우리 DB의 삭제는 계속하고,
 * 결과를 서버 기록(console)에 남긴다. 기록에는 수단과 이유만 적고 계정 번호·이메일·토큰은 적지 않는다.
 *
 * - Apple: `POST https://appleid.apple.com/auth/revoke` (client_id = 번들 ID, client_secret = .p8 키로 서명한 짧은 JWT).
 *   서버에 키(APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY)가 없으면 건너뛰고 기록한다.
 * - Google: `POST https://oauth2.googleapis.com/revoke` (비밀 값 없음).
 * - 취소할 토큰(refresh 또는 access token)은 account 줄에 있어야 한다. 지금 앱은 ID 토큰만 보내므로 대개 없다.
 *   그때도 건너뛰고 기록한다 (B3-15 보고: 앱이 Apple authorization code·Google access token을 보내야 실제로 취소된다).
 *
 * 이 파일은 "server-only"를 import하지 않는다: data/auth-core.ts(E2E 초기화가 node로 부름)가 계정 삭제 훅에서 쓴다.
 */
import { createPrivateKey, sign } from "node:crypto";

export type SocialAccountTokens = {
  providerId: string;
  accessToken: string | null;
  refreshToken: string | null;
};

/** Apple 토큰 취소에 필요한 서버 값. 셋 중 하나라도 없으면 Apple 취소를 건너뛴다. */
export type AppleRevokeKeys = {
  clientId: string;
  teamId: string;
  keyId: string;
  /** .p8 파일 내용(PEM). 환경 변수에 줄바꿈을 `\n`으로 넣어도 된다. */
  privateKey: string;
};

export type RevocationOutcome =
  | "revoked"
  | "skipped_no_token"
  | "skipped_no_keys"
  | "failed";

export type RevocationDeps = {
  fetch: typeof fetch;
  apple: AppleRevokeKeys | null;
  now: () => Date;
  log: (message: string) => void;
};

const APPLE_REVOKE_URL = "https://appleid.apple.com/auth/revoke";
const APPLE_TOKEN_URL = "https://appleid.apple.com/auth/token";
const GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke";
/** Apple client_secret JWT의 수명. 쓸 때마다 만들므로 짧게 둔다(Apple 상한 6개월). */
const APPLE_SECRET_TTL_SECONDS = 5 * 60;
/** 취소 요청 한 번의 시간 한도. 넘으면 실패로 기록하고 삭제를 계속한다. */
const REVOKE_TIMEOUT_MS = 5_000;

/** 환경 변수의 Apple 취소 키. 하나라도 비면 null. */
export function appleRevokeKeysFromEnv(
  env: Record<string, string | undefined> = process.env,
): AppleRevokeKeys | null {
  const clientId = env.APPLE_CLIENT_ID ?? "";
  const teamId = env.APPLE_TEAM_ID ?? "";
  const keyId = env.APPLE_KEY_ID ?? "";
  const privateKey = (env.APPLE_PRIVATE_KEY ?? "").replaceAll("\\n", "\n");
  if ([clientId, teamId, keyId, privateKey].some((value) => value === "")) {
    return null;
  }
  return { clientId, teamId, keyId, privateKey };
}

export function defaultRevocationDeps(): RevocationDeps {
  return {
    fetch: (input, init) => fetch(input, init),
    apple: appleRevokeKeysFromEnv(),
    now: () => new Date(),
    log: (message) => console.warn(message),
  };
}

/** Apple client_secret: ES256 JWT (iss = 팀 ID, sub = 번들 ID, aud = https://appleid.apple.com). */
export function appleClientSecret(keys: AppleRevokeKeys, now: Date): string {
  const issuedAt = Math.floor(now.getTime() / 1000);
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = encode({ alg: "ES256", kid: keys.keyId });
  const payload = encode({
    iss: keys.teamId,
    iat: issuedAt,
    exp: issuedAt + APPLE_SECRET_TTL_SECONDS,
    aud: "https://appleid.apple.com",
    sub: keys.clientId,
  });
  const signature = sign("sha256", Buffer.from(`${header}.${payload}`), {
    key: createPrivateKey(keys.privateKey),
    dsaEncoding: "ieee-p1363",
  }).toString("base64url");
  return `${header}.${payload}.${signature}`;
}

/** 취소할 토큰: refresh token이 있으면 그것(Apple은 그 사람의 모든 토큰이 끝난다), 없으면 access token. */
function tokenOf(
  account: SocialAccountTokens,
): { token: string; hint: "refresh_token" | "access_token" } | null {
  if (account.refreshToken) {
    return { token: account.refreshToken, hint: "refresh_token" };
  }
  if (account.accessToken) {
    return { token: account.accessToken, hint: "access_token" };
  }
  return null;
}

async function post(
  deps: RevocationDeps,
  url: string,
  form: Record<string, string>,
): Promise<boolean> {
  const response = await deps.fetch(url, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form).toString(),
    signal: AbortSignal.timeout(REVOKE_TIMEOUT_MS),
  });
  return response.ok;
}

/** 로그인 수단 하나의 토큰을 취소한다. 던지지 않는다. Apple·Google이 아닌 수단(이메일)은 null. */
export async function revokeSocialAccount(
  account: SocialAccountTokens,
  deps: RevocationDeps,
): Promise<RevocationOutcome | null> {
  const provider = account.providerId;
  if (provider !== "apple" && provider !== "google") return null;
  const label = provider === "apple" ? "Apple" : "Google";
  const outcome = await (async (): Promise<RevocationOutcome> => {
    const token = tokenOf(account);
    if (token === null) return "skipped_no_token";
    if (provider === "apple" && deps.apple === null) return "skipped_no_keys";
    try {
      const ok =
        provider === "apple" && deps.apple !== null
          ? await post(deps, APPLE_REVOKE_URL, {
              client_id: deps.apple.clientId,
              client_secret: appleClientSecret(deps.apple, deps.now()),
              token: token.token,
              token_type_hint: token.hint,
            })
          : await post(deps, GOOGLE_REVOKE_URL, { token: token.token });
      return ok ? "revoked" : "failed";
    } catch {
      return "failed";
    }
  })();
  const reason: Record<RevocationOutcome, string> = {
    revoked: "취소함",
    skipped_no_token: "건너뜀 — 저장된 토큰 없음(ID 토큰 로그인)",
    skipped_no_keys: "건너뜀 — 서버에 Apple 키 없음",
    failed: "실패 — 삭제는 계속함",
  };
  deps.log(`[계정 삭제] ${label} 토큰 취소: ${reason[outcome]}`);
  return outcome;
}

/** 그 사람의 로그인 수단 모두. 던지지 않는다. */
export async function revokeSocialAccounts(
  accounts: readonly SocialAccountTokens[],
  deps: RevocationDeps,
): Promise<RevocationOutcome[]> {
  const outcomes: RevocationOutcome[] = [];
  for (const account of accounts) {
    const outcome = await revokeSocialAccount(account, deps);
    if (outcome !== null) outcomes.push(outcome);
  }
  return outcomes;
}

export type AppleCodeExchange =
  | { ok: true; refreshToken: string }
  | { ok: false; reason: "no_keys" | "failed" };

/**
 * 앱이 받은 Apple authorization code를 refresh token으로 바꾼다 (B3-20, docs/ops-setup-social-login.md 6장).
 * `POST https://appleid.apple.com/auth/token` (grant_type=authorization_code). 키가 없으면 부르지 않는다. 던지지 않는다.
 * 코드·토큰은 기록에 남기지 않는다.
 */
export async function exchangeAppleAuthorizationCode(
  code: string,
  deps: RevocationDeps,
): Promise<AppleCodeExchange> {
  if (deps.apple === null) {
    deps.log("[Apple 연결] refresh token 받기: 건너뜀 — 서버에 Apple 키 없음");
    return { ok: false, reason: "no_keys" };
  }
  try {
    const response = await deps.fetch(APPLE_TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: deps.apple.clientId,
        client_secret: appleClientSecret(deps.apple, deps.now()),
        code,
        grant_type: "authorization_code",
      }).toString(),
      signal: AbortSignal.timeout(REVOKE_TIMEOUT_MS),
    });
    const body = response.ok
      ? ((await response.json()) as { refresh_token?: unknown })
      : {};
    if (typeof body.refresh_token === "string" && body.refresh_token !== "") {
      return { ok: true, refreshToken: body.refresh_token };
    }
  } catch {
    // 아래에서 실패로 기록한다
  }
  deps.log("[Apple 연결] refresh token 받기: 실패 — 로그인은 그대로");
  return { ok: false, reason: "failed" };
}
