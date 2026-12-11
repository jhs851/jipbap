import "server-only";

/**
 * AI 첫 사용 동의 (v3 B3-13·14, docs/v3-auth-design.md 1.7의 6번·2장·7.1, docs/api-v3.md 3.2).
 *
 * - hasCurrentAiConsent: 확인 지점 하나. 거두지 않은 동의 가운데 버전이 받는 목록(domain/ai-consent.ts) 안에 있는 것이 있으면 true.
 *   부르는 곳: AI 주소의 입구(data/access.ts의 resolveAiAccess), 일요일 초안의 싫어하는 재료 판정(data/sunday-draft.ts), 내 상태.
 * - AI 켜짐(user.ai_enabled)과 따로 둔다. 심바가 AI를 껐다 켜도 같은 버전의 동의는 남는다 (B3-14 3번).
 * - 동의는 줄을 더하고, 거두기는 거두지 않은 줄에 시각을 적는다. 이력이 남는다(누가, 언제, 어느 버전, 언제 거둠, B3-14 1번).
 */
import { and, eq, inArray, isNull, max } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { consentRecords } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import {
  AI_CONSENT_VERSION,
  AI_CONSENT_VERSIONS,
  AI_PHOTO_CONSENT_VERSIONS,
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

/**
 * 사진 판독(B3-70)을 받는 동의가 있는가 (B3-71, ★ 팀 기본값 13): 거두지 않은 동의 가운데 버전이 AI_PHOTO_CONSENT_VERSIONS 안에 있다.
 * 받는 목록(AI_CONSENT_VERSIONS) 안이기도 하다. 옛 버전(`2026-12-07`)에만 동의한 사람은 false다(다시 동의가 필요).
 */
export async function hasPhotoAiConsent(
  userId: UserId,
  db: Database = getDb(),
): Promise<boolean> {
  const versions = AI_PHOTO_CONSENT_VERSIONS.filter((version) =>
    AI_CONSENT_VERSIONS.includes(version),
  );
  if (versions.length === 0) return false;
  const [found] = await db
    .select({ id: consentRecords.id })
    .from(consentRecords)
    .where(
      and(
        eq(consentRecords.userId, userId),
        eq(consentRecords.kind, "ai"),
        isNull(consentRecords.withdrawnAt),
        inArray(consentRecords.version, versions),
      ),
    )
    .limit(1);
  return found !== undefined;
}

/**
 * 그 사람이 거두지 않은 AI 동의 가운데 가장 새 문구 버전 (B3-71, design-v3 60.7). 없으면(처음·거둠) null.
 * 받는 목록 밖의 옛 버전(3단계 뒤의 `2026-12-07`)도 그대로 돌려준다: 앱은 이 값이 있으면 "다시 동의" 판을, 없으면 보통 동의 시트를 보인다.
 * 시각이 아니라 버전(날짜 글자) 순서로 고른다: 빌드 8이 다른 기기에서 옛 버전을 나중에 보내도 새 버전 동의가 가려지지 않는다.
 */
export async function latestAgreedAiConsentVersion(
  userId: UserId,
  db: Database = getDb(),
): Promise<string | null> {
  const [row] = await db
    .select({ version: max(consentRecords.version) })
    .from(consentRecords)
    .where(
      and(
        eq(consentRecords.userId, userId),
        eq(consentRecords.kind, "ai"),
        isNull(consentRecords.withdrawnAt),
      ),
    );
  return row?.version ?? null;
}

/**
 * `GET /api/me`의 aiConsent: 동의가 필요한가, 앱이 보여 줄 문구의 버전, 그 사람이 동의한 가장 새 버전(B3-71).
 * 1단계 동안 옛 버전에만 동의한 사람은 required: false, agreedVersion: "2026-12-07"이다. 앱은 agreedVersion이
 * 앱의 문구 버전보다 옛것이면 사진을 보내기 전에 다시 동의를 묻는다(design-v3 60.7).
 */
export async function getAiConsentView(
  userId: UserId,
  db: Database = getDb(),
): Promise<{
  required: boolean;
  version: string;
  agreedVersion: string | null;
}> {
  return {
    required: !(await hasCurrentAiConsent(userId, db)),
    version: AI_CONSENT_VERSION,
    agreedVersion: await latestAgreedAiConsentVersion(userId, db),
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
