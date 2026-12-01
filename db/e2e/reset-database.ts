/**
 * E2E 테스트용 DB를 시드 직후 상태로 되돌린다 (B-21 4번, v3 계정).
 * public의 모든 테이블을 비우고 번호(id)를 1부터 다시 시작하게 한 뒤:
 * 1. 서버 상태(app_state)를 전환 뒤 모드로 둔다 (마이그레이션 B 뒤 운영과 같다).
 * 2. 고정 계정(db/e2e/account.ts)을 로그인 라이브러리의 이메일 가입으로 만든다. 줄을 직접 넣지 않는다(비밀번호 해시).
 *    그 계정은 마이그레이션 B가 심바 계정에 하는 것처럼 승인됨·관리자·AI 켜짐·자동 담기 켜짐이다.
 * 3. 그 계정의 시드(재료 23개, 레시피 19개, 설정 기본값)를 넣는다. 레시피 id는 시드 순서대로 1~19다. 식단은 0개다.
 *    싫어하는 재료 문장은 심바 계정처럼 SPEC 3장의 문장이다. 이 계정이 승인하는 새 사용자는 빈 칸으로 시작한다(승인 때 복사, B3-12).
 *
 * E2E용 표시가 없는 DB에서는 아무것도 지우지 않고 오류를 던진다 (db/e2e/marker.ts).
 * 비우기·가입·시드는 트랜잭션 하나다. 중간에 실패하면 초기화 전 상태로 남는다.
 */
import { eq, getTableName, is, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { createAuth } from "../../data/auth-core.ts";
import { TERMS_VERSION, type UserId } from "../../domain/account.ts";
import { AI_CONSENT_VERSION } from "../../domain/ai-consent.ts";
import type { Database } from "../database.ts";
import * as schema from "../schema.ts";
import { type SeedResult, seedUserDefaults } from "../seed/seed-database.ts";
import { SEED_DISLIKED_INGREDIENTS } from "../seed/settings.ts";
import { E2E_ACCOUNT, E2E_AUTH_BASE_URL, E2E_AUTH_SECRET } from "./account.ts";
import { assertE2eMarker } from "./marker.ts";

/** db/schema.ts에 정의된 테이블 전부. 테이블이 늘어도 여기를 고칠 필요가 없다. */
export function listAppTableNames(): string[] {
  return Object.values(schema as Record<string, unknown>).flatMap((value) =>
    is(value, PgTable) ? [getTableName(value)] : [],
  );
}

export type E2eResetResult = SeedResult & { userId: UserId };

/** 고정 계정을 이메일 가입으로 만들고 승인한다. 그 계정의 id를 돌려준다. */
async function signUpE2eAccount(tx: Database): Promise<UserId> {
  const auth = createAuth({
    db: tx,
    secret: E2E_AUTH_SECRET,
    baseURL: E2E_AUTH_BASE_URL,
  });
  const response = await auth.handler(
    new Request(`${E2E_AUTH_BASE_URL}/api/auth/sign-up/email`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: E2E_AUTH_BASE_URL,
        "x-forwarded-for": "127.0.0.1",
      },
      body: JSON.stringify({
        email: E2E_ACCOUNT.email,
        password: E2E_ACCOUNT.password,
        name: E2E_ACCOUNT.name,
        age14: true,
        termsVersion: TERMS_VERSION,
      }),
    }),
  );
  if (response.status !== 200) {
    throw new Error(
      `E2E 계정을 만들지 못했습니다: ${response.status} ${await response.text()}`,
    );
  }
  const [user] = await tx
    .update(schema.authUsers)
    .set({
      status: "approved",
      approvedAt: new Date(),
      role: "admin",
      aiEnabled: true,
      autoCartEnabled: true,
    })
    .where(eq(schema.authUsers.email, E2E_ACCOUNT.email))
    .returning({ id: schema.authUsers.id });
  if (user === undefined) throw new Error("E2E 계정을 찾지 못했습니다");
  // AI 첫 사용 동의 (B3-13): 앱 E2E 흐름이 동의 화면 없이 AI 대화를 쓰도록 지금 문구 버전에 동의해 둔다
  await tx
    .insert(schema.consentRecords)
    .values({ userId: user.id, kind: "ai", version: AI_CONSENT_VERSION });
  // 가입 응답이 만든 세션은 쓰지 않는다. 앱은 로그인으로 새 세션을 받는다.
  await tx
    .delete(schema.authSessions)
    .where(eq(schema.authSessions.userId, user.id));
  return user.id as UserId;
}

export async function resetDatabase(db: Database): Promise<E2eResetResult> {
  await assertE2eMarker(db);
  const tables = sql.join(
    listAppTableNames().map((name) => sql`public.${sql.identifier(name)}`),
    sql`, `,
  );
  return db.transaction(async (tx) => {
    // 트랜잭션 안에서 한 번 더 본다. 표시를 확인한 뒤 비우기까지 사이에 다른 일이 끼어들 틈을 없앤다.
    await assertE2eMarker(tx);
    await tx.execute(sql`truncate table ${tables} restart identity cascade`);
    // 서버 상태 한 줄은 마이그레이션이 넣는 줄이라 시드에 없다. 마이그레이션 B 뒤처럼 "전환 뒤 모드"로 넣는다.
    await tx
      .insert(schema.appState)
      .values({ id: 1, multiUserSince: new Date() });
    const userId = await signUpE2eAccount(tx);
    const seeded = await seedUserDefaults(tx, userId, {
      dislikedIngredients: SEED_DISLIKED_INGREDIENTS,
    });
    return { ...seeded, userId };
  });
}

/** 고정 계정의 id. 초기화 전이면 던진다 (준비 함수가 그 사람의 설정·기억을 넣을 때 쓴다). */
export async function e2eAccountId(db: Database): Promise<UserId> {
  const [user] = await db
    .select({ id: schema.authUsers.id })
    .from(schema.authUsers)
    .where(eq(schema.authUsers.email, E2E_ACCOUNT.email));
  if (user === undefined) {
    throw new Error("E2E 계정이 없습니다. resetE2eDatabase()를 먼저 부릅니다");
  }
  return user.id as UserId;
}
