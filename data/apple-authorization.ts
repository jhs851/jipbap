import "server-only";

/**
 * Apple 토큰 취소 준비 (v3 B3-20, docs/ops-setup-social-login.md 6장, App Store 지침 5.1.1(v)).
 *
 * 앱은 Apple 로그인 직후 받은 authorization code를 `POST /api/me/apple-authorization`으로 보낸다.
 * 서버는 그것을 refresh token으로 바꿔 그 사람의 apple 로그인 수단(account 줄)의 refresh_token 칸에 둔다.
 * 계정을 지울 때 취소 함수(data/social-token-revocation.ts)가 이 값을 먼저 쓴다.
 *
 * 로그인을 막지 않는다: 키가 없거나 교환이 실패해도 `{ ok: true, stored: false }`이고 기록만 남는다.
 */
import { and, eq } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { authAccounts } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import {
  defaultRevocationDeps,
  exchangeAppleAuthorizationCode,
  type RevocationDeps,
} from "./social-token-revocation.ts";

export type SaveAppleAuthorizationResult = { ok: true; stored: boolean };

export async function saveAppleAuthorization(
  userId: UserId,
  code: string,
  db: Database = getDb(),
  deps: RevocationDeps = defaultRevocationDeps(),
): Promise<SaveAppleAuthorizationResult> {
  const appleOf = and(
    eq(authAccounts.userId, userId),
    eq(authAccounts.providerId, "apple"),
  );
  const [apple] = await db
    .select({ id: authAccounts.id })
    .from(authAccounts)
    .where(appleOf);
  // Apple로 이어진 계정이 아니면 바꿀 것이 없다 (Apple을 부르지 않는다)
  if (apple === undefined) return { ok: true, stored: false };
  const exchanged = await exchangeAppleAuthorizationCode(code, deps);
  if (!exchanged.ok) return { ok: true, stored: false };
  await db
    .update(authAccounts)
    .set({ refreshToken: exchanged.refreshToken, updatedAt: new Date() })
    .where(appleOf);
  return { ok: true, stored: true };
}
