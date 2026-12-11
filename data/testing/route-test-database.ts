/**
 * 앱용 API(app/api/**\/route.ts) 테스트의 DB 준비물 (docs/api-v2.md 7.1).
 *
 * 테스트는 실제 route.ts를 부르고, 앱의 DB(db/client.ts의 getDb)만 메모리 DB(PGlite, 마이그레이션 + 시드)로 바꿔 끼운다.
 * app/ 아래의 테스트는 린트 규칙상 db/를 import하지 못한다(화면 코드 규칙). 그래서 db/testing의 준비물을 이 파일이 대신 부른다.
 *
 * 쓰는 법 (테스트 파일마다. vi.mock은 그 파일 맨 위로 끌어올려지므로 이 파일 안에서 대신 부를 수 없다):
 *
 *   vi.mock("<상대 경로>/db/client.ts", async () =>
 *     (await import("<상대 경로>/data/testing/app-db-mock.ts")).appDbMock);
 *   const { GET } = await import("./route.ts");
 *   const test = setUpRouteTestDatabase({ today: "2026-12-02" });
 *
 * v3 B3-09 (마이그레이션 B 뒤): 파일마다 로그인 라이브러리로 승인된 계정 하나를 만들고(test.userId), 시드를 그 계정의 것으로 채운다.
 * 테스트마다 그 계정의 세션 쿠키를 route-request.ts의 apiRequest·jsonRequest가 저절로 싣는다. 그래서 v2 테스트는 호출을 고치지 않는다.
 * 두 사용자 섞임 검사는 signUpApprovedUser로 둘째 계정을 만든다.
 */
import { eq, ne } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, vi } from "vitest";
import {
  appState,
  assistantLogs,
  authUsers,
  bodyProfiles,
  consentRecords,
  conversations,
  deletedWeightDates,
  ingredients,
  personalDataErasures,
  recipes,
  rememberedMeals,
  settings,
  weeklyPlans,
  weightRecords,
} from "../../db/schema.ts";
import { seedUserDefaults } from "../../db/seed/seed-database.ts";
import { SEED_DISLIKED_INGREDIENTS } from "../../db/seed/settings.ts";
import {
  type DaySpec,
  insertWeekPlan,
  type WeekPlanSpec,
} from "../../db/testing/insert-week-plan.ts";
import {
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../../db/testing/test-database.ts";
import { copyRecipesToUser } from "../../db/testing/test-owner.ts";
import { TERMS_VERSION, type UserId } from "../../domain/account.ts";
import { AI_CONSENT_VERSION } from "../../domain/ai-consent.ts";
import { RATING_REMINDER_DEFAULTS } from "../../domain/rating-reminder.ts";
import type { Slot } from "../../domain/recipe.ts";
import type { Weekday } from "../../domain/settings.ts";
import { getAuth } from "../auth.ts";
import { getRecipeListView } from "../recipes.ts";
import { connectAppDb } from "./app-db-mock.ts";
import { nextClientIp } from "./client-ip.ts";
import { setRouteTestSessionCookie } from "./route-session.ts";
import { createSeededDatabase } from "./seeded-database.ts";

/** 로그인 라이브러리의 환경 변수 (테스트 전용 값). */
const AUTH_SECRET = "route-test-secret-0123456789abcdefghij";
const AUTH_BASE_URL = "http://localhost:3000";

function stubAuthEnv(): void {
  vi.stubEnv("BETTER_AUTH_SECRET", AUTH_SECRET);
  vi.stubEnv("BETTER_AUTH_URL", AUTH_BASE_URL);
}

/** 로그인한 계정 하나: 그 사람의 id와, 요청에 실을 세션 쿠키 ("이름=값"). */
export type RouteTestUser = { userId: UserId; cookie: string };

/**
 * 이메일 신청으로 계정을 만든다 (B3-01·B3-03). 앱의 DB가 붙어 있고 로그인 환경 변수가 있어야 한다.
 * 신청은 승인 대기로 시작한다(신청서 칸은 훅이 채운다).
 */
async function signUpByEmail(
  db: TestDatabase["db"],
  email: string,
): Promise<RouteTestUser> {
  const response = await getAuth().handler(
    new Request(`${AUTH_BASE_URL}/api/auth/sign-up/email`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: AUTH_BASE_URL,
        "x-forwarded-for": nextClientIp(),
      },
      body: JSON.stringify({
        email,
        password: "password-123",
        name: "테스트",
        age14: true,
        termsVersion: TERMS_VERSION,
      }),
    }),
  );
  if (response.status !== 200) {
    throw new Error(`테스트 계정을 만들지 못했다: ${response.status}`);
  }
  const cookie = response.headers
    .getSetCookie()
    .find((each) => each.includes("session_token"))
    ?.split(";")[0];
  if (cookie === undefined) throw new Error("세션 쿠키가 없다");
  const [user] = await db
    .select({ id: authUsers.id })
    .from(authUsers)
    .where(eq(authUsers.email, email));
  if (user === undefined) throw new Error("테스트 계정을 찾지 못했다");
  return { userId: user.id as UserId, cookie };
}

