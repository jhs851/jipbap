import type { BrowserContext, Worker } from "@playwright/test";
import type {
  ExtensionTokenResponse,
  PairingCodeResponse,
} from "../../domain/api-responses.ts";
import { appFetch } from "./app-session.ts";
import { API_BASE_URL } from "./extension-test.ts";

/**
 * 확장 E2E의 앱 연결 (F3-10, design-v3 35장, api-v3 3.2·4.4).
 *
 * 서버(B3-18)는 확장 토큰 없이 장보기 주소를 부르면 401이다. 그래서 각 테스트가 DB를 초기화한 뒤
 * E2E 고정 계정(api-v3 4.4, 자동 담기가 켜진 관리자)으로 연결 코드를 받아 토큰으로 바꾸고, 확장 저장소에 넣는다
 * (사람이 연결 칸에 코드를 넣은 것과 같은 결과).
 */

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

/** E2E 고정 계정 세션으로 연결 코드를 받는다 */
export async function e2ePairingCode(): Promise<string> {
  const issued = await appFetch("/api/extension/pairing-code", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  const body = (await issued.json()) as PairingCodeResponse;
  if (!body.ok) {
    throw new Error(`연결 코드를 받지 못함: ${JSON.stringify(body)}`);
  }
  return body.code;
}

/** E2E 고정 계정으로 받은 진짜 확장 토큰 (연결 코드 → 토큰) */
export async function e2eToken(): Promise<StoredToken> {
  const code = await e2ePairingCode();
  const response = await postJson("/api/extension/token", { code });
  const body = (await response.json()) as ExtensionTokenResponse;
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
