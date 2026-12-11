/**
 * 시드(기본 재료 23개·레시피 19개·설정 기본값, SPEC 4장)를 DB에 넣는다. 실제 DB와 테스트용 메모리 DB에 같은 함수를 쓴다.
 *
 * v3 (B3-11, docs/v3-auth-design.md 2장): 시드는 "계정 한 사람의 기본값"이다.
 * - seedUserDefaults(db, userId, options?): 그 사람의 재료·레시피·설정을 넣는다. 테스트 준비물, E2E 초기화, 승인 때 복사(B3-12)가 쓴다.
 *   싫어하는 재료 문장은 기본이 빈 문자열이다(새 사용자는 빈 칸으로 시작). 심바의 문장(SEED_DISLIKED_INGREDIENTS)은 심바 계정을
 *   흉내 내는 준비물(E2E 고정 계정, 테스트 계정)만 options로 넘긴다. 승인(data/admin.ts)은 넘기지 않는다.
 * - seedDatabase(db): 배포 자동화·운영 setup·`pnpm db:seed`의 "공용 시드" 단계. 주인 없는 줄은 이제 넣을 수 없으므로
 *   (설정의 기본 키가 user_id, C 뒤에는 모든 표의 user_id가 not null) 아무것도 넣지 않고 "건너뜀"을 돌려준다 (리더십 A안).
 *   새 사용자의 기본값은 승인 때 복사로 넣는다. 호출부(db/ci/run.ts, db/production/setup.ts)의 로그는 "새로 넣은 재료 0개,
 *   레시피 0개, 설정 기본값 이미 있음"으로 찍힌다. 호출부는 deny 경로라 그대로 둔다 (설계 4장).
 * - seedWithoutOwner(db): 마이그레이션 테스트 전용. 0021 전 모양의 DB(주인 칸이 없거나 비워 둘 수 있는 DB)에 v2처럼 주인 없는 시드를 넣는다.
 *
 * 여러 번 실행해도 중복이 생기지 않는다. "없는 것만 넣는다"가 규칙이다 (그 사람 안에서).
 * - 재료: 같은 이름이 이미 있으면 건드리지 않는다.
 * - 레시피: 같은 이름이고 쓰일 끼니가 겹치는 레시피가 이미 있으면 그 레시피와 재료 연결을 건드리지 않는다.
 * - 설정: 그 사람의 설정 줄이 이미 있으면 건드리지 않는다.
 * 그래서 앱에서 고친 값(쿠팡 검색어, 칼로리, 설정 등)이 시드를 다시 돌려도 되돌아가지 않는다.
 *
 * 전체가 트랜잭션 하나다. 중간에 실패하면 아무것도 들어가지 않는다.
 */
import { type AnyColumn, eq, isNull, type SQL, sql } from "drizzle-orm";
import type { UserId } from "../../domain/account.ts";
import { type Slot, slotsOfMeal } from "../../domain/recipe.ts";
import type { Database } from "../database.ts";
import {
  ingredients,
  recipeIngredients,
  recipes,
  settings,
} from "../schema.ts";
import { SEED_INGREDIENT_NUTRITION } from "./ingredient-nutrition.ts";
import { SEED_INGREDIENTS } from "./ingredients.ts";
import {
  roundCarbFat,
  SEED_RECIPE_CARB_FAT,
  type SeedRecipeCarbFat,
} from "./recipe-carb-fat.ts";
import { SEED_RECIPES, type SeedRecipe } from "./recipes.ts";
import {
  SEED_CARB_FAT_STANDARD,
  SEED_DISLIKED_INGREDIENTS,
  SEED_SETTINGS,
} from "./settings.ts";

/** 시드 레시피의 탄수·지방 추정치. 19개 모두 있어야 한다 (없으면 시드 파일끼리 어긋난 것이라 던진다). */
function carbFatOf(recipe: SeedRecipe): SeedRecipeCarbFat {
  const found = SEED_RECIPE_CARB_FAT.find(
    (entry) => entry.slot === recipe.slot && entry.name === recipe.name,
  );
  if (found === undefined) {
    throw new Error(`시드 레시피 "${recipe.name}"의 탄수·지방 값이 없습니다.`);
  }
  return found;
}

