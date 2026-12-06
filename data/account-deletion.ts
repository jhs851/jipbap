/**
 * 계정 지우기 한 곳 (v3 B3-15, docs/v3-auth-design.md 6장). 본인 삭제(`/api/auth/delete-user`의 훅), 신청 취소(같은 주소),
 * 심바의 거절(data/admin.ts), 신청서 전 계정 정리(data/account-housekeeping.ts)가 모두 이 함수를 부른다.
 *
 * 순서:
 * 1. 그 사람의 Apple·Google 토큰을 취소한다(data/social-token-revocation.ts). 실패해도 던지지 않고 기록만 남긴다.
 * 2. 한 트랜잭션에서 지운 계정 번호를 남기고(deleted_accounts, 이메일·이름 없음) 그 사람의 식단·레시피·user 줄을 지운다.
 *    나머지(세션·로그인 수단·동의 기록·AI 사용 기록·재료·쿠팡 상품·기억·설정·대화 기록, 식단·레시피·대화의 자식 표)는
 *    외래 키(on delete cascade)로 함께 지워진다. 사용자가 지운 일(personal_data_erasures, 외래 키 없음)은 직접 지운다.
 *    중간에 실패하면 아무것도 지워지지 않는다(B3-15 4번).
 *
 * 이 파일은 "server-only"를 import하지 않는다: data/auth-core.ts(E2E 초기화가 node로 부름)의 삭제 훅이 쓴다.
 */
import { eq, lt } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import {
  authAccounts,
  authUsers,
  deletedAccounts,
  personalDataErasures,
  recipes,
  weeklyPlans,
} from "../db/schema.ts";
import {
  defaultRevocationDeps,
  type RevocationDeps,
  revokeSocialAccounts,
} from "./social-token-revocation.ts";

/** 지운 계정 번호를 남겨 두는 기간: 암호화 백업 보관 기간(90일, 처리방침)과 같다. 그보다 오래된 백업은 없다. */
export const DELETED_ACCOUNT_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export type DeleteAccountOptions = {
  now?: Date;
  revocation?: RevocationDeps;
  /**
   * 지우기 직전, 트랜잭션 안에서 그 user 줄을 `for update`로 잡은 뒤 다시 보는 조건 (예: 거절은 아직 신청자인가).
   * false면 아무것도 지우지 않는다. 토큰 취소는 이미 했을 수 있다(그 사이 상태가 바뀐 드문 경우).
   */
  onlyIf?: (user: { status: string; createdAt: Date }) => boolean;
};

/** 계정 하나를 지운다. 지웠으면 true, 줄이 없거나 onlyIf가 false면 false. */
export async function deleteAccount(
  db: Database,
  userId: string,
  options: DeleteAccountOptions = {},
): Promise<boolean> {
  const now = options.now ?? new Date();
  const accounts = await db
    .select({
      providerId: authAccounts.providerId,
      accessToken: authAccounts.accessToken,
      refreshToken: authAccounts.refreshToken,
    })
    .from(authAccounts)
    .where(eq(authAccounts.userId, userId));
  await revokeSocialAccounts(
    accounts,
    options.revocation ?? defaultRevocationDeps(),
  );
  return db.transaction((tx) =>
    deleteAccountRows(tx, userId, now, options.onlyIf),
  );
}

async function deleteAccountRows(
  tx: Transaction,
  userId: string,
  now: Date,
  onlyIf: DeleteAccountOptions["onlyIf"],
): Promise<boolean> {
  const [user] = await tx
    .select({ status: authUsers.status, createdAt: authUsers.createdAt })
    .from(authUsers)
    .where(eq(authUsers.id, userId))
    .for("update");
  if (user === undefined) return false;
  if (onlyIf !== undefined && !onlyIf(user)) return false;
  await tx
    .insert(deletedAccounts)
    .values({ userId, deletedAt: now })
    .onConflictDoUpdate({
      target: deletedAccounts.userId,
      set: { deletedAt: now },
    });
  // 레시피·재료를 가리키는 칸 일부가 restrict다(식단 칸·평가 → 레시피, 레시피 재료 → 재료, "쓰인 것은 못 지움" 규칙).
  // user 한 줄만 지우면 cascade 순서에 따라 그 검사에 걸린다. 그래서 가리키는 쪽부터 지운다:
  // 식단(칸·장보기 체크·평가가 함께) → 레시피(레시피 재료·중복 방지 키가 함께) → user(재료·쿠팡 상품·설정·기억·세션·로그인 수단·동의·AI 기록이 함께).
  await tx.delete(weeklyPlans).where(eq(weeklyPlans.userId, userId));
  await tx.delete(recipes).where(eq(recipes.userId, userId));
  await tx.delete(authUsers).where(eq(authUsers.id, userId));
  // 사용자가 지운 일(personal_data_erasures)은 user를 가리키지 않아 함께 지워지지 않는다. 지운 계정은 위 번호로 복원 뒤 통째로 지우므로
  // 따로 남길 필요가 없다 (docs/api-v3.md 8.1)
  await tx
    .delete(personalDataErasures)
    .where(eq(personalDataErasures.userId, userId));
  return true;
}

/** 90일이 지난 지운 계정 번호를 지운다 (매일 예약 작업). 지운 개수만 돌려준다. */
export async function purgeExpiredDeletedAccountIds(
  db: Database,
  now: Date = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - DELETED_ACCOUNT_RETENTION_MS);
  const purged = await db
    .delete(deletedAccounts)
    .where(lt(deletedAccounts.deletedAt, cutoff))
    .returning({ userId: deletedAccounts.userId });
  return purged.length;
}
