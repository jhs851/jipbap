/**
 * 개발 DB의 개발용 관리자 계정 (B3-56, docs/api-v3.md 21장). 받은 DB에 대고만 돈다. 접속 대상 판단은 target.ts, 비밀번호 파일은 password-file.ts.
 *
 * - 계정은 로그인 라이브러리의 이메일 가입으로 만든다(줄을 직접 넣지 않음, 비밀번호 해시는 라이브러리 것). E2E 고정 계정(db/e2e/reset-database.ts)과 같은 방법이다.
 * - 만든 뒤: 승인됨(승인 API처럼 기본 재료·레시피·설정을 그 사람의 것으로 넣음), `role = 'admin'`, AI·자동 담기 꺼짐.
 *   AI를 켜지 않는 것은 이 계정으로 실제 AI가 불리지 않게 하려는 것이다(실제 AI 확인은 `~/jipbap-dev`의 시험 계정, 심바 2026-12-07).
 * - 비밀번호 원문은 돌려주거나 출력하지 않는다. 받은 값을 해시로만 넣는다.
 * - 로그인 확인(verifyDevAdmin)은 실제 이메일 로그인 주소를 불러 보고, 그때 생긴 세션 하나만 지운다(다른 기기의 세션은 그대로).
 */
import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { createAuth } from "../../data/auth-core.ts";
import type { Database } from "../../db/database.ts";
import { authAccounts, authSessions, authUsers } from "../../db/schema.ts";
import { seedUserDefaults } from "../../db/seed/seed-database.ts";
import { TERMS_VERSION, type UserId } from "../../domain/account.ts";

/** 계정 이메일과 이름. 이메일은 문서에 적어도 된다(B3-56 2번). 비밀번호는 저장소 밖 파일에만 있다. */
export const DEV_ADMIN = {
  email: "dev-admin@example.com",
  name: "개발관리자",
} as const;

/** 로그인 라이브러리를 부를 때의 주소. 요청을 우리 프로세스 안에서 처리하므로 실제로 접속하지 않는다. */
const AUTH_BASE_URL = "http://localhost:3000";
/** 이 명령이 만든 세션을 알아보는 표시. 확인 뒤 이 표시의 세션만 지운다. */
const CHECK_USER_AGENT = "jipbap-dev-admin-check";

/** 새 비밀번호: 무작위 18바이트 → base64url 24글자. */
export function generateDevAdminPassword(): string {
  return randomBytes(18).toString("base64url");
}

function authFor(db: Database) {
  // 세션 서명 키는 실행마다 새로 만든다. 비밀번호 해시(scrypt)는 이 값과 상관없어 앱 서버가 다른 키로 떠도 로그인된다.
  return createAuth({
    db,
    secret: randomBytes(32).toString("base64url"),
    baseURL: AUTH_BASE_URL,
  });
}

/** 로그인 라이브러리의 시도 한도(IP마다)를 셀 때 쓰는 주소. 명령은 이 맥 하나라 127.0.0.1, 테스트는 바꿔 끼운다. */
const DEFAULT_CLIENT_IP = "127.0.0.1";