export type SeedResult = {
  /** 이번 실행에서 새로 넣은 재료 수. */
  ingredientsAdded: number;
  /** 이번 실행에서 새로 넣은 레시피 수. */
  recipesAdded: number;
  /** 이번 실행에서 설정 기본값을 넣었는지. 설정 줄이 이미 있었으면 false다. */
  settingsAdded: boolean;
};

/** 공용 시드 단계의 결과. skipped면 아무것도 넣지 않았다 (숫자는 0, settingsAdded는 false). */
export type PublicSeedResult = SeedResult & { skipped: true };

/**
 * 공용 시드 단계 (배포 자동화·운영 setup·`pnpm db:seed`). v3에서는 주인 없는 줄을 넣지 않으므로 늘 건너뛴다.
 * 계정이 생긴 DB(전환 뒤 모드이거나 user가 있는 DB)는 사람마다 이미 자기 데이터가 있고, 계정이 없는 빈 DB는 데이터를 줄 사람이 없다.
 * 새 사용자의 기본값은 승인 때 seedUserDefaults로 넣는다 (B3-12).
 */
export async function seedDatabase(_db: Database): Promise<PublicSeedResult> {
  return {
    ingredientsAdded: 0,
    recipesAdded: 0,
    settingsAdded: false,
    skipped: true,
  };
}

/** 새 사용자의 싫어하는 재료 문장: 빈 칸 (심바의 문장이 다른 계정에 들어가지 않게). */
export const NEW_USER_DISLIKED_INGREDIENTS = "";

export type SeedUserOptions = {
  /**
   * 설정 줄을 새로 넣을 때의 싫어하는 재료 문장. 기본은 NEW_USER_DISLIKED_INGREDIENTS(빈 칸).
   * 심바 계정을 흉내 내는 준비물만 SEED_DISLIKED_INGREDIENTS를 넘긴다.
   */
  readonly dislikedIngredients?: string;
};

/** 그 사람의 기본값을 넣는다 (없는 것만). userId의 user 줄이 먼저 있어야 한다. */
export async function seedUserDefaults(
  db: Database,
  userId: UserId,
  options: SeedUserOptions = {},
): Promise<SeedResult> {
  const disliked = options.dislikedIngredients ?? NEW_USER_DISLIKED_INGREDIENTS;
  return db.transaction((tx) => insertSeed(tx, userId, disliked));
}

/**
 * 마이그레이션 테스트 전용: 주인 없는 v2 시드를 넣는다. 0021 전 모양의 DB(설정의 id = 1 기본값이 살아 있음)에서만 쓴다.
 * 레시피는 끼니를 옮기기 전 모양(slot 칸, SPEC 4장의 끼니)으로 넣는다. 앱·배포 코드는 쓰지 않는다.
 */
export async function seedWithoutOwner(db: Database): Promise<SeedResult> {
  return db.transaction((tx) =>
    insertSeed(tx, null, SEED_DISLIKED_INGREDIENTS, "legacy_slot"),
  );
}

/**
 * 마이그레이션 테스트 전용: 끼니를 옮기기 전(0028 전) 모양의 DB에 그 사람의 기본값을 넣는다 (B3-23 마이그레이션 테스트).
 * 레시피는 옛 slot 칸에 SPEC 4장의 끼니(점심 8·저녁 7·간식 4)로 들어간다. 그 밖은 seedUserDefaults와 같다.
 */
export async function seedLegacyUserDefaults(
  db: Database,
  userId: UserId,
  options: SeedUserOptions = {},
): Promise<SeedResult> {
  const disliked = options.dislikedIngredients ?? NEW_USER_DISLIKED_INGREDIENTS;
  return db.transaction((tx) =>
    insertSeed(tx, userId, disliked, "legacy_slot"),
  );
}

/**
 * 레시피 표의 모양. current는 지금 스키마(meal 칸), legacy_slot은 끼니를 옮기기 전(0028 전)의 slot 칸이다.
 * 옛 모양은 지금 스키마 객체로 넣을 수 없어(없는 칸까지 넣는다) SQL로 직접 넣는다.
 */
