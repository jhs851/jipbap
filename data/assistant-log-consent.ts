import "server-only";

/**
 * 말로 시키기 기록 동의: 켜기·끄기·상태 (v3 묶음 바 B3-75, docs/api-v3.md 19.5, decisions 454행 Q-V3-60 A).
 *
 * - AI 이용 동의와 따로 받는 선택 동의다. consent_records에 kind assistant_log로 AI 동의와 같은 모양으로 남는다:
 *   켜기는 줄을 더하고(같은 버전의 유효한 줄이 있으면 더하지 않음), 끄기는 거두지 않은 줄에 시각을 적는다. 이력은 계정을 지울 때까지 남는다.
 * - 유효 = 끄지 않았고 버전이 받는 목록(domain/assistant-log-consent-versions.ts) 안. B3-80 전에는 목록이 비어 늘 무효였다(★21).
 * - 켜기는 AI 켜짐 + AI 첫 사용 동의가 유효해야 한다 (B3-75 2번). 끄기는 AI가 꺼졌어도 된다.
 * - 끄기는 한 트랜잭션에서 동의를 거두고 그 사람의 기록을 모두 지우고, 무엇이든 거두거나 지웠으면 지운 일(assistant_logs)을 남긴다
 *   (복원 때 다시 지우고 동의도 다시 거둔다, db/backup/backup-data.ts, 19.7). AI 동의 거두기·AI 끔·① 거두기는 이 동의와 기록을 건드리지 않는다(★25).
 * - 기록 넣기(B3-76)와 끄기가 엇갈리지 않게 대화 쓰기 잠금(lockConversationWrites)을 함께 쓴다 (19.3).
 * - 테스트는 마지막 인자로 메모리 DB와 시각을 넘긴다. 앱에서는 생략한다.
 */
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import {
  assistantLogs,
  authUsers,
  consentRecords,
  personalDataErasures,
} from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import {
  type AssistantLogConsentView,
  assistantLogConsentVersionsOf,
} from "../domain/assistant-log.ts";
import {
  type BodyConsentVersions,
  bodyConsentStatusOf,
  isAcceptedBodyConsentVersion,
} from "../domain/body-consent.ts";
import { isE2eAiAllowed } from "./ai/e2e-ai-script.ts";
import { hasCurrentAiConsent } from "./ai-consent.ts";
import { lockConversationWrites } from "./conversations.ts";

type Env = Record<string, string | undefined>;

/** 받는 버전과 지금 버전. E2E 서버(가짜 AI 대본과 같은 막음)에서만 시험 버전을 더 받는다. */
export function assistantLogConsentVersions(
  env: Env = process.env,
): BodyConsentVersions {
  return assistantLogConsentVersionsOf({ e2e: isE2eAiAllowed(env) });
}

/** 거두지 않은 기록 동의 줄의 버전들. */
async function unwithdrawnVersions(
  db: Database,
  userId: UserId,
): Promise<string[]> {
  const rows = await db
    .select({ version: consentRecords.version })
    .from(consentRecords)
    .where(
      and(
        eq(consentRecords.userId, userId),
        eq(consentRecords.kind, "assistant_log"),
        isNull(consentRecords.withdrawnAt),
      ),
    );
  return rows.map((row) => row.version);
}

/** 그 사람에게 유효한 기록 동의가 있는가. 기록을 남기는 확인 지점이다 (B3-76이 부른다, 동의가 없거나 끈 사람은 0줄). */
export async function hasValidAssistantLogConsent(
  userId: UserId,
  db: Database = getDb(),
): Promise<boolean> {
  const { accepted } = assistantLogConsentVersions();
  if (accepted.length === 0) return false;
  const [found] = await db
    .select({ id: consentRecords.id })
    .from(consentRecords)
    .where(
      and(
        eq(consentRecords.userId, userId),
        eq(consentRecords.kind, "assistant_log"),
        isNull(consentRecords.withdrawnAt),
        inArray(consentRecords.version, [...accepted]),
      ),
    )
    .limit(1);
  return found !== undefined;
}

