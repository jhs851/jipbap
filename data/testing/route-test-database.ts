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
 */
import { afterAll, afterEach, beforeAll, beforeEach, vi } from "vitest";
import {
  aiUnlockFailures,
  ingredients,
  recipes,
  rememberedMeals,
  settings,
  weeklyPlans,
} from "../../db/schema.ts";
import { seedDatabase } from "../../db/seed/seed-database.ts";
import {
  SEED_CARB_FAT_STANDARD,
  SEED_DISLIKED_INGREDIENTS,
  SEED_SETTINGS,
} from "../../db/seed/settings.ts";
import {
  type DaySpec,
  insertWeekPlan,
  type WeekPlanSpec,
} from "../../db/testing/insert-week-plan.ts";
import {
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../../db/testing/test-database.ts";
import { RATING_REMINDER_DEFAULTS } from "../../domain/rating-reminder.ts";
import type { Slot } from "../../domain/recipe.ts";
import type { Weekday } from "../../domain/settings.ts";
import { getRecipeListView } from "../recipes.ts";
import { connectAppDb } from "./app-db-mock.ts";
import { createSeededDatabase } from "./seeded-database.ts";

/** 평가 요청 알림 칸의 처음 값 (B2-35). DB 칸의 기본값과 같다. */
const RATING_REMINDER_COLUMNS_DEFAULT = {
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
async function resetToSeed(db: TestDatabase["db"]): Promise<void> {
  await db.delete(aiUnlockFailures);
  await db.delete(rememberedMeals);
  await db.delete(weeklyPlans);
  await db.delete(recipes);
  await db.delete(ingredients);
  await seedDatabase(db);
  await db.update(settings).set({
    ...SEED_SETTINGS,
    ...SEED_CARB_FAT_STANDARD,
    dislikedIngredients: SEED_DISLIKED_INGREDIENTS,
    ...RATING_REMINDER_COLUMNS_DEFAULT,
  });
}

export type RouteTestDatabase = {
  /** 테스트 DB. 시작 상태를 만들거나 data/ 함수로 직접 비교할 때 쓴다. */
  readonly db: TestDatabase["db"];
  /** 메뉴 이름으로 적은 한 주를 규칙 검사 없이 넣는다 (db/testing/insert-week-plan.ts). */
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
  const current = (): TestDatabase => {
    if (test === undefined) throw new Error("테스트 DB가 아직 없다");
    return test;
  };

  beforeAll(async () => {
    test = await createSeededDatabase();
  }, MIGRATED_DATABASE_TIMEOUT_MS);

  beforeEach(async () => {
    await resetToSeed(current().db);
    connectAppDb(current().db);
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
    connectAppDb(undefined);
    await test?.close();
  });

  return {
    get db() {
      return current().db;
    },
    insertWeekPlan: (spec) => insertWeekPlan(current().db, spec),
    recipeId: async (slot, name) => {
      const { groups } = await getRecipeListView(current().db);
      const found = groups
        .find((group) => group.slot === slot)
        ?.recipes.find((recipe) => recipe.name === name);
      if (found === undefined) throw new Error(`없는 레시피: ${slot} ${name}`);
      return found.id;
    },
    disconnect: () => connectAppDb(undefined),
  };
}
