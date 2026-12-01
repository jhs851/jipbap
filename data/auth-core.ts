/**
 * v3 로그인 (B3-01, docs/v3-auth-design.md 1장). 로그인 라이브러리 Better Auth의 서버 설정 한 곳이다.
 *
 * - 사용자·세션·로그인 수단 표는 우리 Postgres(db/schema.ts의 authUsers 등)에 있다.
 * - 세션은 DB에 둔다. 승인·AI 끄기·임시 비밀번호가 다음 요청부터 바로 먹도록 쿠키 캐시를 끈다 (설계 1.2).
 * - 로그인 유지: 마지막으로 쓴 날에서 90일 (설계 1.5).
 * - 메일은 보내지 않는다 (264행). 메일 서비스 설정이 없어도 가입·로그인이 된다.
 * - 라이브러리의 사용 통계 전송은 끈다 (개인정보·외부 전송 없음).
 * - 테스트는 createAuth(메모리 DB)로 같은 설정의 인스턴스를 만든다.
 * - 이 파일은 "server-only"를 import하지 않는다. node로 도는 E2E 초기화(db/e2e/reset-database.ts)가 같은 설정으로
 *   고정 계정을 가입시키기 때문이다 (v3 B3-11 무렵). 앱 서버는 data/auth.ts(getAuth)를 거친다.
 */
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";
import type { AppleProfile } from "better-auth/social-providers";
import { and, eq, isNotNull, ne } from "drizzle-orm";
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
  TERMS_VERSIONS,
} from "../domain/account.ts";
import { isTemporaryPasswordExpired } from "../domain/temporary-password.ts";
import { deleteAccount } from "./account-deletion.ts";
import { appOriginPlugin } from "./auth-app-origin.ts";
import {
  defaultRevocationDeps,
  type RevocationDeps,
} from "./social-token-revocation.ts";

const DAY_SECONDS = 60 * 60 * 24;

/** 로그인 유지 기간 (팀 기본값 90일). 하루에 한 번 이상 쓰면 그때부터 다시 90일이다. */
export const SESSION_EXPIRES_IN_SECONDS = 90 * DAY_SECONDS;
export const SESSION_UPDATE_AGE_SECONDS = DAY_SECONDS;
/** 계정 삭제의 "방금 로그인함": 세션을 만든 지 10분 안 (설계 6장). 라이브러리의 다른 민감한 동작에도 쓰이지만 우리는 삭제에만 쓴다. */
export const FRESH_SESSION_SECONDS = 10 * 60;

/** 로그인 시도 한도: 같은 IP에서 10분에 10번 (v2 AI 잠금 풀기와 같은 크기). 11번째부터 남은 시간 동안 거절. */
export const SIGN_IN_LIMIT = { window: 10 * 60, max: 10 } as const;
/** 신청(이메일 가입) 한도: 같은 IP에서 1시간에 5번. 승인제라 남용은 신청 목록이 지저분해지는 정도다 (B3-16 설명). */
export const SIGN_UP_LIMIT = { window: 60 * 60, max: 5 } as const;

/**
 * 아이폰 앱의 번들 ID (mobile/app.json의 ios.bundleIdentifier, 공개 값). 앱이 OS 로그인 창으로 받은
 * Apple ID 토큰의 받는 쪽(aud)이 이 값이다. 테스트가 app.json과 같은지 본다.
 */
export const IOS_BUNDLE_ID = "com.jhs851.jipbap";

/** 앱의 출처: mobile/app.json의 scheme("jipbap")으로 @better-auth/expo 클라이언트가 expo-origin 머리글에 싣는 값. */
export const APP_ORIGIN = "jipbap://";

/** Apple·Google 로그인 설정 (B3-04·05). 없는 수단은 꺼진다: 그 수단만 503 PROVIDER_UNAVAILABLE이다. */
export type SocialOptions = {
  /**
   * 운영은 APPLE_CLIENT_ID = 번들 ID. ID 토큰의 aud는 appBundleIdentifier(IOS_BUNDLE_ID)로 검사하므로 이 값은 켜고 끄는 데 쓰인다.
   * 비밀 값(APPLE_CLIENT_SECRET)은 ID 토큰 검사에 쓰지 않는다. 토큰 취소(B3-15)에서 다시 정한다 (docs/ops-setup-social-login.md 4장).
   */
  apple?: { clientId: string; clientSecret?: string };
  /** Google OAuth 클라이언트 ID들 (ID 토큰의 aud로 받을 값, iOS 클라이언트). 운영은 GOOGLE_CLIENT_ID(쉼표로 여럿). 비밀 값은 네이티브 로그인에 필요 없다. */
  google?: { clientIds: string[]; clientSecret?: string };
};

