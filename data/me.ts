import "server-only";

/**
 * 내 상태와 신청서 (v3 B3-03, docs/api-v3.md 3.2).
 *
 * - getMe: 세션의 사용자 한 명의 상태. 신청서 전·대기·승인 누구나 본다 (B3-03 5번). 관리자에게는 대기 신청 수도 (B3-12 7번).
 * - submitApplication: Apple·Google로 들어온 사람(신청서 전)이 신청서를 낸다. 이메일 신청은 가입 때 함께 낸다(data/auth.ts).
 *   신청서 전인 줄만 바꾼다(조건부 update 한 번). 이미 낸 사람은 already_applied이고 아무것도 바꾸지 않는다.
 */
import { and, eq } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { authAccounts, authUsers } from "../db/schema.ts";
import {
  type AccountStatus,
  checkApplication,
  type UserId,
} from "../domain/account.ts";
import type {
  LoginProvider,
  MeView,
  SubmitApplicationResult,
} from "../domain/api-responses.ts";
import { countPendingApplicants } from "./admin.ts";
import { getAiConsentView } from "./ai-consent.ts";
import { getAssistantLogConsentView } from "./assistant-log-consent.ts";
import { getBodyConsentView } from "./body-consent.ts";

/** 라이브러리의 로그인 수단 이름 → 앱에 보이는 이름. */
const PROVIDERS: Record<string, LoginProvider> = {
  credential: "email",
  apple: "apple",
  google: "google",
};

/** 사용자가 없으면(그 사이 지워짐) null. */
export async function getMe(
  userId: UserId,
  db: Database = getDb(),
): Promise<MeView | null> {
  const [user] = await db
    .select()
    .from(authUsers)
    .where(eq(authUsers.id, userId));
  if (user === undefined) return null;
  const accounts = await db
    .select({ providerId: authAccounts.providerId })
    .from(authAccounts)
    .where(eq(authAccounts.userId, userId));
  const providers = [
    ...new Set(
      accounts.flatMap(({ providerId }) => {
        const provider = PROVIDERS[providerId];
        return provider === undefined ? [] : [provider];
      }),
    ),
  ].sort();
  const isAdmin = user.role === "admin";
  return {
    name: user.name,
    email: user.email,
    providers,
    status: user.status as AccountStatus,
    role: isAdmin ? "admin" : "user",
    aiEnabled: user.aiEnabled,
    aiConsent: await getAiConsentView(userId, db),
    bodyConsent: await getBodyConsentView(userId, db),
    assistantLogConsent: await getAssistantLogConsentView(userId, db),
    autoCartEnabled: user.autoCartEnabled,
    mustChangePassword: user.mustChangePassword,
    // 대기 신청 수는 관리자에게만 (B3-12 7번)
    ...(isAdmin ? { pendingApplicants: await countPendingApplicants(db) } : {}),
  };
}

export async function submitApplication(
  userId: UserId,
  input: { name: unknown; age14: unknown; termsVersion: unknown },
  db: Database = getDb(),
): Promise<SubmitApplicationResult> {
  const application = checkApplication(input);
  if (!application.ok) {
    return {
      ok: false,
      reason: "application_invalid",
      errors: application.errors,
    };
  }
  const now = new Date();
  const updated = await db
    .update(authUsers)
    .set({
      name: application.name,
      status: "pending",
      appliedAt: now,
      age14ConfirmedAt: now,
      termsAgreedVersion: application.termsVersion,
      termsAgreedAt: now,
      updatedAt: now,
    })
    .where(and(eq(authUsers.id, userId), eq(authUsers.status, "incomplete")))
    .returning({ id: authUsers.id });
  if (updated.length === 0) return { ok: false, reason: "already_applied" };
  return { ok: true, status: "pending" };
}
