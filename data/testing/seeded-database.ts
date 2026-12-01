/**
 * data/ 테스트가 쓰는 메모리 DB. 파일마다 한 번 띄우고(beforeAll), 테스트마다 시드 직후 상태로 되돌린다(beforeEach).
 * 테스트마다 새로 띄우면 마이그레이션을 매번 다시 적용해 느리다.
 *
 * 시드는 마이그레이션 B 뒤처럼 테스트 주인(TEST_OWNER)의 것으로 채우고 전환 뒤 모드로 둔다 (v3 B3-09).
 * data/ 함수에는 첫 인자로 TEST_OWNER를 넘긴다.
 */

import { inArray, isNotNull } from "drizzle-orm";
import {
  ingredients,
  recipes,
  settings,
  weeklyPlans,
} from "../../db/schema.ts";
import { SEED_INGREDIENTS } from "../../db/seed/ingredients.ts";
import { seedDatabase } from "../../db/seed/seed-database.ts";
import { SEED_SETTINGS } from "../../db/seed/settings.ts";
import {
  createTestDatabase,
  type TestDatabase,
} from "../../db/testing/test-database.ts";
import { claimOwnerlessRows } from "../../db/testing/test-owner.ts";
import { RATING_REMINDER_DEFAULTS } from "../../domain/rating-reminder.ts";

export async function createSeededDatabase(): Promise<TestDatabase> {
  const test = await createTestDatabase();
  await seedDatabase(test.db);
  await claimOwnerlessRows(test.db);
  return test;
}

const SEED_STAPLE_NAMES = SEED_INGREDIENTS.filter(
  (ingredient) => ingredient.isStaple,
).map((ingredient) => ingredient.name);

/** 식단을 모두 지우고, 설정을 기본값으로, 레시피를 전부 활성으로, 상시 재고를 시드대로 되돌린다. */
export async function restoreSeededState(test: TestDatabase): Promise<void> {
  await test.db.delete(weeklyPlans);
  await test.db.update(settings).set({
    ...SEED_SETTINGS,
    // 평가 요청 알림은 처음 값으로 (B2-35)
    lunchRatingReminderEnabled: RATING_REMINDER_DEFAULTS.lunch.enabled,
    lunchRatingReminderTime: RATING_REMINDER_DEFAULTS.lunch.time,
    dinnerRatingReminderEnabled: RATING_REMINDER_DEFAULTS.dinner.enabled,
    dinnerRatingReminderTime: RATING_REMINDER_DEFAULTS.dinner.time,
  });
  await test.db.update(recipes).set({ isActive: true });
  // 단위가 없는 재료는 상시 재고여야 해서(ingredients_unitless_is_staple_check) 단위가 있는 재료만 먼저 내린다.
  await test.db
    .update(ingredients)
    .set({ isStaple: false })
    .where(isNotNull(ingredients.unit));
  await test.db
    .update(ingredients)
    .set({ isStaple: true })
    .where(inArray(ingredients.name, SEED_STAPLE_NAMES));
}