export type AuthOptions = {
  db: Database;
  /** 세션 쿠키 서명 키. 운영은 환경 변수 BETTER_AUTH_SECRET. */
  secret: string;
  /** 서버 주소 (예: https://jipbap.vercel.app). */
  baseURL: string;
  social?: SocialOptions;
  /** 지금 시각. 임시 비밀번호 만료 경계 테스트가 바꿔 끼운다 (B3-19 3번). 기본은 시계. */
  now?: () => Date;
  /** 계정 삭제 때 Apple·Google 토큰 취소에 쓰는 것 (B3-15 3번). 테스트는 가짜 fetch를 넘긴다. 기본은 환경 변수·실제 fetch. */
  revocation?: () => RevocationDeps;
};

const SOCIAL_PROVIDERS = ["apple", "google"] as const;

/** 서명 검사가 끝난 JWT의 본문을 읽는다 (라이브러리가 getUserInfo 전에 검사한다). */
function jwtPayload(token: string): Record<string, unknown> {
  const payload = token.split(".")[1] ?? "";
  return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
}

/**
 * Apple ID 토큰의 사용자 정보 (B3-04 4번). 라이브러리 기본과 같고 하나만 다르다:
 * 토큰에 이메일이 없으면 이미 이어진 Apple 계정(sub)의 사용자 이메일을 쓴다.
 * Apple은 이메일을 첫 로그인 때만 줄 수 있는데(R-5 1.2), 라이브러리는 이메일이 없으면 로그인을 거절하기 때문이다.
 * 처음 보는 sub인데 이메일도 없으면 그대로 거절된다 (라이브러리의 USER_EMAIL_NOT_FOUND).
 */
async function appleUserInfo(
  db: Database,
  token: {
    idToken?: string;
    user?: { name?: { firstName?: string; lastName?: string } };
  },
) {
  if (token.idToken === undefined) return null;
  const profile = jwtPayload(token.idToken);
  const sub = typeof profile.sub === "string" ? profile.sub : "";
  let email = typeof profile.email === "string" ? profile.email : undefined;
  if (email === undefined && sub !== "") {
    const [linked] = await db
      .select({ email: authUsers.email })
      .from(authAccounts)
      .innerJoin(authUsers, eq(authUsers.id, authAccounts.userId))
      .where(
        and(
          eq(authAccounts.providerId, "apple"),
          eq(authAccounts.accountId, sub),
        ),
      );
    email = linked?.email;
  }
  const name = token.user?.name
    ? `${token.user.name.firstName ?? ""} ${token.user.name.lastName ?? ""}`.trim()
    : typeof profile.name === "string"
      ? profile.name
      : "";
  const emailVerified =
    profile.email_verified === true || profile.email_verified === "true";
  return {
    user: { name, email, emailVerified },
    data: { ...profile, name } as AppleProfile,
  };
}

/**
 * 이메일 로그인 전: 그 이메일의 임시 비밀번호가 끝났으면 401 TEMPORARY_PASSWORD_EXPIRED (B3-19 3번, 설계 7장).
 * 비밀번호를 맞히기 전에 거절한다(맞는 임시 비밀번호여도 마찬가지). 앱은 "심바에게 다시 받으세요"를 보인다.
 */
async function rejectExpiredTemporaryPassword(
  db: Database,
  email: string,
  now: Date,
): Promise<void> {
  const [user] = await db
    .select({
      mustChangePassword: authUsers.mustChangePassword,
      tempPasswordExpiresAt: authUsers.tempPasswordExpiresAt,
    })
    .from(authUsers)
    .where(eq(authUsers.email, email));
  if (
    user?.mustChangePassword === true &&
    user.tempPasswordExpiresAt !== null &&
    isTemporaryPasswordExpired(user.tempPasswordExpiresAt, now)
  ) {
    throw new APIError("UNAUTHORIZED", {
      code: "TEMPORARY_PASSWORD_EXPIRED",
      message: "임시 비밀번호가 끝났습니다",
    });
  }
}

/**
 * 비밀번호를 바꾼 뒤: 임시 비밀번호 상태였으면 두 칸을 비우고, 지금 세션 말고는 모두 끊는다 (B3-19 2번, 설계 7장).
 * 앱은 revokeOtherSessions: true로 부르지만, 서버도 한 번 더 끊는다(임시 비밀번호로 다른 기기에서 들어온 세션이 남지 않게).
 */