/** 신청한 계정을 바로 승인됨으로 바꾼다 (승인 API를 거치지 않는 테스트 준비, 데이터 복사 없음). */
async function signUpApproved(
  db: TestDatabase["db"],
  email: string,
): Promise<RouteTestUser> {
  const user = await signUpByEmail(db, email);
  await db
    .update(authUsers)
    .set({ status: "approved", approvedAt: new Date() })
    .where(eq(authUsers.id, user.userId));
  return user;
}

/** 평가 요청 알림 칸의 처음 값 (B2-35). DB 칸의 기본값과 같다. */
const _RATING_REMINDER_COLUMNS_DEFAULT = {
  lunchRatingReminderEnabled: RATING_REMINDER_DEFAULTS.lunch.enabled,
  lunchRatingReminderTime: RATING_REMINDER_DEFAULTS.lunch.time,
  dinnerRatingReminderEnabled: RATING_REMINDER_DEFAULTS.dinner.enabled,
  dinnerRatingReminderTime: RATING_REMINDER_DEFAULTS.dinner.time,
};

/** 메뉴 이름으로 적은 한 주 (월~일, 하루는 [점심, 간식, 저녁]). 칸에는 메뉴 이름이나 "cheat" / "eat_out" / "skip"을 적는다. */
export type WeekDays = Record<Weekday, DaySpec>;

/**
 * 시드 직후 상태로 되돌린다. 앱용 API 테스트는 레시피·재료를 더하고 고치므로(B2-07) 식단·레시피·재료를 지우고
 * 시드를 다시 넣는다 (data/recipes.b18.test.ts와 같은 방법). 그래서 id는 테스트마다 바뀐다. id는 목록에서 찾아 쓴다.
 * 레시피 삭제는 앱의 기능이 아니다. 테스트 준비에서만 지운다.
 */
async function resetToSeed(
  db: TestDatabase["db"],
  owner: UserId,
): Promise<void> {
  await db.delete(rememberedMeals);
  await db.delete(weeklyPlans);
  await db.delete(recipes);
  await db.delete(ingredients);
  await db.delete(settings);
  // AI는 꺼짐·동의 없음에서 시작한다 (새로 승인된 사용자와 같다, B3-13). AI 주소 테스트는 enableAi로 켠다
  await db.delete(consentRecords);
  // 확장 연결 코드·토큰도 없는 상태에서 시작한다 (B3-18)
  // 대화 기록과 지운 일도 없는 상태에서 시작한다 (B3-37)
  await db.delete(conversations);
  await db.delete(personalDataErasures);
  // 말로 시키기 기록도 없는 상태에서 시작한다 (묶음 바 B3-75). 기록 동의는 위 consentRecords에서 함께 지워졌다
  await db.delete(assistantLogs);
  // 몸 정보와 몸무게 기록도 없는 상태에서 시작한다 (B3-40). ①·② 동의는 위 consentRecords에서 함께 지워졌다
  await db.delete(weightRecords);
  await db.delete(bodyProfiles);
  // 지운 날 표시도 없는 상태에서 시작한다 (B3-65)
  await db.delete(deletedWeightDates);
  await db
    .update(authUsers)
    .set({
      aiEnabled: false,
      role: null,
      mustChangePassword: false,
      tempPasswordExpiresAt: null,
      autoCartEnabled: false,
    })
    .where(eq(authUsers.id, owner));
  // 다른 계정(섞임 검사의 Y)은 지운다. 그 사람의 줄도 함께 지워진다(on delete cascade)
  await db.delete(authUsers).where(ne(authUsers.id, owner));
  // 마이그레이션 B 뒤처럼 시드를 그 계정의 것으로 넣고 전환 뒤 모드로 둔다 (B3-09·B3-11)
  await seedUserDefaults(db, owner, {
    dislikedIngredients: SEED_DISLIKED_INGREDIENTS,
  });
  await db.update(appState).set({ multiUserSince: new Date() });
}

