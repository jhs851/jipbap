/**
 * 테스트의 데이터 주인 (v3 B3-09). 마이그레이션 B 뒤처럼 모든 사용자별 줄에 주인이 있는 상태를 만든다.
 *
 * - data/ 함수는 첫 인자로 받은 사용자의 줄만 읽고 바꾼다. 그래서 시드(주인 없는 줄)를 넣은 테스트 DB는
 *   그 줄을 누군가의 것으로 채워야 v2 테스트가 그대로 돈다 (B3-09 4번).
 * - 로그인 라이브러리를 거치지 않고 user 줄을 바로 넣는다 (세션이 필요 없는 data/ 테스트용).
 *   앱용 API 테스트는 로그인으로 계정을 만든다 (data/testing/route-test-database.ts).
 * - 테스트 파일에서만 쓴다.
 */
import { asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { UserId } from "../../domain/account.ts";
import type { Database } from "../database.ts";
import {
  appState,
  authUsers,
  ingredients,
  recipeIdempotencyKeys,
  recipeIngredients,
  recipes,
  rememberedMeals,
  settings,
  weeklyPlans,
} from "../schema.ts";
import {
  NEW_USER_DISLIKED_INGREDIENTS,
  type SeedResult,
  seedUserDefaults,
} from "../seed/seed-database.ts";
import {
  SEED_CARB_FAT_STANDARD,
  SEED_DISLIKED_INGREDIENTS,
  SEED_SETTINGS,
} from "../seed/settings.ts";

/** data/ 테스트의 기본 주인. createSeededDatabase가 시드를 이 계정의 것으로 채운다. */
export const TEST_OWNER = "test-owner" as UserId;

/** 승인된 계정 한 줄을 넣는다. 이미 있으면 그대로 둔다. */
export async function insertApprovedUser(
  db: Database,
  userId: UserId,
): Promise<void> {
  await db
    .insert(authUsers)
    .values({
      id: userId,
      name: userId,
      email: `${userId}@example.com`,
      status: "approved",
      appliedAt: sql`now()`,
      approvedAt: sql`now()`,
      age14ConfirmedAt: sql`now()`,
      termsAgreedVersion: "test",
      termsAgreedAt: sql`now()`,
    })
    .onConflictDoNothing();
}

/** 주인 칸이 있는 표 여섯 (0018). 자식 표(plan_items 등)는 부모를 거쳐 주인이 정해진다. */
const OWNED_TABLES = [
  settings,
  ingredients,
  recipes,
  weeklyPlans,
  rememberedMeals,
  recipeIdempotencyKeys,
] as const;

/**
 * 승인된 계정(기본 TEST_OWNER)을 만들고 그 사람의 시드(재료·레시피·설정)를 넣은 뒤 전환 뒤 모드로 둔다 (v3 B3-11).
 * 마이그레이션 B 뒤 운영의 심바 계정과 같은 모양이다(싫어하는 재료 문장도 심바의 것). 넣은 시드 수를 돌려준다.
 */
export async function seedTestOwner(
  db: Database,
  userId: UserId = TEST_OWNER,
): Promise<SeedResult> {
  await insertApprovedUser(db, userId);
  const seeded = await seedUserDefaults(db, userId, {
    dislikedIngredients: SEED_DISLIKED_INGREDIENTS,
  });
  await db.update(appState).set({ multiUserSince: sql`now()` });
  return seeded;
}

/**
 * 그 사람의 설정 줄을 새 사용자 기본값으로 넣는다(승인 때 복사 B3-12와 같은 값, 싫어하는 재료는 빈 칸).
 * 이미 있으면 그대로 둔다 (승인 때 복사 전의 테스트 준비물).
 */
export async function insertDefaultSettings(
  db: Database,
  userId: UserId,
): Promise<void> {
  await db
    .insert(settings)
    .values({
      userId,
      ...SEED_SETTINGS,
      ...SEED_CARB_FAT_STANDARD,
      dislikedIngredients: NEW_USER_DISLIKED_INGREDIENTS,
    })
    .onConflictDoNothing();
}

/**
 * 주인 없는 줄을 모두 그 계정의 것으로 채우고 전환 뒤 모드로 둔다 (마이그레이션 B가 운영에서 하는 일과 같다).
 * 계정 줄이 없으면 승인된 계정으로 만든다.
 */
export async function claimOwnerlessRows(
  db: Database,
  userId: UserId = TEST_OWNER,
): Promise<void> {
  await insertApprovedUser(db, userId);
  for (const table of OWNED_TABLES) {
    await db.update(table).set({ userId }).where(isNull(table.userId));
  }
  await db.update(appState).set({ multiUserSince: sql`now()` });
}

/**
 * from의 재료·레시피·레시피 재료 줄을 to의 것으로 복사한다 (두 사용자 섞임 검사, B3-09).
 * 재료 이름 끝에 suffix를 붙인다(구별하기 쉽게. C 뒤 재료 이름은 사람마다 고유라 빈 문자열이면 같은 이름이다). 레시피 이름은 그대로다.
 * to에게 설정 줄이 없으면 새 사용자 기본값으로 넣는다 (X의 설정을 복사하지 않는다. 싫어하는 재료는 빈 칸). 복사한 레시피 id의 대응표(원래 id → 새 id)를 돌려준다.
 */
export async function copyRecipesToUser(
  db: Database,
  from: UserId,
  to: UserId,
  suffix: string,
): Promise<Map<number, number>> {
  await insertDefaultSettings(db, to);
  const ingredientIds = new Map<number, number>();
  const sourceIngredients = await db
    .select()
    .from(ingredients)
    .where(eq(ingredients.userId, from))
    .orderBy(asc(ingredients.id));
  for (const { id, ...ingredient } of sourceIngredients) {
    const [copy] = await db
      .insert(ingredients)
      .values({
        ...ingredient,
        name: `${ingredient.name}${suffix}`,
        userId: to,
      })
      .returning({ id: ingredients.id });
    if (copy === undefined) throw new Error("재료를 복사하지 못했다");
    ingredientIds.set(id, copy.id);
  }
  const recipeIds = new Map<number, number>();
  const sourceRecipes = await db
    .select()
    .from(recipes)
    .where(eq(recipes.userId, from))
    .orderBy(asc(recipes.id));
  for (const { id, ...recipe } of sourceRecipes) {
    const [copy] = await db
      .insert(recipes)
      .values({ ...recipe, userId: to })
      .returning({ id: recipes.id });
    if (copy === undefined) throw new Error("레시피를 복사하지 못했다");
    recipeIds.set(id, copy.id);
  }
  const lines = await db
    .select()
    .from(recipeIngredients)
    .where(inArray(recipeIngredients.recipeId, [...recipeIds.keys()]));
  if (lines.length > 0) {
    await db.insert(recipeIngredients).values(
      lines.map((line) => ({
        ...line,
        recipeId: recipeIds.get(line.recipeId) ?? -1,
        ingredientId: ingredientIds.get(line.ingredientId) ?? -1,
      })),
    );
  }
  return recipeIds;
}