async function finishTemporaryPassword(
  db: Database,
  userId: string,
  keepSessionId: string | undefined,
  now: Date,
): Promise<void> {
  await db.transaction(async (tx) => {
    const cleared = await tx
      .update(authUsers)
      .set({
        mustChangePassword: false,
        tempPasswordExpiresAt: null,
        updatedAt: now,
      })
      .where(
        and(eq(authUsers.id, userId), eq(authUsers.mustChangePassword, true)),
      )
      .returning({ id: authUsers.id });
    if (cleared.length === 0) return;
    await tx
      .delete(authSessions)
      .where(
        keepSessionId === undefined
          ? eq(authSessions.userId, userId)
          : and(
              eq(authSessions.userId, userId),
              ne(authSessions.id, keepSessionId),
            ),
      );
  });
}

/**
 * 계정 삭제 전 본인 확인 (B3-15 2번, 설계 6장). 라이브러리 검사보다 먼저, 수단에 맞는 확인을 요구한다.
 * - 비밀번호가 있는 계정(이메일+비밀번호): 본문에 비밀번호가 있어야 한다. 맞는지는 라이브러리가 본다(틀리면 400 INVALID_PASSWORD).
 * - 비밀번호가 없는 계정(Apple·Google로만): 세션을 만든 지 10분 안이어야 한다(다시 로그인).
 * 아니면 403 REAUTHENTICATION_REQUIRED이고 아무것도 지우지 않는다. 라이브러리 기본(400 SESSION_EXPIRED, 비밀번호 계정도 10분 안이면 통과)보다 좁다.
 */
async function requireReauthentication(
  db: Database,
  userId: string,
  sessionCreatedAt: Date,
  password: unknown,
  now: Date,
): Promise<void> {
  const [credential] = await db
    .select({ id: authAccounts.id })
    .from(authAccounts)
    .where(
      and(
        eq(authAccounts.userId, userId),
        eq(authAccounts.providerId, "credential"),
        isNotNull(authAccounts.password),
      ),
    );
  const confirmed =
    credential !== undefined
      ? typeof password === "string" && password !== ""
      : now.getTime() - sessionCreatedAt.getTime() <
        FRESH_SESSION_SECONDS * 1000;
  if (!confirmed) {
    throw new APIError("FORBIDDEN", {
      code: "REAUTHENTICATION_REQUIRED",
      message: "본인 확인이 필요합니다",
    });
  }
}