export type RouteTestDatabase = {
  /** 테스트 DB. 시작 상태를 만들거나 data/ 함수로 직접 비교할 때 쓴다. */
  readonly db: TestDatabase["db"];
  /** 요청이 저절로 싣는 세션의 계정 (승인됨). 시드는 이 계정의 것이다. data/ 함수를 직접 부를 때 첫 인자로 넘긴다. */
  readonly userId: UserId;
  /** 승인된 계정을 하나 더 만든다 (두 사용자 섞임 검사). 데이터는 없다. 요청에 그 cookie를 넘기면 그 사람으로 부른다. */
  signUpApprovedUser(email: string): Promise<RouteTestUser>;
  /** 그 계정(기본 test.userId)의 AI를 켜고 지금 문구 버전에 동의해 둔다 (AI 주소 테스트, B3-13). */
  enableAi(userId?: UserId): Promise<void>;
  /** 이메일로 신청만 한 계정(승인 대기)을 만든다 (승인 API 검사, B3-12). */
  signUpApplicant(email: string): Promise<RouteTestUser>;
  /**
   * test.userId의 재료·레시피를 그 사용자의 것으로 복사한다 (db/testing/test-owner.ts의 copyRecipesToUser).
   * 재료 이름 끝에 suffix가 붙는다(빈 문자열이면 같은 이름, C 뒤). 원래 레시피 id → 복사본 id 대응표를 돌려준다.
   */
  copyRecipesTo(userId: UserId, suffix: string): Promise<Map<number, number>>;
  /** 메뉴 이름으로 적은 한 주를 규칙 검사 없이 넣는다 (db/testing/insert-week-plan.ts). userId를 생략하면 test.userId의 식단이다. */
  insertWeekPlan(spec: WeekPlanSpec): Promise<void>;
  /** 그 슬롯에서 그 이름인 레시피의 id. 없으면 던진다. */
  recipeId(slot: Slot, name: string): Promise<number>;
  /** 이 테스트 동안 앱의 DB에 닿지 못하게 한다 (500 unexpected 확인용). 다음 테스트에서 다시 붙는다. */
  disconnect(): void;
};

/**
 * 파일마다 메모리 DB를 한 번 띄우고, 테스트마다 시드 직후 상태로 되돌린다 (resetToSeed).
 * 서버의 오늘은 웹 E2E와 같은 방법(E2E_TODAY)으로 today에 고정한다. Vercel 표시 변수는 지운다(고정이 꺼지지 않게).
 */
export function setUpRouteTestDatabase(options: {
  today: string;
}): RouteTestDatabase {
  let test: TestDatabase | undefined;
  let owner: RouteTestUser | undefined;
  const current = (): TestDatabase => {
    if (test === undefined) throw new Error("테스트 DB가 아직 없다");
    return test;
  };
  const currentOwner = (): RouteTestUser => {
    if (owner === undefined) throw new Error("테스트 계정이 아직 없다");
    return owner;
  };

  beforeAll(async () => {
    test = await createSeededDatabase();
    connectAppDb(test.db);
    stubAuthEnv();
    owner = await signUpApproved(test.db, "route-test-owner@example.com");
    vi.unstubAllEnvs();
  }, MIGRATED_DATABASE_TIMEOUT_MS);

  beforeEach(async () => {
    await resetToSeed(current().db, currentOwner().userId);
    connectAppDb(current().db);
    stubAuthEnv();
    setRouteTestSessionCookie(currentOwner().cookie);
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.stubEnv("VERCEL_URL", undefined);
    vi.stubEnv("E2E_TODAY", options.today);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    setRouteTestSessionCookie(null);
    connectAppDb(undefined);
    await test?.close();
  });

  return {
    get db() {
      return current().db;
    },
    get userId() {
      return currentOwner().userId;
    },
    signUpApprovedUser: (email) => {
      stubAuthEnv();
      return signUpApproved(current().db, email);
    },
    enableAi: async (userId) => {
      const target = userId ?? currentOwner().userId;
      await current()
        .db.update(authUsers)
        .set({ aiEnabled: true })
        .where(eq(authUsers.id, target));
      await current()
        .db.insert(consentRecords)
        .values({ userId: target, kind: "ai", version: AI_CONSENT_VERSION });
    },
    signUpApplicant: (email) => {
      stubAuthEnv();
      return signUpByEmail(current().db, email);
    },
    copyRecipesTo: (userId, suffix) =>
      copyRecipesToUser(current().db, currentOwner().userId, userId, suffix),
    insertWeekPlan: (spec) =>
      insertWeekPlan(current().db, {
        ...spec,
        userId: spec.userId ?? currentOwner().userId,
      }),
    recipeId: async (slot, name) => {
      const { groups } = await getRecipeListView(
        currentOwner().userId,
        current().db,
      );
      const found = groups
        .find((group) => group.slot === slot)
        ?.recipes.find((recipe) => recipe.name === name);
      if (found === undefined) throw new Error(`없는 레시피: ${slot} ${name}`);
      return found.id;
    },
    disconnect: () => connectAppDb(undefined),
  };
}
