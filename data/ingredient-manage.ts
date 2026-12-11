import "server-only";

/**
 * 재료 관리: 목록, 재료 하나, 지우기와 단위 바꾸기 (v3 묶음 바 C-9, B3-67·B3-68, docs/api-v3.md 13장). 서버 전용이다.
 *
 * - 규칙과 계산은 domain/ingredient-manage.ts의 순수 함수다. 이 파일은 DB에서 읽고, 계획대로 한 트랜잭션에서 쓴다.
 * - 미리 보기는 읽기만 한다. 지우기·단위 바꾸기는 바꾸는 순간의 DB로 계획을 다시 세워 쓴다 (미리 보기와 같은 함수).
 * - 지우기·단위 바꾸기는 레시피 쓰기 잠금(data/recipes.ts lockRecipeWrites)을 잡는다. 레시피 저장과 줄·영양 값을 함께 바꾸므로
 *   한 줄로 세운다. 재료 줄도 FOR UPDATE로 잡는다.
 * - 사용자별 (v3): 첫 인자는 요청의 주인이다. 재료는 user_id로 거른다. 다른 사람의 재료 번호는 없는 번호와 같은 not_found다.
 * - 테스트는 마지막 인자로 메모리 DB를 넘긴다. 앱에서는 생략한다.
 */
import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import {
  ingredientCoupangProducts,
  ingredients,
  recipeIngredients,
  recipes,
  shoppingChecks,
} from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import { INGREDIENT_CATEGORIES } from "../domain/ingredient.ts";
import {
  type ChangeIngredientUnitResult,
  compareIngredientUses,
  type DeleteIngredientResult,
  type IngredientDeletePreview,
  type IngredientDetailView,
  type IngredientManageItem,
  type IngredientManageListView,
  isBlankAmountLine,
  type ManagedIngredientHeader,
  type ManagedRecipe,
  nutritionWithBasis,
  planIngredientDeletion,
  planUnitChange,
  type RecipeImpact,
  readUnitValue,
  toIngredientRecipeUse,
  type UnitChangePreview,
} from "../domain/ingredient-manage.ts";
import { lockRecipeWrites, readRecipeId, withNutrition } from "./recipes.ts";

/** 양의 정수나 그런 글자("12")를 재료 id로 읽는다. 아니면 null. */
export function readIngredientId(value: unknown): number | null {
  return readRecipeId(value);
}

function recordOf(input: unknown): Record<string, unknown> {
  return typeof input === "object" && input !== null
    ? (input as Record<string, unknown>)
    : {};
}

const ingredientColumns = {
  id: ingredients.id,
  name: ingredients.name,
  category: ingredients.category,
  unit: ingredients.unit,
  isStaple: ingredients.isStaple,
  isFixedStaple: ingredients.isFixedStaple,
  packSize: ingredients.packSize,
  kcal: ingredients.nutritionKcal,
  proteinG: ingredients.nutritionProteinG,
  carbG: ingredients.nutritionCarbG,
  fatG: ingredients.nutritionFatG,
};

/** 그 사람의 재료 하나. 없으면(다른 사람의 재료 포함) undefined. forUpdate면 그 줄을 잡는다. */
async function loadIngredient(
  tx: Database,
  userId: UserId,
  ingredientId: number,
  forUpdate: boolean,
) {
  const query = tx
    .select(ingredientColumns)
    .from(ingredients)
    .where(
      and(eq(ingredients.id, ingredientId), eq(ingredients.userId, userId)),
    );
  const [row] = forUpdate ? await query.for("update") : await query;
  return row === undefined ? undefined : withNutrition(row);
}

type LoadedIngredient = NonNullable<Awaited<ReturnType<typeof loadIngredient>>>;

function headerOf(row: LoadedIngredient): ManagedIngredientHeader {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    unit: row.unit,
    isStaple: row.isStaple,
    isFixedStaple: row.isFixedStaple,
  };
}

