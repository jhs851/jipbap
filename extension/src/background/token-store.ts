/**
 * 확장 토큰을 두는 곳 (docs/stack-v2.md E.12, F3-10 5번). `storage.local`에 두고, 접근 수준을 확장 자신의 화면만으로 낮춘다
 * (쿠팡 페이지에 끼워 넣은 콘텐츠 스크립트는 읽지 못한다). 서버가 401을 주면 지운다.
 */
import { browser } from "wxt/browser";

/** 저장 키. 서비스 워커가 이 키의 바뀜을 듣고 탭·아이콘을 고친다 (entrypoints/background.ts) */
export const TOKEN_KEY = "extension-token";

export type StoredToken = { token: string; expiresAt: string };

function isStoredToken(value: unknown): value is StoredToken {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as StoredToken).token === "string" &&
    typeof (value as StoredToken).expiresAt === "string"
  );
}

/** 서비스 워커가 깨어날 때마다 부른다. 콘텐츠 스크립트에서 storage.local을 닫는다 */
export async function restrictTokenStorage(): Promise<void> {
  await browser.storage.local.setAccessLevel({
    accessLevel: "TRUSTED_CONTEXTS",
  });
}

export async function readToken(): Promise<string | null> {
  const stored = await browser.storage.local.get(TOKEN_KEY);
  const value: unknown = stored[TOKEN_KEY];
  return isStoredToken(value) ? value.token : null;
}

export async function saveToken(value: StoredToken): Promise<void> {
  await browser.storage.local.set({ [TOKEN_KEY]: value });
}

export async function clearToken(): Promise<void> {
  await browser.storage.local.remove(TOKEN_KEY);
}