/** `GET /api/me`의 assistantLogConsent (B3-75 1번, api-v3 19.5). */
export async function getAssistantLogConsentView(
  userId: UserId,
  db: Database = getDb(),
): Promise<AssistantLogConsentView> {
  const versions = assistantLogConsentVersions();
  return {
    status: bodyConsentStatusOf(
      versions,
      await unwithdrawnVersions(db, userId),
    ),
    version: versions.current,
  };
}

export type AgreeToAssistantLogConsentResult =
  | { ok: true }
  | {
      ok: false;
      reason: "ai_disabled" | "ai_consent_required" | "invalid_input";
    };

/**
 * 켜기 (`POST /api/me/assistant-log-consent`, B3-75 1~3번). 확인 순서: AI 켜짐(ai_disabled) → AI 첫 사용 동의 유효(ai_consent_required)
 * → 받는 버전(invalid_input). 거절이면 아무것도 남기지 않는다. 같은 버전의 유효한 줄이 있으면 더하지 않는다(두 번 눌러도 한 줄).
 */
export async function agreeToAssistantLogConsent(
  userId: UserId,
  version: unknown,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<AgreeToAssistantLogConsentResult> {
  return db.transaction(
    async (tx): Promise<AgreeToAssistantLogConsentResult> => {
      await lockConversationWrites(tx, userId);
      const [user] = await tx
        .select({ aiEnabled: authUsers.aiEnabled })
        .from(authUsers)
        .where(eq(authUsers.id, userId));
      if (user?.aiEnabled !== true) {
        return { ok: false, reason: "ai_disabled" };
      }
      if (!(await hasCurrentAiConsent(userId, tx))) {
        return { ok: false, reason: "ai_consent_required" };
      }
      if (
        !isAcceptedBodyConsentVersion(assistantLogConsentVersions(), version)
      ) {
        return { ok: false, reason: "invalid_input" };
      }
      const [existing] = await tx
        .select({ id: consentRecords.id })
        .from(consentRecords)
        .where(
          and(
            eq(consentRecords.userId, userId),
            eq(consentRecords.kind, "assistant_log"),
            eq(consentRecords.version, version),
            isNull(consentRecords.withdrawnAt),
          ),
        )
        .limit(1);
      if (existing === undefined) {
        await tx.insert(consentRecords).values({
          userId,
          kind: "assistant_log",
          version,
          agreedAt: now,
        });
      }
      return { ok: true };
    },
  );
}

/**
 * 끄기 (`DELETE /api/me/assistant-log-consent`, B3-75 4번, api-v3 19.5·19.6). 한 트랜잭션에서 거두지 않은 동의 줄에 거둔 시각을 적고,
 * 그 사람의 기록 줄을 모두 지우고, 거두거나 지운 것이 있으면 지운 일(assistant_logs)을 남긴다. 동의가 없어도 ok.
 * 다른 사람의 줄·대화 기록·다른 동의는 건드리지 않는다.
 */
export async function withdrawAssistantLogConsent(
  userId: UserId,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<{ ok: true }> {
  await db.transaction(async (tx) => {
    await lockConversationWrites(tx, userId);
    const withdrawn = await tx
      .update(consentRecords)
      .set({ withdrawnAt: now })
      .where(
        and(
          eq(consentRecords.userId, userId),
          eq(consentRecords.kind, "assistant_log"),
          isNull(consentRecords.withdrawnAt),
        ),
      )
      .returning({ id: consentRecords.id });
    const deleted = await tx
      .delete(assistantLogs)
      .where(eq(assistantLogs.userId, userId))
      .returning({ id: assistantLogs.id });
    if (withdrawn.length + deleted.length === 0) return;
    await tx
      .insert(personalDataErasures)
      .values({ userId, kind: "assistant_logs", erasedAt: now })
      .onConflictDoNothing();
  });
  return { ok: true };
}