function authRequest(path: string, body: unknown, clientIp: string): Request {
  return new Request(`${AUTH_BASE_URL}/api/auth/${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: AUTH_BASE_URL,
      "user-agent": CHECK_USER_AGENT,
      "x-forwarded-for": clientIp,
    },
    body: JSON.stringify(body),
  });
}

async function findDevAdmin(db: Database) {
  const [user] = await db
    .select({
      id: authUsers.id,
      status: authUsers.status,
      role: authUsers.role,
    })
    .from(authUsers)
    .where(eq(authUsers.email, DEV_ADMIN.email));
  return user ?? null;
}

/** 개발용 관리자 계정이 이 DB에 있나. */
export async function devAdminExists(db: Database): Promise<boolean> {
  return (await findDevAdmin(db)) !== null;
}

export type EnsureDevAdminResult = {
  userId: UserId;
  /** 이번에 새로 만들었나 */
  created: boolean;
  /** 이번에 비밀번호를 바꿨나 (resetPassword) */
  passwordChanged: boolean;
};

export class DevAdminPasswordUnknownError extends Error {
  override name = "DevAdminPasswordUnknownError";
}

/**
 * 계정이 없으면 만들고, 있으면 승인됨·관리자로 맞춘다. 비밀번호는 만들 때와 resetPassword일 때만 넣는다.
 * 있는 계정에 resetPassword가 아니면 비밀번호는 그대로다.
 */
export async function ensureDevAdmin(
  db: Database,
  options: {
    password: string;
    resetPassword: boolean;
    now?: Date;
    clientIp?: string;
  },
): Promise<EnsureDevAdminResult> {
  const now = options.now ?? new Date();
  return db.transaction(async (tx) => {
    let user = await findDevAdmin(tx);
    let created = false;
    if (user === null) {
      const response = await authFor(tx).handler(
        authRequest(
          "sign-up/email",
          {
            email: DEV_ADMIN.email,
            password: options.password,
            name: DEV_ADMIN.name,
            age14: true,
            termsVersion: TERMS_VERSION,
          },
          options.clientIp ?? DEFAULT_CLIENT_IP,
        ),
      );
      if (response.status !== 200) {
        throw new Error(
          `계정을 만들지 못했습니다: ${response.status} ${(await response.text()).slice(0, 200)}`,
        );
      }
      user = await findDevAdmin(tx);
      if (user === null) throw new Error("만든 계정을 찾지 못했습니다");
      // 가입이 만든 세션은 쓰지 않는다. 앱은 로그인으로 새 세션을 받는다.
      await tx.delete(authSessions).where(eq(authSessions.userId, user.id));
      created = true;
    }
    const userId = user.id as UserId;
    if (user.status !== "approved") {
      // 승인 API(data/admin.ts approveApplicant)와 같이 기본값을 그 사람의 것으로 넣고, AI·자동 담기는 꺼 둔다
      await seedUserDefaults(tx, userId);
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
    }
    if (user.role !== "admin") {
      await tx
        .update(authUsers)
        .set({ role: "admin", updatedAt: now })
        .where(eq(authUsers.id, userId));
    }
    let passwordChanged = false;
    if (!created && options.resetPassword) {
      const hashed = await (await authFor(tx).$context).password.hash(
        options.password,
      );
      const updated = await tx
        .update(authAccounts)
        .set({ password: hashed, updatedAt: now })
        .where(
          and(
            eq(authAccounts.userId, userId),
            eq(authAccounts.providerId, "credential"),
          ),
        )
        .returning({ id: authAccounts.id });
      if (updated.length === 0) {
        throw new DevAdminPasswordUnknownError(
          "이메일 로그인 수단이 없는 계정입니다",
        );
      }
      // 임시 비밀번호 상태였다면 풀고, 옛 비밀번호로 연 세션은 모두 끊는다
      await tx
        .update(authUsers)
        .set({
          mustChangePassword: false,
          tempPasswordExpiresAt: null,
          updatedAt: now,
        })
        .where(eq(authUsers.id, userId));
      await tx.delete(authSessions).where(eq(authSessions.userId, userId));
      passwordChanged = true;
    }
    return { userId, created, passwordChanged };
  });
}

export type DevAdminCheck = {
  /** 계정이 있나 */
  exists: boolean;
  /** 승인됨인가 (앱이 식단 화면으로 들어간다) */
  approved: boolean;
  /** 관리자인가 (앱 설정에 승인 화면이 보인다, `GET /api/me`의 role) */
  admin: boolean;
  /** 받은 비밀번호로 실제 이메일 로그인 주소가 200인가 */
  signIn: boolean;
};

/** 계정 상태와, 그 비밀번호로 로그인되는지 본다. 로그인으로 생긴 세션 하나는 바로 지운다. */
export async function verifyDevAdmin(
  db: Database,
  password: string,
  clientIp: string = DEFAULT_CLIENT_IP,
): Promise<DevAdminCheck> {
  const user = await findDevAdmin(db);
  if (user === null) {
    return { exists: false, approved: false, admin: false, signIn: false };
  }
  const response = await authFor(db).handler(
    authRequest(
      "sign-in/email",
      { email: DEV_ADMIN.email, password },
      clientIp,
    ),
  );
  await db
    .delete(authSessions)
    .where(
      and(
        eq(authSessions.userId, user.id),
        eq(authSessions.userAgent, CHECK_USER_AGENT),
      ),
    );
  return {
    exists: true,
    approved: user.status === "approved",
    admin: user.role === "admin",
    signIn: response.status === 200,
  };
}
