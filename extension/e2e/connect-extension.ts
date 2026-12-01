import type { BrowserContext, Worker } from "@playwright/test";
import { API_BASE_URL } from "./extension-test.ts";

/**
 * 확장 E2E의 앱 연결 (F3-10, design-v3 35장, api-v3 3.2·4.4).
 *
 * 계정 브랜치(v3/after-b, B3-18)의 서버는 확장 토큰 없이 장보기 주소를 부르면 401이다. 그래서 각 테스트가 DB를 초기화한 뒤
 * E2E 고정 계정(api-v3 4.4, 자동 담기가 켜진 관리자)으로 연결 코드를 받아 토큰으로 바꾸고, 확장 저장소에 넣는다
 * (사람이 연결 칸에 코드를 넣은 것과 같은 결과).
 *
 * main(마이그레이션 B 전)의 서버에는 연결 주소가 없다(404 unknown_endpoint). 그 서버는 Bearer를 보지 않으므로
 * 아무 값이나 넣어 "연결됨"으로만 만든다. merge 뒤에는 이 갈래를 지운다.
 */

/** api-v3 4.4 (v3/after-b의 db/e2e/account.ts). 개발 전용, 운영 비밀 아님. merge 뒤 그 파일에서 가져온다 */
const E2E_ACCOUNT = {
  email: "e2e@example.com",
  password: "e2e-dev-password-1234",
} as const;

/** 확장 토큰 저장 키 (src/background/token-store.ts) */
const TOKEN_KEY = "extension-token";

type StoredToken = { token: string; expiresAt: string };

async function postJson(
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<Response> {
  return fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

/** E2E 고정 계정 세션으로 연결 코드를 받는다. 연결 주소가 없는 서버(main)면 null */
export async function e2ePairingCode(): Promise<string | null> {
  const probe = await postJson("/api/extension/pairing-code", {});
  if (probe.status === 404) return null;
  // 앱과 같은 길: expo-origin을 싣는 이메일 로그인 (api-v3 4.4, data/auth-app-origin.ts)
  const signIn = await postJson("/api/auth/sign-in/email", E2E_ACCOUNT, {
    "expo-origin": "jipbap://",
  });
  if (!signIn.ok) throw new Error(`E2E 계정 로그인 실패: ${signIn.status}`);
  const cookie = signIn.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  const issued = await postJson(
    "/api/extension/pairing-code",
    {},
    { Cookie: cookie, "expo-origin": "jipbap://" },
  );
  const body = (await issued.json()) as { ok: boolean; code?: string };
  if (!body.ok || body.code === undefined) {
    throw new Error(`연결 코드를 받지 못함: ${JSON.stringify(body)}`);
  }
  return body.code;
}

async function e2eToken(): Promise<StoredToken> {
  const code = await e2ePairingCode();
  if (code === null) {
    return {
      token: "e2e-main-server-ignores-bearer",
      expiresAt: "2099-01-01T00:00:00.000Z",
    };
  }
  const response = await postJson("/api/extension/token", { code });
  const body = (await response.json()) as { ok: boolean } & StoredToken;
  if (!body.ok) throw new Error(`토큰을 받지 못함: ${JSON.stringify(body)}`);
  return { token: body.token, expiresAt: body.expiresAt };
}

export async function extensionWorker(
  context: BrowserContext,
): Promise<Worker> {
  return (
    context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"))
  );
}

/** DB를 초기화한 뒤 부른다 (초기화하면 계정 id가 바뀌어 앞의 토큰은 끝난다) */
export async function connectExtension(context: BrowserContext): Promise<void> {
  const token = await e2eToken();
  const worker = await extensionWorker(context);
  await worker.evaluate(
    async ([key, value]) => {
      await chrome.storage.local.set({ [key]: value });
    },
    [TOKEN_KEY, token] as const,
  );
}