/** 그 재료를 쓰는 레시피 전부(휴지통 포함)와 각 레시피의 재료 줄 전부 (줄은 재료 id순). */
async function loadManagedRecipes(
  tx: Database,
  userId: UserId,
  ingredientId: number,
): Promise<ManagedRecipe[]> {
  const using = await tx
    .select({ recipeId: recipeIngredients.recipeId })
    .from(recipeIngredients)
    .innerJoin(recipes, eq(recipes.id, recipeIngredients.recipeId))
    .where(
      and(
        eq(recipeIngredients.ingredientId, ingredientId),
        eq(recipes.userId, userId),
      ),
    );
  const ids = using.map((row) => row.recipeId);
  if (ids.length === 0) return [];

  const recipeRows = await tx
    .select({
      id: recipes.id,
      name: recipes.name,
      meal: recipes.meal,
      mainProtein: recipes.mainProtein,
      twoMeals: recipes.twoMeals,
      isActive: recipes.isActive,
      hiddenAt: recipes.hiddenAt,
      kcal: recipes.kcal,
      proteinG: recipes.proteinG,
      carbG: recipes.carbG,
      fatG: recipes.fatG,
    })
    .from(recipes)
    .where(and(inArray(recipes.id, ids), eq(recipes.userId, userId)));
  const lineRows = await tx
    .select({
      recipeId: recipeIngredients.recipeId,
      ingredientId: recipeIngredients.ingredientId,
      amount: recipeIngredients.amount,
      previousAmount: recipeIngredients.previousAmount,
      previousUnit: recipeIngredients.previousUnit,
      name: ingredients.name,
      unit: ingredients.unit,
      kcal: ingredients.nutritionKcal,
      proteinG: ingredients.nutritionProteinG,
      carbG: ingredients.nutritionCarbG,
      fatG: ingredients.nutritionFatG,
    })
    .from(recipeIngredients)
    .innerJoin(ingredients, eq(ingredients.id, recipeIngredients.ingredientId))
    .where(inArray(recipeIngredients.recipeId, ids))
    .orderBy(asc(recipeIngredients.ingredientId));

  return recipeRows.map(({ hiddenAt, ...recipe }) => ({
    ...recipe,
    inTrash: hiddenAt !== null,
    lines: lineRows
      .filter((line) => line.recipeId === recipe.id)
      .map((line) => {
        const { nutrition } = withNutrition(line);
        return {
          ingredientId: line.ingredientId,
          name: line.name,
          unit: line.unit,
          amount: line.amount,
          previous:
            line.previousAmount === null || line.previousUnit === null
              ? null
              : { amount: line.previousAmount, unit: line.previousUnit },
          nutrition,
        };
      }),
  }));
}

/** 다시 계산한 레시피의 영양 값을 덮어쓴다. 덮어쓴 레시피의 "추정" 표시는 끈다 (★16). ★17 레시피는 건드리지 않는다. */
async function writeRecalculated(
  tx: Database,
  userId: UserId,
  impacts: readonly RecipeImpact[],
): Promise<void> {
  for (const impact of impacts) {
    if (!impact.recalculated) continue;
    await tx
      .update(recipes)
      .set({
        kcal: impact.after.kcal,
        proteinG: impact.after.proteinG,
        carbG: impact.after.carbG,
        fatG: impact.after.fatG,
        carbFatEstimated: false,
      })
      .where(and(eq(recipes.id, impact.id), eq(recipes.userId, userId)));
  }
}

const CATEGORY_ORDER = new Map(
  INGREDIENT_CATEGORIES.map((category, index) => [category, index]),
);

/**
 * 재료 관리 목록 (58.2). 재료마다 쓰는 레시피 수(휴지통 포함)와 분량 빈 레시피 수가 온다.
 * 순서는 카테고리(단백질, 탄수화물, 채소·양념) → 이름 가나다순이다.
 */