export function createAuth({
  db,
  secret,
  baseURL,
  social = {},
  now = () => new Date(),
  revocation = defaultRevocationDeps,
}: AuthOptions) {
  return betterAuth({
    appName: "집밥 플래너",
    secret,
    baseURL,
    basePath: "/api/auth",
    // 앱의 출처 (data/auth-app-origin.ts). 서버 자신의 주소(baseURL)는 라이브러리가 늘 믿는다.
    // 개발용 Metro 주소(exp://…)는 넣지 않는다: 앱은 Expo Go가 아니라 개발용 빌드라 개발 때도 jipbap://를 싣는다.
    trustedOrigins: [APP_ORIGIN],
    plugins: [appOriginPlugin()],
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
    socialProviders: {
      ...(social.apple === undefined
        ? {}
        : {
            apple: {
              clientId: social.apple.clientId,
              clientSecret: social.apple.clientSecret ?? "",
              appBundleIdentifier: IOS_BUNDLE_ID,
              getUserInfo: (token) => appleUserInfo(db, token),
            },
          }),
      ...(social.google === undefined
        ? {}
        : {
            google: {
              clientId: social.google.clientIds,
              clientSecret: social.google.clientSecret ?? "",
            },
          }),
    },
    account: {
      // 같은 이메일은 자동으로 잇는다 (설계 3장, 2026-12-01 컨펌). 우리 이메일 계정은 메일 확인을 하지 않으므로
      // 라이브러리 기본값(기존 계정의 이메일이 확인돼야 이음)을 끈다. 대신 이을 때 이메일 계정의 비밀번호를 무효화한다 (아래 account 훅).
      // 잇는 쪽(Apple·Google)이 이메일을 "확인됨"으로 줄 때만 잇는다 (라이브러리 기본).
      accountLinking: { enabled: true, requireLocalEmailVerified: false },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
    },
    session: {
      expiresIn: SESSION_EXPIRES_IN_SECONDS,
      updateAge: SESSION_UPDATE_AGE_SECONDS,
      freshAge: FRESH_SESSION_SECONDS,
      cookieCache: { enabled: false },
    },
    user: {
      // 계정 삭제 (B3-15, 설계 6장). 메일 확인은 없다. 본인 확인은 위 hooks.before의 /delete-user.
      // 지우는 일은 beforeDelete에서 우리 함수(data/account-deletion.ts)가 한 트랜잭션으로 끝낸다: 토큰 취소 → 지운 번호 기록 → user 줄 삭제(cascade).
      // 그 뒤 라이브러리의 삭제는 지울 줄이 없어 아무것도 하지 않고, 세션 쿠키만 지운다.
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => {
          await deleteAccount(db, user.id, {
            now: now(),
            revocation: revocation(),
          });
        },
      },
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
      account: {
        create: {
          // Apple·Google 로그인 수단이 붙으면, 같은 사람의 이메일+비밀번호 수단의 비밀번호를 지운다 (설계 3장 팀 기본값).
          // 남의 이메일로 먼저 신청해 둔 사람의 비밀번호가 진짜 주인 계정에 남지 않게 한다. 다시 쓰려면 임시 비밀번호(B3-19).
          after: async (account) => {
            if (
              account.providerId !== "apple" &&
              account.providerId !== "google"
            ) {
              return;
            }
            await db
              .update(authAccounts)
              .set({ password: null, updatedAt: new Date() })
              .where(
                and(
                  eq(authAccounts.userId, account.userId),
                  eq(authAccounts.providerId, "credential"),
                ),
              );
          },
        },
      },
      user: {
        create: {
          // 이메일 신청은 신청서를 함께 낸 것이다 (before 훅이 이미 검사함). 바로 승인 대기다.
          // Apple·Google로 처음 들어온 계정은 기본값 그대로 신청서 전(incomplete)이다.
          before: async (user, ctx) => {
            if (ctx?.path !== "/sign-up/email") return;
            // 앱이 보낸(보여 준) 가입 동의 버전을 그대로 저장한다 (설계 7.1). 위 hooks.before가 받는 버전인지 이미 검사했다
            const termsVersion = (ctx.body as { termsVersion?: unknown })
              .termsVersion;
            if (
              typeof termsVersion !== "string" ||
              !TERMS_VERSIONS.includes(termsVersion)
            ) {
              throw new APIError("BAD_REQUEST", {
                code: "APPLICATION_INVALID",
                message: "신청서 항목이 맞지 않습니다",
              });
            }
            const now = new Date();
            return {
              data: {
                ...user,
                status: "pending",
                appliedAt: now,
                age14ConfirmedAt: now,
                termsAgreedVersion: termsVersion,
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
    // 출처 검사를 늘 켠다. 라이브러리는 테스트 환경에서 기본으로 끄는데, 그러면 테스트가 운영과 다르게 통과한다.
    advanced: { disableOriginCheck: false },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/delete-user") {
          const session = await getSessionFromCtx(ctx);
          // 세션이 없으면 라이브러리가 401로 거절한다
          if (session === null) return;
          await requireReauthentication(
            db,
            session.user.id,
            new Date(session.session.createdAt),
            (ctx.body as { password?: unknown } | undefined)?.password,
            now(),
          );
          return;
        }
        if (ctx.path === "/sign-in/social") {
          // 서버에 키 설정이 없는 수단은 그 수단만 실패한다 (B3-04·05 6번)
          const provider = (ctx.body as { provider?: unknown } | undefined)
            ?.provider;
          const configured = SOCIAL_PROVIDERS.filter(
            (name) => social[name] !== undefined,
          ) as string[];
          if (typeof provider === "string" && !configured.includes(provider)) {
            throw new APIError("SERVICE_UNAVAILABLE", {
              code: "PROVIDER_UNAVAILABLE",
              message: "이 로그인 수단은 지금 쓸 수 없습니다",
            });
          }
          return;
        }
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
          await rejectExpiredTemporaryPassword(db, email, now());
          return { context: { body: { ...body, email } } };
        }
        // 이메일 신청: 신청서(이름, 만 14세, 가입 동의)가 맞지 않으면 계정을 만들지 않는다 (B3-03 2번).
        // 신청서의 시각은 위 databaseHooks가 서버 값으로, 버전은 본문의 termsVersion 그대로 채운다. 본문의 age14는 라이브러리가 쓰지 않는다.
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
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/change-password") return;
        // 실패(틀린 지금 비밀번호 등)면 returned가 오류다. 그때는 아무것도 바꾸지 않는다
        if (ctx.context.returned instanceof Error) return;
        const kept = ctx.context.newSession ?? ctx.context.session;
        if (kept === null || kept === undefined) return;
        await finishTemporaryPassword(db, kept.user.id, kept.session.id, now());
      }),
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
