/**
 * data/ 테스트가 쓰는 메모리 DB. 파일마다 한 번 띄우고(beforeAll), 테스트마다 시드 직후 상태로 되돌린다(beforeEach).
 * 테스트마다 새로 띄우면 마이그레이션을 매번 다시 적용해 느리다.
 */

import { recipes, settings, weeklyPlans } from "../../db/schema.ts";
import { seedDatabase } from "../../db/seed/seed-database.ts";
import { SEED_SETTINGS } from "../../db/seed/settings.ts";
import {
  createTestDatabase,
  type TestDatabase,
} from "../../db/testing/test-database.ts";

export async function createSeededDatabase(): Promise<TestDatabase> {
  const test = await createTestDatabase();
  await seedDatabase(test.db);
  return test;
}

/** 식단을 모두 지우고, 설정을 기본값으로, 레시피를 전부 활성으로 되돌린다. */
export async function restoreSeededState(test: TestDatabase): Promise<void> {
  await test.db.delete(weeklyPlans);
  await test.db.update(settings).set(SEED_SETTINGS);
  await test.db.update(recipes).set({ isActive: true });
}
