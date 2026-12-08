import "server-only";

/**
 * 승인 화면의 data 함수 (v3 B3-12, docs/api-v3.md 3.2, docs/v3-auth-design.md 1.2·1.3·6장).
 *
 * 부르는 쪽(app/api/admin/*)은 입구에서 관리자인지 이미 확인했다(data/access.ts의 resolveAdminAccess).
 * 여기서 받는 userId는 관리자가 고른 **대상** 사용자의 id(주소 값)라 UserId 브랜드가 아니다. 없는 id면 not_found다.
 *
 * - 승인을 거두거나 승인된 사람을 지우는 함수는 없다 (Q-T3-2 C, B3-12 8번). 승인된 사람에게 할 수 있는 것은 기능 켜고 끄기뿐이다.
 * - 거절은 신청자(pending)만 받는다. user 줄 하나를 지우면 세션·로그인 수단이 외래 키(on delete cascade)로 함께 지워진다.
 *   신청자는 식단·레시피 줄이 없다(기본값은 승인 때 복사).
 */
import { randomInt } from "node:crypto";
import { and, asc, count, eq, inArray, isNotNull } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import {
  authAccounts,
  authSessions,
  authUsers,
  extensionTokens,
} from "../db/schema.ts";
import { seedUserDefaults } from "../db/seed/seed-database.ts";
import type { UserId } from "../domain/account.ts";
import type {
  AdminNotFound,
  Applicant,
  ApprovedUser,
  DecideApplicantResult,
  IssueTemporaryPasswordResult,
  LoginProvider,
  SetUserFeaturesInput,
  SetUserFeaturesResult,
} from "../domain/api-responses.ts";
import {
  generateTemporaryPassword,
  temporaryPasswordExpiresAt,
} from "../domain/temporary-password.ts";
import {
  type DeleteAccountOptions,
  deleteAccount,
} from "./account-deletion.ts";
import { getMonthlyAiUsageByUser } from "./ai-usage.ts";
import { getAuth } from "./auth.ts";

const NOT_FOUND: AdminNotFound = { ok: false, reason: "not_found" };

/** 라이브러리의 로그인 수단 이름 → 앱에 보이는 이름 (data/me.ts와 같은 대응). */
const PROVIDERS: Record<string, LoginProvider> = {
  credential: "email",
  apple: "apple",
  google: "google",
};

/** 승인 대기 신청 수 (`GET /api/me`의 pendingApplicants, B3-12 7번). */
export async function countPendingApplicants(
  db: Database = getDb(),
): Promise<number> {
  const [row] = await db
    .select({ count: count() })
    .from(authUsers)
    .where(eq(authUsers.status, "pending"));
  return row?.count ?? 0;
}

/** 승인 대기 신청자, 신청 시각 순 (같은 시각이면 id 순). 로그인 수단은 처음 붙은 것. */
export async function listApplicants(
  db: Database = getDb(),
): Promise<Applicant[]> {
  const users = await db
    .select({
      id: authUsers.id,
      name: authUsers.name,
      email: authUsers.email,
      appliedAt: authUsers.appliedAt,
    })
    .from(authUsers)
    .where(eq(authUsers.status, "pending"))
    .orderBy(asc(authUsers.appliedAt), asc(authUsers.id));
  if (users.length === 0) return [];
  const accounts = await db
    .select({
      userId: authAccounts.userId,
      providerId: authAccounts.providerId,
    })
    .from(authAccounts)
    .where(
      inArray(
        authAccounts.userId,
        users.map((user) => user.id),
      ),
    )
    .orderBy(asc(authAccounts.createdAt), asc(authAccounts.id));
  const providerOf = new Map<string, LoginProvider>();
  for (const account of accounts) {
    const provider = PROVIDERS[account.providerId];
    if (provider !== undefined && !providerOf.has(account.userId)) {
      providerOf.set(account.userId, provider);
    }
  }
  return users.map((user) => ({
    userId: user.id,
    name: user.name,
    email: user.email,
    provider: providerOf.get(user.id) ?? "email",
    // 대기인 줄은 신청 시각이 반드시 있다 (DB 제약 user_application_check)
    appliedAt: (user.appliedAt ?? new Date(0)).toISOString(),
  }));
}

/**
 * 신청자 승인 (B3-12 3·4·5번). 한 트랜잭션에서:
 * 1. 그 사용자 줄을 `for update`로 잡는다. 두 번 눌러 동시에 와도 뒤 요청은 앞 요청이 끝난 뒤의 상태를 본다.
 * 2. 기본 재료 23·레시피 19·설정 한 줄을 그 사람의 것으로 넣는다(seedUserDefaults, 코드 안의 기본값이라 심바가 고친 레시피·설정은 오지 않는다).
 *    싫어하는 재료 문장은 빈 칸이다(심바의 문장 SEED_DISLIKED_INGREDIENTS를 넘기지 않는다).
 * 3. 승인됨·AI 꺼짐·자동 담기 꺼짐으로 둔다.
 * 복사가 중간에 실패하면 전부 되돌아가 신청자 그대로다. 이미 승인됐으면 아무것도 하지 않고 ok다.
 * 신청서 전(incomplete)은 신청자가 아니므로 not_found다(신청 시각 등이 없어 승인할 수 없다).
 */
