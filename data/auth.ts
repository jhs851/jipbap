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
import {
  checkApplication,
  normalizeEmail,
  TERMS_VERSION,
} from "../domain/account.ts";

const DAY_SECONDS = 60 * 60 * 24;

/** 로그인 유지 기간 (팀 기본값 90일). 하루에 한 번 이상 쓰면 그때부터 다시 90일이다. */
export const SESSION_EXPIRES_IN_SECONDS = 90 * DAY_SECONDS;
export const SESSION_UPDATE_AGE_SECONDS = DAY_SECONDS;

/** 로그인 시도 한도: 같은 IP에서 10분에 10번 (v2 AI 잠금 풀기와 같은 크기). 11번째부터 남은 시간 동안 거절. */
export const SIGN_IN_LIMIT = { window: 10 * 60, max: 10 } as const;
/** 신청(이메일 가입) 한도: 같은 IP에서 1시간에 5번. 승인제라 남용은 신청 목록이 지저분해지는 정도다 (B3-16 설명). */
export const SIGN_UP_LIMIT = { window: 60 * 60, max: 5 } as const;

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
        // 신청서 (B3-03). 이메일 신청이면 가입 훅이, Apple·Google이면 POST /api/me/application이 채운다.
        appliedAt: { type: "date", input: false, required: false },
        age14ConfirmedAt: { type: "date", input: false, required: false },
        // 본문의 termsVersion(앱이 보낸 버전)과 이름이 겹치면 라이브러리가 "바꿀 수 없는 칸"으로 거절하므로 이름을 달리 둔다
        termsAgreedVersion: { type: "string", input: false, required: false },
        termsAgreedAt: { type: "date", input: false, required: false },
      },
    },
    databaseHooks: {
      user: {
        create: {
          // 이메일 신청은 신청서를 함께 낸 것이다 (before 훅이 이미 검사함). 바로 승인 대기다.
          // Apple·Google로 처음 들어온 계정은 기본값 그대로 신청서 전(incomplete)이다.
          before: async (user, ctx) => {
            if (ctx?.path !== "/sign-up/email") return;
            const now = new Date();
            return {
              data: {
                ...user,
                status: "pending",
                appliedAt: now,
                age14ConfirmedAt: now,
                termsAgreedVersion: TERMS_VERSION,
                termsAgreedAt: now,
              },
            };
          },
        },
      },
    },
    // 요청 한도 (B3-16, 설계 5장). 같은 IP·같은 주소의 요청 수를 DB(rate_limit 표)에서 센다.
    // Vercel 함수가 여러 대여도 같은 표를 보므로 함께 센다. 맞든 틀리든 모든 시도를 센다.
    // IP는 x-forwarded-for(라이브러리 기본)이고, Vercel은 이 머리글을 덮어써 클라이언트가 속일 수 없다 (Vercel 문서 Request headers).
    // 한도를 넘으면 라이브러리가 429와 X-Retry-After(초)를 돌려준다. 앱은 429를 too_many_attempts로 본다 (api-v3 2장).
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: {
        "/sign-in/email": SIGN_IN_LIMIT,
        "/sign-in/social": SIGN_IN_LIMIT,
        "/sign-up/email": SIGN_UP_LIMIT,
      },
    },
    telemetry: { enabled: false },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-up/email" && ctx.path !== "/sign-in/email") {
          return;
        }
        const body = ctx.body as Record<string, unknown> | undefined;
        if (body === undefined || typeof body.email !== "string") return;
        // 이메일은 앞뒤 공백을 떼고 소문자로 다룬다 (B3-01 3번, 설계 3장)
        const email = normalizeEmail(body.email);
        if (email === "") {
          throw new APIError("BAD_REQUEST", { message: "이메일이 비었습니다" });
        }
        if (ctx.path === "/sign-in/email") {
          return { context: { body: { ...body, email } } };
        }
        // 이메일 신청: 신청서(이름, 만 14세, 가입 동의)가 맞지 않으면 계정을 만들지 않는다 (B3-03 2번).
        // 신청서의 시각·버전은 위 databaseHooks가 서버 값으로 채운다. 본문의 age14·termsVersion은 라이브러리가 쓰지 않는다.
        const application = checkApplication({
          name: body.name,
          age14: body.age14,
          termsVersion: body.termsVersion,
        });
        if (!application.ok) {
          throw new APIError("BAD_REQUEST", {
            code: "APPLICATION_INVALID",
            message: "신청서 항목이 맞지 않습니다",
            errors: application.errors,
          });
        }
        return {
          context: { body: { ...body, email, name: application.name } },
        };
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
