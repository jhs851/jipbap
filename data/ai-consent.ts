import "server-only";

/**
 * AI 첫 사용 동의의 확인 지점 하나 (v3, tickets-v3 용어 "AI 첫 사용 동의", 설계 1.7의 6번).
 *
 * - B3-13(동의 저장·문구 버전) 전의 임시 판정이다: **관리자(심바 계정)만 동의한 것으로 본다.**
 *   심바는 v2부터 AI를 써 왔고 마이그레이션 B가 AI 켜짐으로 둔 유일한 계정이다. 다른 사용자는 동의를 받을 화면이 아직 없다.
 * - B3-13이 이 함수 안을 consent_records의 "지금 문구 버전의 동의가 있고 거두지 않음"으로 바꾼다. 부르는 쪽은 그대로 둔다.
 * - 부르는 곳: 일요일 초안의 싫어하는 재료 판정(B3-17, data/sunday-draft.ts의 findSundayDraftUsers).
 */
import { eq } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { authUsers } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";

export async function hasCurrentAiConsent(
  userId: UserId,
  db: Database = getDb(),
): Promise<boolean> {
  const [user] = await db
    .select({ role: authUsers.role })
    .from(authUsers)
    .where(eq(authUsers.id, userId));
  return user?.role === "admin";
}
