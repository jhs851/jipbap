import "server-only";

/**
 * v3 로그인 (B3-01, docs/v3-auth-design.md 1장). 로그인 라이브러리 Better Auth의 서버 설정 한 곳이다.
 *
 * - 사용자·세션·로그인 수단 표는 우리 Postgres(db/schema.ts의 authUsers 등)에 있다.
 * - 세션은 DB에 둔다. 승인·AI 끄기·임시 비밀번호가 다음 요청부터 바로 먹도록 쿠키 캐시를 끈다 (설계 1.2).
 * - 로그인 유지: 마지막으로 쓴 날에서 90일 (설계 1.5).
 * - 메일은 보내지 않는다 (264행). 메일 서비스 설정이 없어도 가입·로그인이 된다.
 * - 라이브러리의 사용 통계 전송은 끈다 (개인정보·외부 전송 없음).
 * - 테스트는 createAuth(메모리 DB)로 같은 설정의 인스턴스를 만든다.
 */
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import {
  authAccounts,
  authRateLimits,
  authSessions,
  authUsers,
  authVerifications,
} from "../db/schema.ts";
import { normalizeEmail } from "../domain/account.ts";

const DAY_SECONDS = 60 * 60 * 24;

/** 로그인 유지 기간 (팀 기본값 90일). 하루에 한 번 이상 쓰면 그때부터 다시 90일이다. */
export const SESSION_EXPIRES_IN_SECONDS = 90 * DAY_SECONDS;
export const SESSION_UPDATE_AGE_SECONDS = DAY_SECONDS;

export type AuthOptions = {
  db: Database;
  /** 세션 쿠키 서명 키. 운영은 환경 변수 BETTER_AUTH_SECRET. */
  secret: string;
  /** 서버 주소 (예: https://jipbap.vercel.app). */
  baseURL: string;
};

export function createAuth({ db, secret, baseURL }: AuthOptions) {
  return betterAuth({
    appName: "집밥 플래너",
    secret,
    baseURL,
    basePath: "/api/auth",
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: authUsers,
        session: authSessions,
        account: authAccounts,
        verification: authVerifications,
        rateLimit: authRateLimits,
      },
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
    },
    session: {
      expiresIn: SESSION_EXPIRES_IN_SECONDS,
      updateAge: SESSION_UPDATE_AGE_SECONDS,
      cookieCache: { enabled: false },
    },
    user: {
      // 앱 칸은 서버만 쓴다 (설계 1.2). 가입 요청 본문으로는 바꿀 수 없다.
      additionalFields: {
        status: { type: "string", input: false, defaultValue: "incomplete" },
        aiEnabled: { type: "boolean", input: false, defaultValue: false },
        autoCartEnabled: { type: "boolean", input: false, defaultValue: false },
        mustChangePassword: {
          type: "boolean",
          input: false,
          defaultValue: false,
        },
      },
    },
    telemetry: { enabled: false },
    hooks: {
      // 이메일은 앞뒤 공백을 떼고 소문자로 다룬다 (B3-01 3번, 설계 3장)
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-up/email" && ctx.path !== "/sign-in/email") {
          return;
        }
        const body = ctx.body as Record<string, unknown> | undefined;
        if (body === undefined || typeof body.email !== "string") return;
        const email = normalizeEmail(body.email);
        if (email === "") {
          throw new APIError("BAD_REQUEST", { message: "이메일이 비었습니다" });
        }
        return { context: { body: { ...body, email } } };
      }),
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

let cached: { auth: Auth; db: Database } | undefined;

/**
 * 운영·개발 서버의 인스턴스. 환경 변수가 없으면 시작하지 않는다 (키 없이 아무 세션이나 받는 일을 막는다).
 * 앱의 DB(getDb)가 바뀌면 새로 만든다. 운영에서는 getDb가 늘 같은 값이라 한 번만 만든다 (앱용 API 테스트는 DB를 바꿔 끼운다).
 */
export function getAuth(): Auth {
  const db = getDb();
  if (cached !== undefined && cached.db === db) return cached.auth;
  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL;
  if (secret === undefined || secret.length < 32) {
    throw new Error(
      "BETTER_AUTH_SECRET이 없거나 32자보다 짧습니다 (.env.example)",
    );
  }
  if (baseURL === undefined || baseURL === "") {
    throw new Error("BETTER_AUTH_URL이 없습니다 (.env.example)");
  }
  const auth = createAuth({ db, secret, baseURL });
  cached = { auth, db };
  return auth;
}
