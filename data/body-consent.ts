import "server-only";

/**
 * 몸 정보 동의 둘: 기록·거두기 (v3 묶음 나 B3-40, docs/api-v3.md 8.1·8.2·8.5·8.6, decisions 325행, 묶음 나 팀 기본값 3).
 *
 * - ① 몸 정보 저장 동의(body_storage)와 ② 몸 정보 AI 전송 동의(body_ai)는 consent_records에 AI 동의와 같은 모양으로 남는다:
 *   동의는 줄을 더하고(같은 버전의 유효한 줄이 있으면 더하지 않음), 거두기는 거두지 않은 줄에 시각을 적는다. 이력은 계정을 지울 때까지 남는다.
 * - 유효 = 거두지 않았고 버전이 받는 목록(domain/body-consent-versions.ts) 안. 목록 밖이면 다시 동의 전(outdated)이다.
 * - ① 거두기는 한 트랜잭션에서 그 사람의 몸무게 기록·몸 정보를 지우고, ①·②를 거두고, 지운 일(body_info)을 남긴다(복원 때 다시 지움).
 *   하루 기준(settings)·대화 기록·동의 이력은 그대로다 (B3-40 5번).
 * - ② 동의는 ①이 유효하고 AI 켜짐 + AI 첫 사용 동의가 유효해야 한다 (B3-40 3번). ② 거두기는 몸 정보를 건드리지 않는다 (4번).
 * - 몸 정보 쓰기는 사람마다 한 줄로 선다(권고 잠금 BODY_WRITE_LOCK). ① 거두기와 저장(B3-41·46)·② 동의가 엇갈려
 *   거둔 뒤에 몸 정보가 남거나 ① 없이 ②가 생기지 않게. 저장 함수는 lockBodyWrites 뒤 hasValidBodyConsent(①)를 본다.
 * - 테스트는 마지막 인자로 메모리 DB와 시각을 넘긴다. 앱에서는 생략한다.
 */
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import {
  authUsers,
  bodyProfiles,
  consentRecords,
  deletedWeightDates,
  personalDataErasures,
  weightRecords,
} from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import {
  type BodyConsentKind,
  type BodyConsentVersions,
  type BodyConsentView,
  bodyConsentStatusOf,
  bodyConsentVersionsOf,
  isAcceptedBodyConsentVersion,
} from "../domain/body-consent.ts";
import { isE2eAiAllowed } from "./ai/e2e-ai-script.ts";
import { hasCurrentAiConsent } from "./ai-consent.ts";
import { devBodyConsentVersion } from "./body-consent-dev-version.ts";
import { userLockKeyOf } from "./week-store.ts";

/**
 * 몸 정보 쓰기를 한 줄로 세우는 잠금의 첫 번호. 뜻이 있는 숫자가 아니라 이 용도로 정해 둔 값이다
 * (식단 7001, 레시피 7002, 대화 7003과 겹치지 않게 했다). 둘째 번호는 사용자다.
 */
const BODY_WRITE_LOCK = 7004;

