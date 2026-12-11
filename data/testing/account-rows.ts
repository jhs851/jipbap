/**
 * 승인 API 검사(app/api/admin/*.test.ts, B3-12)와 AI 동의 검사(B3-13)가 계정과 그 사람의 줄을 보거나 준비하려고 쓰는 함수.
 * app/ 아래 테스트는 린트 규칙상 db/를 import하지 못해 이 파일이 대신한다. 테스트 파일에서만 쓴다.
 */
import { and, asc, count, eq, sql } from "drizzle-orm";
import {
  aiUsage,
  authAccounts,
  authSessions,
  authUsers,
  consentRecords,
  ingredientCoupangProducts,
  ingredients,
  recipes,
  settings,
} from "../../db/schema.ts";
import type { TestDatabase } from "../../db/testing/test-database.ts";

type Db = TestDatabase["db"];

/** 그 계정을 관리자(심바 계정)로 둔다 (마이그레이션 B가 운영에서 하는 일). */
export async function makeAdmin(db: Db, userId: string): Promise<void> {
  await db
    .update(authUsers)
    .set({ role: "admin" })
    .where(eq(authUsers.id, userId));
}

/** 신청서 전(Apple·Google로 처음 들어와 신청서를 안 냄) 계정 한 줄을 넣는다. */
export async function insertIncompleteUser(
  db: Db,
  userId: string,
): Promise<void> {
  await db
    .insert(authUsers)
    .values({ id: userId, name: "", email: `${userId}@example.com` });
}

/** 계정 줄 (없으면 undefined). */
export async function readUserRow(db: Db, userId: string) {
  const [row] = await db
    .select()
    .from(authUsers)
    .where(eq(authUsers.id, userId));
  return row;
}

/** 그 사람의 줄 수: 레시피·재료·설정·세션·로그인 수단. */
export async function countUserRows(db: Db, userId: string) {
  const countOf = async (
    query: Promise<{ count: number }[]>,
  ): Promise<number> => (await query)[0]?.count ?? 0;
  return {
    recipes: await countOf(
      db
        .select({ count: count() })
        .from(recipes)
        .where(eq(recipes.userId, userId)),
    ),
    ingredients: await countOf(
      db
        .select({ count: count() })
        .from(ingredients)
        .where(eq(ingredients.userId, userId)),
    ),
    settings: await countOf(
      db
        .select({ count: count() })
        .from(settings)
        .where(eq(settings.userId, userId)),
    ),
    sessions: await countOf(
      db
        .select({ count: count() })
        .from(authSessions)
        .where(eq(authSessions.userId, userId)),
    ),
    accounts: await countOf(
      db
        .select({ count: count() })
        .from(authAccounts)
        .where(eq(authAccounts.userId, userId)),
    ),
  };
}

/** 그 사람의 AI 동의 기록, 넣은 순서. */
export function readConsentRows(db: Db, userId: string) {
  return db
    .select()
    .from(consentRecords)
    .where(eq(consentRecords.userId, userId))
    .orderBy(asc(consentRecords.id));
}

/** AI 동의 줄을 버전 그대로 넣는다 (받는 목록 밖의 옛 버전 동의를 흉내, B3-71 3단계 테스트). */
export async function insertAiConsentRow(
  db: Db,
  userId: string,
  version: string,
): Promise<void> {
  await db.insert(consentRecords).values({ userId, kind: "ai", version });
}

/** 그 사람의 AI 사용량 줄의 종류, 넣은 순서 (B3-70 6번). */
export async function readAiUsageKinds(
  db: Db,
  userId: string,
): Promise<string[]> {
  const rows = await db
    .select({ kind: aiUsage.kind })
    .from(aiUsage)
    .where(eq(aiUsage.userId, userId))
    .orderBy(asc(aiUsage.id));
  return rows.map((row) => row.kind);
}

/** public 스키마의 모든 표의 줄 수 (표 이름 → 수). "아무것도 저장하지 않는다" 확인용 (B3-70 1번). */
export async function countAllTableRows(
  db: Db,
): Promise<Record<string, number>> {
  const tables = await db.execute<{ table_name: string }>(
    sql`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`,
  );
  const counts: Record<string, number> = {};
  for (const { table_name } of tables.rows) {
    const result = await db.execute<{ n: number }>(
      sql`select count(*)::int as n from ${sql.identifier(table_name)}`,
    );
    counts[table_name] = result.rows[0]?.n ?? 0;
  }
  return counts;
}

/** 그 사람의 이메일+비밀번호 수단의 해시 (B3-19). 수단이 없거나 비밀번호가 비었으면 null. */
export async function readCredentialHash(
  db: Db,
  userId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ password: authAccounts.password })
    .from(authAccounts)
    .where(
      and(
        eq(authAccounts.userId, userId),
        eq(authAccounts.providerId, "credential"),
      ),
    );
  return row?.password ?? null;
}

/** 비밀번호를 비운다: 소셜 로그인이 이어지며 비밀번호가 무효화된 계정과 같은 모양 (설계 3장, B3-19 4번). */
export async function clearCredentialPassword(
  db: Db,
  userId: string,
): Promise<void> {
  await db
    .update(authAccounts)
    .set({ password: null })
    .where(eq(authAccounts.userId, userId));
}

/** 임시 비밀번호 칸을 직접 둔다 (만료·비밀번호 바꾸기 단계 검사, B3-19). */
export async function setTemporaryPasswordState(
  db: Db,
  userId: string,
  state: { mustChangePassword?: boolean; tempPasswordExpiresAt?: Date | null },
): Promise<void> {
  await db.update(authUsers).set(state).where(eq(authUsers.id, userId));
}

/** 자동 담기를 켜거나 끈다 (확장 연결 코드 검사, B3-18). */
export async function setAutoCart(
  db: Db,
  userId: string,
  enabled: boolean,
): Promise<void> {
  await db
    .update(authUsers)
    .set({ autoCartEnabled: enabled })
    .where(eq(authUsers.id, userId));
}

/** 그 재료의 저장한 쿠팡 상품 줄 (묶음 라 B3-55 테스트). 없으면 undefined. */
export async function readCoupangProductRow(db: Db, ingredientId: number) {
  const [row] = await db
    .select()
    .from(ingredientCoupangProducts)
    .where(eq(ingredientCoupangProducts.ingredientId, ingredientId));
  return row;
}
