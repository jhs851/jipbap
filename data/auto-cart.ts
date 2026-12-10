import "server-only";

/**
 * 장보기의 자동 담기 상태와 쿠팡 위험 안내 동의 (묶음 라 B3-49·B3-50·B3-54, docs/api-v3.md 10.3·10.4·12.1).
 * 확장 토큰과 앱(세션 쿠키) 모두 같은 함수로 상태를 구한다. 앱은 Safari와 같은 규칙이다(B3-54).
 *
 * - 요청마다 사용자 표의 auto_cart_enabled와 동의 줄을 읽는다(캐시 없음). 그래서 심바가 승인 화면에서 끄면 Safari 확장은
 *   다음 장보기 읽기부터 꺼진 모양이 되고, 동의하면 다음 읽기부터 채울 수량이 온다(B3-48 2번, B3-50 2번).
 * - 동의는 consent_records에 kind 'auto_cart'로 AI·몸 정보 동의와 같은 모양으로 남는다: 같은 버전의 유효한 줄이 있으면 더하지 않는다.
 *   거두는 주소는 없다(10.4). 자동 담기를 끄고 다시 켜도 줄은 그대로라 다시 묻지 않는다(B3-50 4번).
 * - 유효 = 거두지 않았고 버전이 받는 목록(domain/auto-cart-consent-versions.ts) 안. 목록에서 뺀 버전의 동의는 다시 동의 전이다(B3-50 3번).
 * - 테스트는 뒤쪽 인자로 메모리 DB·시각·버전을 넘긴다. 앱에서는 생략한다.
 */
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { authUsers, consentRecords } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import {
  type AutoCartCaller,
  type AutoCartConsentVersions,
  autoCartConsentVersionsOf,
  autoCartViewOf,
  type ExtensionAutoCartView,
  isAcceptedAutoCartConsentVersion,
} from "../domain/auto-cart-consent.ts";
import { isE2eAiAllowed } from "./ai/e2e-ai-script.ts";

type Env = Record<string, string | undefined>;

/**
 * 받는 버전과 지금 버전. E2E 서버(가짜 AI 대본과 같은 막음: Vercel 아님 + 오늘 고정 + E2E용 로컬 DB)에서만 시험 버전을 더 받는다.
 * 운영·개발 서버는 domain/auto-cart-consent-versions.ts의 목록 그대로다(첫 버전 전에는 비어 있음).
 */
export function autoCartConsentVersions(
  env: Env = process.env,
): AutoCartConsentVersions {
  return autoCartConsentVersionsOf({ e2e: isE2eAiAllowed(env) });
}

/** 그 사람에게 받는 버전의 쿠팡 위험 안내 동의가 있는가 (거두지 않았고 버전이 받는 목록 안). 목록이 비면 표를 읽지 않고 false. */
export async function hasCurrentAutoCartConsent(
  userId: UserId,
  db: Database = getDb(),
  versions: AutoCartConsentVersions = autoCartConsentVersions(),
): Promise<boolean> {
  if (versions.accepted.length === 0) return false;
  const [found] = await db
    .select({ id: consentRecords.id })
    .from(consentRecords)
    .where(
      and(
        eq(consentRecords.userId, userId),
        eq(consentRecords.kind, "auto_cart"),
        isNull(consentRecords.withdrawnAt),
        inArray(consentRecords.version, [...versions.accepted]),
      ),
    )
    .limit(1);
  return found !== undefined;
}

/**
 * 그 사람·그 요청(확장 토큰 또는 앱)에 줄 자동 담기 상태. 사용자 줄이 없으면(그 사이 지워짐) 꺼짐으로 본다.
 * PC 토큰은 동의를 읽지 않는다(팀 기본값 5). Safari·앱은 켜졌을 때만 동의 줄을 읽는다.
 */
export async function readExtensionAutoCart(
  userId: UserId,
  client: AutoCartCaller,
  db: Database = getDb(),
  versions: AutoCartConsentVersions = autoCartConsentVersions(),
): Promise<ExtensionAutoCartView> {
  const [user] = await db
    .select({ autoCartEnabled: authUsers.autoCartEnabled })
    .from(authUsers)
    .where(eq(authUsers.id, userId));
  const autoCartEnabled = user?.autoCartEnabled === true;
  return autoCartViewOf({
    client,
    autoCartEnabled,
    hasCurrentConsent:
      client !== "pc" && autoCartEnabled
        ? await hasCurrentAutoCartConsent(userId, db, versions)
        : false,
    currentVersion: versions.current,
  });
}

export type AgreeToAutoCartConsentResult =
  | { ok: true }
  | { ok: false; reason: "auto_cart_disabled" | "invalid_input" };

/**
 * 쿠팡 위험 안내 동의 (`POST /api/extension/auto-cart-consent`, B3-50 1번, 10.4).
 * 한 트랜잭션에서 그 사용자 줄을 `for update`로 잡고(승인 화면의 켜고 끄기와 엇갈리지 않게, 두 번 눌러도 한 줄):
 * 1. 자동 담기가 꺼졌으면(사용자 줄 없음 포함) auto_cart_disabled. 아무것도 남기지 않는다.
 * 2. 받는 버전이 아니면 invalid_input. 아무것도 남기지 않는다. (꺼짐을 먼저 본다: 꺼진 사람은 버전과 상관없이 403)
 * 3. 같은 버전의 거두지 않은 줄이 있으면 더하지 않고 ok. 없으면 한 줄(언제, 버전)을 더한다.
 */
export async function agreeToAutoCartConsent(
  userId: UserId,
  version: unknown,
  db: Database = getDb(),
  now: Date = new Date(),
  versions: AutoCartConsentVersions = autoCartConsentVersions(),
): Promise<AgreeToAutoCartConsentResult> {
  return db.transaction(async (tx) => {
    const [user] = await tx
      .select({ autoCartEnabled: authUsers.autoCartEnabled })
      .from(authUsers)
      .where(eq(authUsers.id, userId))
      .for("update");
    if (user?.autoCartEnabled !== true) {
      return { ok: false, reason: "auto_cart_disabled" } as const;
    }
    if (!isAcceptedAutoCartConsentVersion(versions, version)) {
      return { ok: false, reason: "invalid_input" } as const;
    }
    const [existing] = await tx
      .select({ id: consentRecords.id })
      .from(consentRecords)
      .where(
        and(
          eq(consentRecords.userId, userId),
          eq(consentRecords.kind, "auto_cart"),
          eq(consentRecords.version, version),
          isNull(consentRecords.withdrawnAt),
        ),
      )
      .limit(1);
    if (existing === undefined) {
      await tx
        .insert(consentRecords)
        .values({ userId, kind: "auto_cart", version, agreedAt: now });
    }
    return { ok: true } as const;
  });
}