type RecipeShape = "current" | "legacy_slot";

/** 이미 있는 레시피 하나 (그 사람 안). 끼니는 쓰일 끼니 칸들로 본다. */
type ExistingRecipe = { name: string; slots: readonly Slot[] };

async function loadExistingRecipes(
  tx: Database,
  ownedBy: SQL,
  shape: RecipeShape,
): Promise<ExistingRecipe[]> {
  if (shape === "current") {
    const rows = await tx
      .select({ meal: recipes.meal, name: recipes.name })
      .from(recipes)
      .where(ownedBy);
    return rows.map((row) => ({
      name: row.name,
      slots: slotsOfMeal(row.meal),
    }));
  }
  const rows = rowsOf<{ slot: Slot; name: string }>(
    await tx.execute(sql`select slot, name from recipes where ${ownedBy}`),
  );
  return rows.map((row) => ({ name: row.name, slots: [row.slot] }));
}

/** SQL로 직접 읽은 줄. pg와 PGlite 모두 결과의 rows에 줄이 있다. */
function rowsOf<Row>(result: unknown): Row[] {
  return (result as { rows: Row[] }).rows;
}

async function insertSeed(
  tx: Database,
  owner: UserId | null,
  dislikedIngredients: string,
  shape: RecipeShape = "current",
): Promise<SeedResult> {
  const ownedBy = (column: AnyColumn): SQL =>
    owner === null ? isNull(column) : eq(column, owner);
  // 주인 없는 시드(seedWithoutOwner)는 user_id를 비워 둘 수 있는 옛 모양 DB에서만 쓴다. 지금 스키마 타입은 not null이라 형만 맞춘다.
  const ownerValue = { userId: owner as UserId };
  const existingNames = new Set(
    (
      await tx
        .select({ name: ingredients.name })
        .from(ingredients)
        .where(ownedBy(ingredients.userId))
    ).map((row) => row.name),
  );
  const newIngredients = SEED_INGREDIENTS.filter(
    (ingredient) => !existingNames.has(ingredient.name),
  );
  const ingredientValues = newIngredients.map((ingredient) => {
    // 재료 영양 값과 출처 (B2-28). 단위가 없는 5개는 없다
    const nutrition = SEED_INGREDIENT_NUTRITION.find(
      (entry) => entry.name === ingredient.name,
    );
    return {
      ...ownerValue,
      name: ingredient.name,
      category: ingredient.category,
      unit: ingredient.unit,
      isStaple: ingredient.isStaple,
      // 기본 품목: 시드의 분량 없는 재료 5개 (v3 B3-29, 마이그레이션 seed_fixed_staple과 같은 값)
      isFixedStaple: ingredient.unit === null,
      coupangQuery: ingredient.coupangQuery ?? ingredient.name,
      packSize: ingredient.packSize ?? null,
      nutritionKcal: nutrition?.nutrition.kcal ?? null,
      nutritionProteinG: nutrition?.nutrition.proteinG ?? null,
      nutritionCarbG: nutrition?.nutrition.carbG ?? null,
      nutritionFatG: nutrition?.nutrition.fatG ?? null,
      nutritionSource: nutrition?.source ?? null,
    };
  });
  if (shape === "current" && ingredientValues.length > 0) {
    await tx.insert(ingredients).values(ingredientValues);
  }
  if (shape === "legacy_slot") {
    // 옛 모양 DB(0028 전)에는 기본 품목 칸(is_fixed_staple, B3-29의 0033)도 없다. 그 칸을 빼고 SQL로 넣는다.
    // 기본 품목 표시는 그 뒤 마이그레이션(0034_seed_fixed_staple)이 채운다.
    for (const value of ingredientValues) {
      await tx.execute(
        sql`insert into ingredients (user_id, name, category, unit, is_staple, coupang_query, pack_size, nutrition_kcal, nutrition_protein_g, nutrition_carb_g, nutrition_fat_g, nutrition_source) values (${owner}, ${value.name}, ${value.category}, ${value.unit}, ${value.isStaple}, ${value.coupangQuery}, ${value.packSize === null ? null : sql`${`{${value.packSize.join(",")}}`}::integer[]`}, ${value.nutritionKcal}, ${value.nutritionProteinG}, ${value.nutritionCarbG}, ${value.nutritionFatG}, ${value.nutritionSource})`,
      );
    }
  }

  const ingredientRows = await tx
    .select({ id: ingredients.id, name: ingredients.name })
    .from(ingredients)
    .where(ownedBy(ingredients.userId));
  const ingredientIdByName = new Map(
    ingredientRows.map((row) => [row.name, row.id]),
  );

  const existingRecipes = await loadExistingRecipes(
    tx,
    ownedBy(recipes.userId),
    shape,
  );

  let recipesAdded = 0;
  for (const recipe of SEED_RECIPES) {
    // 같은 이름이고 쓰일 끼니가 하나라도 겹치는 레시피가 이미 있으면 건드리지 않는다 (같은 이름 쌍은 점심만·저녁만으로 따로 있다)
    const seedSlots =
      shape === "current" ? slotsOfMeal(recipe.meal) : [recipe.slot];
    if (
      existingRecipes.some(
        (row) =>
          row.name === recipe.name &&
          row.slots.some((slot) => seedSlots.includes(slot)),
      )
    ) {
      continue;
    }

    const carbFat = carbFatOf(recipe);
    // 탄수·지방은 PO2-01 추정치다 (B2-11, recipe-carb-fat.ts)
    const values = {
      ...ownerValue,
      name: recipe.name,
      mainProtein: recipe.mainProtein,
      kcal: recipe.kcal,
      proteinG: recipe.proteinG,
      carbG: roundCarbFat(carbFat.carbG),
      fatG: roundCarbFat(carbFat.fatG),
      carbFatEstimated: true,
    };
    const [inserted] =
      shape === "current"
        ? await tx
            .insert(recipes)
            .values({ ...values, meal: recipe.meal })
            .returning({ id: recipes.id })
        : rowsOf<{ id: number }>(
            await tx.execute(
              sql`insert into recipes (user_id, name, slot, main_protein, kcal, protein_g, carb_g, fat_g, carb_fat_estimated)
                values (${owner}, ${values.name}, ${recipe.slot}, ${values.mainProtein}, ${values.kcal}, ${values.proteinG},
                  ${values.carbG}, ${values.fatG}, true)
                returning id`,
            ),
          );
    if (inserted === undefined) {
      throw new Error(`레시피를 넣지 못했습니다: ${recipe.name}`);
    }

    const lineValues = recipe.ingredients.map((item) => {
      const ingredientId = ingredientIdByName.get(item.name);
      if (ingredientId === undefined) {
        throw new Error(
          `시드 레시피 "${recipe.name}"의 재료 "${item.name}"이 재료 시드에 없습니다.`,
        );
      }
      return {
        recipeId: inserted.id,
        ingredientId,
        amount: item.amount,
      };
    });
    if (shape === "current") {
      await tx.insert(recipeIngredients).values(lineValues);
    } else {
      // 옛 모양 DB에는 지난 분량 칸(previous_amount·previous_unit, B3-68의 0046)이 없다. 세 칸만 SQL로 넣는다.
      for (const line of lineValues) {
        await tx.execute(
          sql`insert into recipe_ingredients (recipe_id, ingredient_id, amount) values (${line.recipeId}, ${line.ingredientId}, ${line.amount})`,
        );
      }
    }
    recipesAdded += 1;
  }

  // 설정: 그 사람의 줄이 없을 때만. 주인 없는 시드(0021 전 DB)는 DB 기본값 id = 1 한 줄이다.
  const [existingSettings] = await tx
    .select({ userId: settings.userId })
    .from(settings)
    .where(owner === null ? undefined : eq(settings.userId, owner))
    .limit(1);
  if (existingSettings === undefined) {
    await tx.insert(settings).values({
      ...(owner === null ? {} : { userId: owner }),
      ...SEED_SETTINGS,
      ...SEED_CARB_FAT_STANDARD,
      dislikedIngredients,
    } as typeof settings.$inferInsert);
  }

  return {
    ingredientsAdded: ingredientValues.length,
    recipesAdded,
    settingsAdded: existingSettings === undefined,
  };
}