export async function approveApplicant(
  userId: string,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<DecideApplicantResult> {
  return db.transaction(async (tx) => {
    const [user] = await tx
      .select({ status: authUsers.status })
      .from(authUsers)
      .where(eq(authUsers.id, userId))
      .for("update");
    if (user === undefined || user.status === "incomplete") return NOT_FOUND;
    if (user.status === "approved") return { ok: true };
    await seedUserDefaults(tx, userId as UserId);
    await tx
      .update(authUsers)
      .set({
        status: "approved",
        approvedAt: now,
        aiEnabled: false,
        autoCartEnabled: false,
        updatedAt: now,
      })
      .where(eq(authUsers.id, userId));
    return { ok: true };
  });
}

/**
 * 신청자 거절 (B3-12 6번). 신청자(pending)만 받고, 그 계정을 바로 지운다.
 * 이름·이메일·가입 동의(user 칸)·세션·로그인 수단(account)이 함께 지워져 같은 이메일·같은 Apple·Google 계정으로 다시 신청할 수 있다.
 * 계정 삭제(B3-15)와 같은 함수다: Apple·Google 토큰을 취소하고(실패해도 계속), 지운 번호를 남긴다.
 * 승인된 사람·신청서 전·없는 id는 not_found다(승인된 사람을 지우는 길은 없다, B3-12 8번).
 */
export async function rejectApplicant(
  userId: string,
  db: Database = getDb(),
  options: Omit<DeleteAccountOptions, "onlyIf"> = {},
): Promise<DecideApplicantResult> {
  const [user] = await db
    .select({ status: authUsers.status })
    .from(authUsers)
    .where(eq(authUsers.id, userId));
  if (user === undefined || user.status !== "pending") return NOT_FOUND;
  // 토큰 취소 뒤 지우기 직전에 다시 본다(그 사이 승인됐으면 지우지 않는다)
  const deleted = await deleteAccount(db, userId, {
    ...options,
    onlyIf: (current) => current.status === "pending",
  });
  return deleted ? { ok: true } : NOT_FOUND;
}

/**
 * 승인된 사용자, 승인 시각 순 (B3-12 1번, 승인 화면). 이번 달 AI 사용량을 함께 (B3-14 5번).
 * viewerId(부르는 관리자)의 줄은 isSelf: true다. 앱이 자기 줄(AI 끄기 없음 등)을 이름 대신 이것으로 가른다.
 */
export async function listApprovedUsers(
  db: Database = getDb(),
  now: Date = new Date(),
  viewerId?: UserId,
): Promise<ApprovedUser[]> {
  const users = await db
    .select({
      id: authUsers.id,
      name: authUsers.name,
      approvedAt: authUsers.approvedAt,
      aiEnabled: authUsers.aiEnabled,
      autoCartEnabled: authUsers.autoCartEnabled,
    })
    .from(authUsers)
    .where(eq(authUsers.status, "approved"))
    .orderBy(asc(authUsers.approvedAt), asc(authUsers.createdAt));
  if (users.length === 0) return [];
  const withPassword = new Set(
    (
      await db
        .select({ userId: authAccounts.userId })
        .from(authAccounts)
        .where(
          and(
            inArray(
              authAccounts.userId,
              users.map((user) => user.id),
            ),
            eq(authAccounts.providerId, "credential"),
            isNotNull(authAccounts.password),
          ),
        )
    ).map((row) => row.userId),
  );
  const usage = await getMonthlyAiUsageByUser(db, now);
  return users.map((user) => ({
    userId: user.id,
    name: user.name,
    approvedAt: user.approvedAt?.toISOString() ?? null,
    aiEnabled: user.aiEnabled,
    autoCartEnabled: user.autoCartEnabled,
    hasPassword: withPassword.has(user.id),
    isSelf: user.id === viewerId,
    aiThisMonth: usage.get(user.id) ?? { calls: 0, approxUsd: 0 },
  }));
}

/**
 * 승인된 사용자의 AI·자동 담기 켜고 끄기 (B3-12, B3-13 1번). 보낸 칸만 바꾼다.
 * 세션 쿠키 캐시를 끄고 있어(설계 1.2) 그 사람의 다음 요청부터 바로 적용된다. 승인된 사용자가 아니면 not_found.
 * 자동 담기를 끄면 그 사람의 PC 확장 연결 코드·토큰을 같은 트랜잭션에서 지운다(확장 로그아웃, B3-18).
 * Safari 확장 줄은 남는다: Safari는 꺼진 사람도 목록 보기·상품 저장·상품 열기를 쓴다(묶음 라 B3-49 3번, docs/api-v3.md 10.2).
 */
export async function setUserFeatures(
  userId: string,
  input: SetUserFeaturesInput,
  db: Database = getDb(),
): Promise<SetUserFeaturesResult> {
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(authUsers)
      .set({
        ...(input.aiEnabled === undefined
          ? {}
          : { aiEnabled: input.aiEnabled }),
        ...(input.autoCartEnabled === undefined
          ? {}
          : { autoCartEnabled: input.autoCartEnabled }),
        updatedAt: new Date(),
      })
      .where(and(eq(authUsers.id, userId), eq(authUsers.status, "approved")))
      .returning({ id: authUsers.id });
    if (updated.length === 0) return NOT_FOUND;
    // 자동 담기를 끄면 PC 확장 연결 코드·토큰도 끝낸다 (B3-18, 281행: PC 확장은 자동 담기가 켜진 사람만).
    // 끌 때 PC 토큰을 어떻게 할지(api-v3 10.2 (가)/(나))는 보류(decisions 379행)라 지금 동작 그대로 둔다. Safari 줄은 남는다(B3-49 3번)
    if (input.autoCartEnabled === false) {
      await tx
        .delete(extensionTokens)
        .where(
          and(
            eq(extensionTokens.userId, userId),
            eq(extensionTokens.client, "pc"),
          ),
        );
    }
    return { ok: true } as const;
  });
}