/** 그 사람의 몸 정보 쓰기(①·② 동의·거두기, 몸 정보·몸무게·건강 앱 저장)를 한 줄로 세운다. 트랜잭션 안에서 부른다. */
export async function lockBodyWrites(
  tx: Database,
  userId: UserId,
): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(${BODY_WRITE_LOCK}::int4, ${userLockKeyOf(userId)}::int4)`,
  );
}

type Env = Record<string, string | undefined>;

/**
 * 그 종류의 받는 버전과 지금 버전. E2E 서버(가짜 AI 대본과 같은 막음: Vercel 아님 + 오늘 고정 + E2E용 로컬 DB)에서만
 * 시험 버전(BODY_CONSENT_E2E_VERSION)을 더 받는다. 운영·개발 서버는 domain/body-consent-versions.ts의 목록 그대로다(B3-47 전에는 비어 있음).
 * 예외: 개발 서버에서 BODY_CONSENT_DEV_VERSION을 켠 때만 그 버전을 더 받는다(실제 AI 확인용, data/body-consent-dev-version.ts의 조건).
 */
export function bodyConsentVersions(
  kind: BodyConsentKind,
  env: Env = process.env,
): BodyConsentVersions {
  return bodyConsentVersionsOf(kind, {
    e2e: isE2eAiAllowed(env),
    devVersion: devBodyConsentVersion(env),
  });
}

/** 그 종류의 거두지 않은 동의 줄의 버전들. */
async function unwithdrawnVersions(
  db: Database,
  userId: UserId,
  kind: BodyConsentKind,
): Promise<string[]> {
  const rows = await db
    .select({ version: consentRecords.version })
    .from(consentRecords)
    .where(
      and(
        eq(consentRecords.userId, userId),
        eq(consentRecords.kind, kind),
        isNull(consentRecords.withdrawnAt),
      ),
    );
  return rows.map((row) => row.version);
}

/**
 * 그 사람에게 그 종류의 유효한 동의가 있는가 (거두지 않았고 버전이 받는 목록 안).
 * ①이면 몸 정보·몸무게·건강 앱 저장의 확인 지점이다 (B3-40 1·6번, B3-41 6번, B3-46 6번).
 */
export async function hasValidBodyConsent(
  userId: UserId,
  kind: BodyConsentKind,
  db: Database = getDb(),
): Promise<boolean> {
  const { accepted } = bodyConsentVersions(kind);
  if (accepted.length === 0) return false;
  const [found] = await db
    .select({ id: consentRecords.id })
    .from(consentRecords)
    .where(
      and(
        eq(consentRecords.userId, userId),
        eq(consentRecords.kind, kind),
        isNull(consentRecords.withdrawnAt),
        inArray(consentRecords.version, [...accepted]),
      ),
    )
    .limit(1);
  return found !== undefined;
}

/**
 * 그 종류의 거두지 않은 동의 줄이 있는가 (버전은 보지 않는다). 몸 정보 읽기의 확인 지점이다: ① 없음·거둠이면 읽기가 빈 값이고,
 * 다시 동의 전(버전이 목록 밖)이면 저장은 막혀도 읽기는 된다 (B3-40 1·6번, 묶음 나 팀 기본값 3).
 */
export async function hasUnwithdrawnBodyConsent(
  userId: UserId,
  kind: BodyConsentKind,
  db: Database = getDb(),
): Promise<boolean> {
  return (await unwithdrawnVersions(db, userId, kind)).length > 0;
}

/** `GET /api/me`의 bodyConsent: ①·②의 상태와 앱이 보여 줄 지금 문구 버전 (B3-40 2번, api-v3 8.2). */
export async function getBodyConsentView(
  userId: UserId,
  db: Database = getDb(),
): Promise<BodyConsentView> {
  const state = async (kind: BodyConsentKind) => {
    const versions = bodyConsentVersions(kind);
    return {
      status: bodyConsentStatusOf(
        versions,
        await unwithdrawnVersions(db, userId, kind),
      ),
      version: versions.current,
    };
  };
  return { storage: await state("body_storage"), ai: await state("body_ai") };
}

/** 같은 버전의 유효한 줄이 없으면 동의 줄 하나를 더한다 (두 번 눌러도 한 줄). */
async function recordAgreement(
  tx: Database,
  userId: UserId,
  kind: BodyConsentKind,
  version: string,
  now: Date,
): Promise<void> {
  const [existing] = await tx
    .select({ id: consentRecords.id })
    .from(consentRecords)
    .where(
      and(
        eq(consentRecords.userId, userId),
        eq(consentRecords.kind, kind),
        eq(consentRecords.version, version),
        isNull(consentRecords.withdrawnAt),
      ),
    )
    .limit(1);
  if (existing !== undefined) return;
  await tx
    .insert(consentRecords)
    .values({ userId, kind, version, agreedAt: now });
}

/** 그 종류들의 거두지 않은 줄에 거둔 시각을 적는다. 거둔 줄 수를 돌려준다. */
async function withdraw(
  tx: Database,
  userId: UserId,
  kinds: readonly BodyConsentKind[],
  now: Date,
): Promise<number> {
  const rows = await tx
    .update(consentRecords)
    .set({ withdrawnAt: now })
    .where(
      and(
        eq(consentRecords.userId, userId),
        inArray(consentRecords.kind, [...kinds]),
        isNull(consentRecords.withdrawnAt),
      ),
    )
    .returning({ id: consentRecords.id });
  return rows.length;
}

export type AgreeToBodyStorageConsentResult =
  | { ok: true }
  | { ok: false; reason: "invalid_input" };

/**
 * ① 동의 (`POST /api/me/body-storage-consent`). 받는 버전이 아니면 invalid_input이고 아무것도 남기지 않는다.
 * ①을 거둔 뒤 다시 동의하면 빈 몸 정보에서 시작한다(거둘 때 지웠다, B3-40 5번).
 */
export async function agreeToBodyStorageConsent(
  userId: UserId,
  version: unknown,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<AgreeToBodyStorageConsentResult> {
  if (
    !isAcceptedBodyConsentVersion(bodyConsentVersions("body_storage"), version)
  ) {
    return { ok: false, reason: "invalid_input" };
  }
  await db.transaction(async (tx) => {
    await lockBodyWrites(tx, userId);
    await recordAgreement(tx, userId, "body_storage", version, now);
  });
  return { ok: true };
}

/**
 * ① 거두기 (`DELETE /api/me/body-storage-consent`, B3-40 5번, api-v3 8.1 "① 거둠의 지우기"). 한 트랜잭션에서:
 * 그 사람의 몸무게 기록 전부·지운 날 표시(B3-65)와 몸 정보를 지우고, ①·②의 거두지 않은 줄을 거두고, 무엇이든 지우거나 거뒀으면 지운 일(body_info)을 남긴다.
 * 하루 기준·대화 기록·동의 이력·다른 사람의 줄은 건드리지 않는다. 동의가 없어도 ok.
 */
export async function withdrawBodyStorageConsent(
  userId: UserId,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<{ ok: true }> {
  await db.transaction(async (tx) => {
    await lockBodyWrites(tx, userId);
    const weights = await tx
      .delete(weightRecords)
      .where(eq(weightRecords.userId, userId))
      .returning({ date: weightRecords.date });
    // 지운 날 표시도 함께 지운다 (B3-65 3번). 다시 ①에 동의하면 365일을 다시 읽어 돌아온다(design-v3 51.5)
    await tx
      .delete(deletedWeightDates)
      .where(eq(deletedWeightDates.userId, userId));
    const profiles = await tx
      .delete(bodyProfiles)
      .where(eq(bodyProfiles.userId, userId))
      .returning({ userId: bodyProfiles.userId });
    const withdrawn = await withdraw(
      tx,
      userId,
      ["body_storage", "body_ai"],
      now,
    );
    if (weights.length + profiles.length + withdrawn === 0) return;
    await tx
      .insert(personalDataErasures)
      .values({ userId, kind: "body_info", erasedAt: now })
      .onConflictDoNothing();
  });
  return { ok: true };
}

export type AgreeToBodyAiConsentResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        | "body_consent_required"
        | "ai_disabled"
        | "ai_consent_required"
        | "invalid_input";
    };

/**
 * ② 동의 (`POST /api/me/body-ai-consent`, B3-40 3번, api-v3 8.5). 확인 순서: ① 유효(아니면 body_consent_required) →
 * AI 켜짐(ai_disabled) → AI 첫 사용 동의 유효(ai_consent_required) → 받는 버전(invalid_input). 거절이면 아무것도 남기지 않는다.
 * ① 거두기와 엇갈리지 않게 같은 잠금 안에서 ①을 본다.
 */
export async function agreeToBodyAiConsent(
  userId: UserId,
  version: unknown,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<AgreeToBodyAiConsentResult> {
  return db.transaction(async (tx): Promise<AgreeToBodyAiConsentResult> => {
    await lockBodyWrites(tx, userId);
    if (!(await hasValidBodyConsent(userId, "body_storage", tx))) {
      return { ok: false, reason: "body_consent_required" };
    }
    const [user] = await tx
      .select({ aiEnabled: authUsers.aiEnabled })
      .from(authUsers)
      .where(eq(authUsers.id, userId));
    if (user?.aiEnabled !== true) return { ok: false, reason: "ai_disabled" };
    if (!(await hasCurrentAiConsent(userId, tx))) {
      return { ok: false, reason: "ai_consent_required" };
    }
    if (
      !isAcceptedBodyConsentVersion(bodyConsentVersions("body_ai"), version)
    ) {
      return { ok: false, reason: "invalid_input" };
    }
    await recordAgreement(tx, userId, "body_ai", version, now);
    return { ok: true };
  });
}

/** ② 거두기 (`DELETE /api/me/body-ai-consent`, B3-40 4번). 몸 정보·몸무게 기록은 그대로다. 동의가 없어도 ok. */
export async function withdrawBodyAiConsent(
  userId: UserId,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<{ ok: true }> {
  await db.transaction(async (tx) => {
    await lockBodyWrites(tx, userId);
    await withdraw(tx, userId, ["body_ai"], now);
  });
  return { ok: true };
}

/**
 * 저장된 몸 정보를 AI로 보내도 되는가 (공통 사실 4, api-v3 8.8의 1번): ①·② 유효 + AI 켜짐 + AI 첫 사용 동의 유효가 모두일 때만.
 * AI 동의를 거두거나 AI가 꺼지면 ② 줄은 남아도 보내지 않는다. 건강 앱 출처 값을 빼는 일은 data/assistant/body-context.ts가 한다.
 */
export async function canSendBodyInfoToAi(
  userId: UserId,
  db: Database = getDb(),
): Promise<boolean> {
  if (!(await hasValidBodyConsent(userId, "body_storage", db))) return false;
  if (!(await hasValidBodyConsent(userId, "body_ai", db))) return false;
  const [user] = await db
    .select({ aiEnabled: authUsers.aiEnabled })
    .from(authUsers)
    .where(eq(authUsers.id, userId));
  if (user?.aiEnabled !== true) return false;
  return hasCurrentAiConsent(userId, db);
}