export async function getIngredientManageList(
  userId: UserId,
  db: Database = getDb(),
): Promise<IngredientManageListView> {
  return db.transaction(
    async (tx) => {
      const rows = await tx
        .select({
          id: ingredients.id,
          name: ingredients.name,
          category: ingredients.category,
          unit: ingredients.unit,
          isStaple: ingredients.isStaple,
          isFixedStaple: ingredients.isFixedStaple,
        })
        .from(ingredients)
        .where(eq(ingredients.userId, userId));
      const lines = await tx
        .select({
          ingredientId: recipeIngredients.ingredientId,
          amount: recipeIngredients.amount,
        })
        .from(recipeIngredients)
        .innerJoin(recipes, eq(recipes.id, recipeIngredients.recipeId))
        .where(eq(recipes.userId, userId));
      const items: IngredientManageItem[] = rows.map((row) => {
        const used = lines.filter((line) => line.ingredientId === row.id);
        return {
          ...row,
          recipeCount: used.length,
          blankRecipeCount: used.filter((line) =>
            isBlankAmountLine(row.unit, line.amount),
          ).length,
        };
      });
      items.sort(
        (a, b) =>
          (CATEGORY_ORDER.get(a.category) ?? 0) -
            (CATEGORY_ORDER.get(b.category) ?? 0) ||
          a.name.localeCompare(b.name, "ko") ||
          a.id - b.id,
      );
      return { ingredients: items };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

/** 재료 화면 (58.3). 없는 재료(다른 사람의 것, 숫자가 아닌 id 포함)는 null이다. */
export async function getIngredientDetail(
  userId: UserId,
  ingredientId: unknown,
  db: Database = getDb(),
): Promise<IngredientDetailView | null> {
  const id = readIngredientId(ingredientId);
  if (id === null) return null;
  return db.transaction(
    async (tx) => {
      const row = await loadIngredient(tx, userId, id, false);
      if (row === undefined) return null;
      const managed = await loadManagedRecipes(tx, userId, id);
      const [product] = await tx
        .select({ unitAmount: ingredientCoupangProducts.unitAmount })
        .from(ingredientCoupangProducts)
        .where(eq(ingredientCoupangProducts.ingredientId, id));
      const uses = managed
        .map((recipe) => toIngredientRecipeUse(recipe, id))
        .sort(compareIngredientUses);
      return {
        ...headerOf(row),
        recipeCount: uses.length,
        blankRecipeCount: uses.filter((use) => use.line.kind === "blank")
          .length,
        nutrition: nutritionWithBasis(row.unit, row.nutrition),
        coupangProduct:
          product === undefined ? null : { unitAmount: product.unitAmount },
        packSize: row.packSize,
        recipes: uses,
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

/** 그 재료에 저장된 "집에 있음" 체크가 있는가 (어느 주든). */
async function hasHaveAtHome(
  tx: Database,
  ingredientId: number,
): Promise<boolean> {
  const [row] = await tx
    .select({ ingredientId: shoppingChecks.ingredientId })
    .from(shoppingChecks)
    .where(
      and(
        eq(shoppingChecks.ingredientId, ingredientId),
        eq(shoppingChecks.haveAtHome, true),
      ),
    )
    .limit(1);
  return row !== undefined;
}

async function hasCoupangProduct(
  tx: Database,
  ingredientId: number,
): Promise<{ unitAmount: number | null } | null> {
  const [row] = await tx
    .select({ unitAmount: ingredientCoupangProducts.unitAmount })
    .from(ingredientCoupangProducts)
    .where(eq(ingredientCoupangProducts.ingredientId, ingredientId));
  return row ?? null;
}

/**
 * 지우기 미리 보기 (B3-67 2번). 아무것도 바꾸지 않는다. 없는 재료는 null이다.
 * 레시피마다 지금 값과 다시 계산할 값, 그대로 둘 레시피(★17), 이 재료 하나만 든 레시피(★12), 함께 지워지는 것이 온다.
 */
export async function getIngredientDeletePreview(
  userId: UserId,
  ingredientId: unknown,
  db: Database = getDb(),
): Promise<IngredientDeletePreview | null> {
  const id = readIngredientId(ingredientId);
  if (id === null) return null;
  return db.transaction(
    async (tx) => {
      const row = await loadIngredient(tx, userId, id, false);
      if (row === undefined) return null;
      const managed = await loadManagedRecipes(tx, userId, id);
      const plan = planIngredientDeletion(id, managed);
      return {
        ingredient: headerOf(row),
        ...plan,
        recipeCount: managed.length,
        trashRecipeCount: managed.filter((recipe) => recipe.inTrash).length,
        alsoDeleted: {
          coupangProduct: (await hasCoupangProduct(tx, id)) !== null,
          staple: row.isStaple,
          haveAtHome: await hasHaveAtHome(tx, id),
        },
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

/**
 * 재료를 지운다 (B3-67, Q-V3-53 C). input은 { ingredientId }다. 한 트랜잭션이다: 중간에 실패하면 아무것도 바뀌지 않는다 (1번).
 *
 * - 그 재료를 쓰는 레시피(휴지통 포함)에서 그 줄을 빼고, 그 레시피들의 영양 값을 남은 줄로 다시 계산해 덮어쓴다 (3번, ★16).
 *   계산할 수 있는 줄이 없으면 영양 값을 그대로 둔다 (3-1번, ★17).
 * - 재료를 지우면 저장한 쿠팡 상품과 "집에 있음" 체크(모든 주)가 함께 지워진다 (외래 키 on delete cascade). 상시 재고는 재료 줄의
 *   칸이라 함께 없어진다. 기본 품목도 같다 (6번, ★4).
 * - 이 재료 하나만 든 레시피가 있으면 only_ingredient로 거절하고 아무것도 지우지 않는다 (5번, ★12).
 * - 저장된 식단 칸은 레시피를 가리키므로 그대로다. 장보기·하루 판정은 읽을 때 지금 줄·값으로 다시 센다 (3-2·4번).
 */
export async function deleteIngredient(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
): Promise<DeleteIngredientResult> {
  const id = readIngredientId(recordOf(input).ingredientId);
  if (id === null) return { ok: false, reason: "not_found" };

  return db.transaction(async (tx) => {
    await lockRecipeWrites(tx, userId);
    const row = await loadIngredient(tx, userId, id, true);
    if (row === undefined) return { ok: false, reason: "not_found" };
    const plan = planIngredientDeletion(
      id,
      await loadManagedRecipes(tx, userId, id),
    );
    if (plan.blockedBy.length > 0) {
      return { ok: false, reason: "only_ingredient", recipes: plan.blockedBy };
    }
    // 재료 줄은 재료를 지우지 못하게 막으므로(on delete restrict) 먼저 뺀다
    await tx
      .delete(recipeIngredients)
      .where(eq(recipeIngredients.ingredientId, id));
    await writeRecalculated(tx, userId, plan.recipes);
    await tx
      .delete(ingredients)
      .where(and(eq(ingredients.id, id), eq(ingredients.userId, userId)));
    return {
      ok: true,
      recalculatedCount: plan.recipes.length,
      keptCount: plan.keptRecipes.length,
    };
  });
}

/**
 * 단위 바꾸기 미리 보기 (B3-68 2번). unit은 주소의 값 그대로다(`g`·`ml`·…, 분량 없음은 `none`).
 * 아무것도 바꾸지 않는다. 단위 값이 목록에 없으면 invalid_input, 없는 재료는 not_found다.
 */
export async function getUnitChangePreview(
  userId: UserId,
  ingredientId: unknown,
  unit: unknown,
  db: Database = getDb(),
): Promise<
  | { ok: true; view: UnitChangePreview }
  | { ok: false; reason: "invalid_input" | "not_found" }
> {
  const id = readIngredientId(ingredientId);
  if (id === null) return { ok: false, reason: "not_found" };
  const to = readUnitValue(unit);
  if (to === undefined) return { ok: false, reason: "invalid_input" };
  return db.transaction(
    async (tx) => {
      const row = await loadIngredient(tx, userId, id, false);
      if (row === undefined) return { ok: false, reason: "not_found" };
      const plan = planUnitChange(
        row,
        to,
        await loadManagedRecipes(tx, userId, id),
      );
      const product = await hasCoupangProduct(tx, id);
      return {
        ok: true,
        view: {
          ingredient: headerOf(row),
          from: row.unit,
          to,
          same: plan.same,
          recipes: plan.recipes,
          keptRecipes: plan.keptRecipes,
          cleared: plan.same
            ? { nutrition: null, coupangUnitAmount: null, packSize: null }
            : {
                nutrition: nutritionWithBasis(row.unit, row.nutrition),
                coupangUnitAmount: product?.unitAmount ?? null,
                packSize: row.packSize,
              },
          hasCoupangProduct: product !== null,
          leavesFixedStaple: !plan.same && row.isFixedStaple,
        },
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

/**
 * 재료 단위를 바꾼다 (B3-68, Q-V3-54 C). input은 { ingredientId, unit }이고 unit은 단위 글자나 null(분량 없음)이다.
 * 한 트랜잭션이다: 중간에 실패하면 아무것도 바뀌지 않는다 (1번).
 *
 * - 그 재료를 쓰는 레시피 줄(휴지통 포함)의 분량을 비운다. 줄은 남는다. 바꾸기 전 분량과 단위를 줄에 남긴다 (1번, ★15).
 *   "분량 없음"으로 바꾸면 줄은 단위 없는 줄이 되고 남길 값이 없다 (3번).
 * - 재료의 영양 값(네 값과 출처)·묶음 크기·저장한 쿠팡 상품의 1개의 양을 비운다 (2번, ★5). 상품 주소·이름은 남는다.
 * - 같은 한 번에 그 레시피들의 영양 값을 다시 계산해 덮어쓴다 (2번, Q-V3-57 B). ★17 레시피는 그대로 둔다.
 * - 기본 품목(단위 없음)을 단위로 바꾸면 기본 품목에서 빠진다. 상시 재고에는 남는다 (5번, 팀 기본값).
 * - 상시 재고 여부와 "집에 있음" 체크는 그대로다.
 * - 같은 단위면 아무것도 바꾸지 않고 changed: false다 (6번).
 */
export async function changeIngredientUnit(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
): Promise<ChangeIngredientUnitResult> {
  const raw = recordOf(input);
  const id = readIngredientId(raw.ingredientId);
  if (id === null) return { ok: false, reason: "not_found" };
  // 본문의 분량 없음은 null이다. 주소에서만 쓰는 "none"은 받지 않는다
  const to = raw.unit === "none" ? undefined : readUnitValue(raw.unit);
  if (to === undefined) return { ok: false, reason: "invalid_input" };

  return db.transaction(async (tx) => {
    await lockRecipeWrites(tx, userId);
    const row = await loadIngredient(tx, userId, id, true);
    if (row === undefined) return { ok: false, reason: "not_found" };
    const plan = planUnitChange(
      row,
      to,
      await loadManagedRecipes(tx, userId, id),
    );
    if (plan.same) {
      return {
        ok: true,
        changed: false,
        unit: to,
        recipeCount: 0,
        recalculatedCount: 0,
        keptCount: 0,
      };
    }
    await tx
      .update(ingredients)
      .set({
        unit: to,
        nutritionKcal: null,
        nutritionProteinG: null,
        nutritionCarbG: null,
        nutritionFatG: null,
        nutritionSource: null,
        packSize: null,
        // 기본 품목은 단위가 없어야 하므로(ingredients_fixed_staple_check) 단위가 생기면 기본 품목이 아니다
        isFixedStaple: false,
      })
      .where(and(eq(ingredients.id, id), eq(ingredients.userId, userId)));
    await tx
      .update(ingredientCoupangProducts)
      .set({ unitAmount: null, updatedAt: sql`now()` })
      .where(
        and(
          eq(ingredientCoupangProducts.ingredientId, id),
          isNotNull(ingredientCoupangProducts.unitAmount),
        ),
      );
    for (const line of plan.lines) {
      await tx
        .update(recipeIngredients)
        .set({
          amount: null,
          previousAmount: line.previous?.amount ?? null,
          previousUnit: line.previous?.unit ?? null,
        })
        .where(
          and(
            eq(recipeIngredients.recipeId, line.recipeId),
            eq(recipeIngredients.ingredientId, id),
          ),
        );
    }
    await writeRecalculated(tx, userId, plan.recipes);
    return {
      ok: true,
      changed: true,
      unit: to,
      recipeCount: plan.lines.length,
      recalculatedCount: plan.recipes.length,
      keptCount: plan.keptRecipes.length,
    };
  });
}
