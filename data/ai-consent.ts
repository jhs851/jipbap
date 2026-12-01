import "server-only";

/**
 * AI 첫 사용 동의 (v3 B3-13·14, docs/v3-auth-design.md 1.7의 6번·2장·7.1, docs/api-v3.md 3.2).
 *
 * - hasCurrentAiConsent: 확인 지점 하나. 거두지 않은 동의 가운데 버전이 받는 목록(domain/ai-consent.ts) 안에 있는 것이 있으면 true.
 *   부르는 곳: AI 주소의 입구(data/access.ts의 resolveAiAccess), 일요일 초안의 싫어하는 재료 판정(data/sunday-draft.ts), 내 상태.
 * - AI 켜짐(user.ai_enabled)과 따로 둔다. 심바가 AI를 껐다 켜도 같은 버전의 동의는 남는다 (B3-14 3번).
 * - 동의는 줄을 더하고, 거두기는 거두지 않은 줄에 시각을 적는다. 이력이 남는다(누가, 언제, 어느 버전, 언제 거둠, B3-14 1번).
 */
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { consentRecords } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import {
  AI_CONSENT_VERSION,
  AI_CONSENT_VERSIONS,
  isAcceptedAiConsentVersion,
} from "../domain/ai-consent.ts";

/** 그 사람에게 지금 유효한 AI 동의가 있는가. */
export async function hasCurrentAiConsent(
  userId: UserId,
  db: Database = getDb(),
): Promise<boolean> {
  const [found] = await db
    .select({ id: consentRecords.id })
    .from(consentRecords)
    .where(
      and(
        eq(consentRecords.userId, userId),
        eq(consentRecords.kind, "ai"),
        isNull(consentRecords.withdrawnAt),
        inArray(consentRecords.version, [...AI_CONSENT_VERSIONS]),
      ),
    )
    .limit(1);
  return found !== undefined;
}

/** `GET /api/me`의 aiConsent: 동의가 필요한가와, 앱이 보여 줄 문구의 버전. */
export async function getAiConsentView(
  userId: UserId,
  db: Database = getDb(),
): Promise<{ required: boolean; version: string }> {
  return {
    required: !(await hasCurrentAiConsent(userId, db)),
    version: AI_CONSENT_VERSION,
  };
}

export type AgreeToAiConsentResult =
  | { ok: true }
  | { ok: false; reason: "invalid_input" };

/**
 * 동의 (`POST /api/me/ai-consent`). 받는 버전이 아니면 invalid_input이고 아무것도 남기지 않는다.
 * 같은 버전의 유효한 동의가 이미 있으면 줄을 더하지 않는다(두 번 눌러도 한 줄).
 */
export async function agreeToAiConsent(
  userId: UserId,
  version: unknown,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<AgreeToAiConsentResult> {
  if (!isAcceptedAiConsentVersion(version)) {
    return { ok: false, reason: "invalid_input" };
  }
  const [existing] = await db
    .select({ id: consentRecords.id })
    .from(consentRecords)
    .where(
      and(
        eq(consentRecords.userId, userId),
        eq(consentRecords.kind, "ai"),
        eq(consentRecords.version, version),
        isNull(consentRecords.withdrawnAt),
      ),
    )
    .limit(1);
  if (existing === undefined) {
    await db
      .insert(consentRecords)
      .values({ userId, kind: "ai", version, agreedAt: now });
  }
  return { ok: true };
}

/** 동의 거두기 (`DELETE /api/me/ai-consent`). 거두지 않은 줄 모두에 시각을 적는다. 동의가 없어도 ok. */
export async function withdrawAiConsent(
  userId: UserId,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<{ ok: true }> {
  await db
    .update(consentRecords)
    .set({ withdrawnAt: now })
    .where(
      and(
        eq(consentRecords.userId, userId),
        eq(consentRecords.kind, "ai"),
        isNull(consentRecords.withdrawnAt),
      ),
    );
  return { ok: true };
}