/** 임시 비밀번호를 만들 때 쓰는 것: 무작위 수와 로그인 라이브러리의 비밀번호 해시 (테스트가 바꿔 끼울 수 있다). */
export type TemporaryPasswordDeps = {
  randomInt: (max: number) => number;
  hash: (password: string) => Promise<string>;
};

const defaultTemporaryPasswordDeps: TemporaryPasswordDeps = {
  randomInt: (max) => randomInt(max),
  // 라이브러리가 로그인 때 쓰는 것과 같은 해시 함수 (기본 scrypt, 설정을 바꾸면 따라간다)
  hash: async (password) => (await getAuth().$context).password.hash(password),
};

/**
 * 임시 비밀번호 발급 (B3-19, 설계 7장). 승인된 사용자만 받는다(없음·신청자·신청서 전은 not_found).
 * 한 트랜잭션에서:
 * 1. 그 사용자 줄을 `for update`로 잡는다.
 * 2. 이메일+비밀번호 수단(credential, 비밀번호 있음)이 없으면 no_password_login이고 아무것도 바꾸지 않는다.
 *    Apple·Google로만 들어왔거나, 소셜 로그인이 이어지며 비밀번호가 무효화된 계정이다(설계 3장).
 * 3. 그 수단의 비밀번호를 새 해시로 바꾼다. 원문은 DB·서버 기록 어디에도 남기지 않고 돌려주기만 한다.
 * 4. mustChangePassword = true, tempPasswordExpiresAt = 지금 + 24시간.
 * 5. 그 사람의 세션과 확장 연결 코드·토큰을 모두 지운다(모든 기기·확장 로그아웃, 설계 1.6). PC·Safari 모두(B3-49 5번).
 *
 * admin 플러그인의 setUserPassword를 쓰지 않는 이유: 플러그인을 켜지 않았고(data/access.ts), 그 함수는 비밀번호 수단이 없는
 * 계정에 새로 만들어 버리며 우리 트랜잭션 밖에서 돈다(1.7.29 소스 plugins/admin/routes.mjs). 해시는 라이브러리 것을 그대로 쓴다.
 */
export async function issueTemporaryPassword(
  userId: string,
  db: Database = getDb(),
  now: Date = new Date(),
  deps: TemporaryPasswordDeps = defaultTemporaryPasswordDeps,
): Promise<IssueTemporaryPasswordResult> {
  const temporaryPassword = generateTemporaryPassword(deps.randomInt);
  const hashed = await deps.hash(temporaryPassword);
  return db.transaction(async (tx) => {
    const [user] = await tx
      .select({ status: authUsers.status })
      .from(authUsers)
      .where(eq(authUsers.id, userId))
      .for("update");
    if (user === undefined || user.status !== "approved") return NOT_FOUND;
    const updated = await tx
      .update(authAccounts)
      .set({ password: hashed, updatedAt: now })
      .where(
        and(
          eq(authAccounts.userId, userId),
          eq(authAccounts.providerId, "credential"),
          isNotNull(authAccounts.password),
        ),
      )
      .returning({ id: authAccounts.id });
    if (updated.length === 0) {
      return { ok: false, reason: "no_password_login" } as const;
    }
    await tx
      .update(authUsers)
      .set({
        mustChangePassword: true,
        tempPasswordExpiresAt: temporaryPasswordExpiresAt(now),
        updatedAt: now,
      })
      .where(eq(authUsers.id, userId));
    await tx.delete(authSessions).where(eq(authSessions.userId, userId));
    await tx.delete(extensionTokens).where(eq(extensionTokens.userId, userId));
    return { ok: true, temporaryPassword } as const;
  });
}
