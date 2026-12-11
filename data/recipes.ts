import { targetRangeWarningsOf } from "../domain/meal-target-range.ts";
import "server-only";

/**
 * 레시피 풀의 읽기와 쓰기 (B-18). 서버 전용이다.
 *
 * - 읽기: getRecipeListView(목록), getRecipeFormIngredients(추가 폼의 재료 선택 칸), getRecipeEditView(수정 폼·레시피 보기),
 *   휴지통은 data/recipe-trash.ts (v3 B3-21·B3-22).
 * - 쓰기: addRecipe(추가), updateRecipe(수정), setRecipeActive(비활성화·다시 활성화). 숨기기·완전 삭제는 data/recipe-trash.ts.
 * - 숨긴 레시피(휴지통, B3-21)는 목록에 없고 고칠 수 없다(in_trash). 한 개 읽기는 된다(레시피 보기 화면이 숨긴 레시피 칸에서도 열린다).
 * - 쓰기 하나가 트랜잭션 하나다 (R7). 레시피, 재료 연결, 새 재료, 고친 쿠팡 검색어가 전부 저장되거나 전부 저장되지 않는다.
 * - 규칙에 따른 거절은 값으로 돌려준다. 예외는 DB 연결 실패 같은 예상 못 한 오류뿐이다 (V5).
 * - 저장된 식단은 레시피의 id만 가리킨다. 그래서 수정한 칼로리·재료는 저장된 식단의 하루 합계와 장보기에 그대로 반영되고,
 *   비활성화한 레시피도 저장된 식단에는 남는다 (S5). 새 생성과 교체 후보는 활성 레시피만 쓴다 (domain/).
 * - 테스트는 마지막 인자로 메모리 DB를 넘긴다. 앱에서는 생략한다.
 * - 사용자별 (v3 B3-10): 모든 함수의 첫 인자는 요청의 주인(userId)이다. 레시피·재료는 user_id로, 레시피 재료 줄은 레시피를 거쳐 거른다.
 *   다른 사람의 레시피·재료 번호는 "없음"과 같다 (not_found, 재료 줄은 unknown_ingredient). 다른 사람의 것이 있다는 사실이 응답에 드러나지 않는다.
 */
import { and, asc, eq, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import {
  ingredients,
  recipeIdempotencyKeys,
  recipeIngredients,
  recipes,
} from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import { IDEMPOTENCY_KEY_TTL_HOURS } from "../domain/idempotency-key.ts";
import { isBlankAmountLine } from "../domain/ingredient-manage.ts";
import type { IngredientNutrition } from "../domain/ingredient-nutrition.ts";
import {
  type AddRecipeResult,
  type KnownIngredient,
  type ParsedRecipe,
  parseNutritionEstimateInput,
  parseRecipeInput,
  resolveUpdateMeals,
  type SetRecipeActiveResult,
  type UpdateRecipeResult,
} from "../domain/recipe-input.ts";
import {
  type EstimateRecipeNutritionResult,
  estimateRecipeNutrition,
} from "../domain/recipe-nutrition.ts";
import {
  buildRecipeFormIngredients,
  buildRecipeListView,
  type RecipeDetailLine,
  type RecipeEditView,
  type RecipeFormIngredient,
  type RecipeListView,
  type RecipeRow,
  toRecipeListItem,
} from "../domain/recipe-pool-view.ts";
import {
  clearLeftoversOfRecipe,
  countLeftoversOfRecipe,
  lockPlanWrites,
  userLockKeyOf,
} from "./week-store.ts";

/**
 * 레시피 쓰기를 한 줄로 세우는 잠금의 첫 번호. 뜻이 있는 숫자가 아니라 이 용도로 정해 둔 값이다
 * (식단 쓰기의 7001과 겹치지 않게 했다. data/week-store.ts). 둘째 번호는 사용자다 (v3 B3-10).
 * 새 재료 이름이 겹치는지 확인하고 넣는 사이에 같은 사람의 다른 요청이 같은 이름을 넣지 못하게 한다.
 * 재료 이름은 사람마다 고유하므로(C 뒤 (user_id, name)) 다른 사람의 쓰기는 기다리지 않는다.
 */
const RECIPE_WRITE_LOCK = 7002;

/** 레시피 쓰기 잠금. 재료 지우기·단위 바꾸기(data/ingredient-manage.ts)도 레시피 줄과 영양 값을 바꾸므로 같은 잠금을 잡는다. */
export async function lockRecipeWrites(
  tx: Database,
  userId: UserId,
): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(${RECIPE_WRITE_LOCK}::int4, ${userLockKeyOf(userId)}::int4)`,
  );
}

/** 양의 정수나 그런 글자("12")를 id로 읽는다. 아니면 null. 휴지통(data/recipe-trash.ts)도 쓴다. */
export function readRecipeId(value: unknown): number | null {
  const number = typeof value === "string" ? Number(value.trim()) : value;
  if (
    typeof number !== "number" ||
    !Number.isSafeInteger(number) ||
    number <= 0
  ) {
    return null;
  }
  return number;
}

const recipeColumns = {
  id: recipes.id,
  name: recipes.name,
  meal: recipes.meal,
  mainProtein: recipes.mainProtein,
  kcal: recipes.kcal,
  proteinG: recipes.proteinG,
  carbG: recipes.carbG,
  fatG: recipes.fatG,
  carbFatEstimated: recipes.carbFatEstimated,
  isActive: recipes.isActive,
  twoMeals: recipes.twoMeals,
};

async function loadFormIngredients(
  tx: Database,
  userId: UserId,
): Promise<RecipeFormIngredient[]> {
  const rows = await tx
    .select({
      id: ingredients.id,
      name: ingredients.name,
      category: ingredients.category,
      unit: ingredients.unit,
      isStaple: ingredients.isStaple,
      coupangQuery: ingredients.coupangQuery,
      kcal: ingredients.nutritionKcal,
      proteinG: ingredients.nutritionProteinG,
      carbG: ingredients.nutritionCarbG,
      fatG: ingredients.nutritionFatG,
      nutritionSource: ingredients.nutritionSource,
    })
    .from(ingredients)
    .where(eq(ingredients.userId, userId));
  return buildRecipeFormIngredients(rows.map(withNutrition));
}

/** DB의 영양 네 칸을 하나로 묶는다. 네 칸은 다 있거나 다 없다 (DB 검사). 재료 관리(data/ingredient-manage.ts)도 쓴다. */
export function withNutrition<
  Row extends {
    kcal: number | null;
    proteinG: number | null;
    carbG: number | null;
    fatG: number | null;
  },
>(
  row: Row,
): Omit<Row, "kcal" | "proteinG" | "carbG" | "fatG"> & {
  nutrition: IngredientNutrition | null;
} {
  const { kcal, proteinG, carbG, fatG, ...rest } = row;
  return {
    ...rest,
    nutrition:
      kcal === null || proteinG === null || carbG === null || fatG === null
        ? null
        : { kcal, proteinG, carbG, fatG },
  };
}

/**
 * 그 사람의 재료. 레시피 입력의 기존 재료 줄은 이 목록에 있는 id만 받는다(parseRecipeInput).
 * 그래서 다른 사람의 재료 번호를 넣은 줄은 없는 재료와 같은 거절이다 (B3-10 3번).
 */
async function loadKnownIngredients(
  tx: Database,
  userId: UserId,
): Promise<KnownIngredient[]> {
  return tx
    .select({
      id: ingredients.id,
      name: ingredients.name,
      unit: ingredients.unit,
    })
    .from(ingredients)
    .where(eq(ingredients.userId, userId));
}

/**
 * 분량 빈 줄이 있는 그 사람의 레시피 id (v3 묶음 바 B3-72 8번): 단위가 있는 재료인데 줄의 분량이 비어 있다.
 * 재료 단위를 바꾸면 생긴다(data/ingredient-manage.ts). 레시피 목록·휴지통의 표시에 쓴다.
 */
export async function loadBlankAmountRecipeIds(
  tx: Database,
  userId: UserId,
): Promise<Set<number>> {
  const rows = await tx
    .selectDistinct({ recipeId: recipeIngredients.recipeId })
    .from(recipeIngredients)
    .innerJoin(recipes, eq(recipes.id, recipeIngredients.recipeId))
    .innerJoin(ingredients, eq(ingredients.id, recipeIngredients.ingredientId))
    .where(
      and(
        eq(recipes.userId, userId),
        isNull(recipeIngredients.amount),
        isNotNull(ingredients.unit),
      ),
    );
  return new Set(rows.map((row) => row.recipeId));
}

/**
 * 레시피 목록. 옛 묶음 3개(점심, 저녁, 간식, 묶음 안은 만든 순서)와 새 묶음 2개(점심·저녁, 간식, 이름 가나다순, B3-23)가 함께 온다.
 * 비활성 레시피도 들어 있다. 숨긴 레시피(휴지통)는 없다 (B3-21).
 */
export async function getRecipeListView(
  userId: UserId,
  db: Database = getDb(),
): Promise<RecipeListView> {
  return db.transaction(
    async (tx) => {
      const rows = await tx
        .select(recipeColumns)
        .from(recipes)
        .where(and(eq(recipes.userId, userId), isNull(recipes.hiddenAt)))
        // 만든 순서. 시드 19개는 한 트랜잭션에서 들어가 created_at이 같으므로 id로 가린다.
        .orderBy(asc(recipes.createdAt), asc(recipes.id));
      const blank = await loadBlankAmountRecipeIds(tx, userId);
      // 분량 빈 줄이 있는 레시피만 hasBlankAmount: true를 단다 (B3-72 8번). 없으면 칸이 없다.
      const withBlank: RecipeRow[] = rows.map((row) =>
        blank.has(row.id) ? { ...row, hasBlankAmount: true } : row,
      );
      return buildRecipeListView(withBlank);
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

/** 추가 폼의 재료 선택 칸에 넣을 재료 전부. 이름 가나다순이고 재료마다 분량을 정하지 않는 품목인지가 온다 (B-18 11번). */
export async function getRecipeFormIngredients(
  userId: UserId,
  db: Database = getDb(),
): Promise<RecipeFormIngredient[]> {
  return loadFormIngredients(db, userId);
}

/**
 * 수정 폼에 채울 레시피와 재료 선택 칸. 그런 레시피가 없으면 null이다 (docs/design.md 4.5의 "레시피를 찾을 수 없습니다").
 * recipeId는 주소의 글자("12")를 그대로 넘겨도 된다. 양의 정수가 아니면 null이다.
 * 숨긴 레시피도 읽힌다(레시피 보기 화면, B3-21 6번). recipe.hiddenAt이 숨긴 시각이고, 숨기지 않았으면 null이다.
 */
export async function getRecipeEditView(
  userId: UserId,
  recipeId: unknown,
  db: Database = getDb(),
): Promise<RecipeEditView | null> {
  const id = readRecipeId(recipeId);
  if (id === null) return null;

  return db.transaction(
    async (tx) => {
      const [row] = await tx
        .select({
          ...recipeColumns,
          steps: recipes.steps,
          hiddenAt: recipes.hiddenAt,
        })
        .from(recipes)
        .where(and(eq(recipes.id, id), eq(recipes.userId, userId)));
      if (row === undefined) return null;
      const detail = toRecipeListItem({
        ...row,
        hiddenAt: row.hiddenAt?.toISOString() ?? null,
      });
      const lineRows = await tx
        .select({
          ingredientId: recipeIngredients.ingredientId,
          amount: recipeIngredients.amount,
          previousAmount: recipeIngredients.previousAmount,
          previousUnit: recipeIngredients.previousUnit,
          unit: ingredients.unit,
        })
        .from(recipeIngredients)
        .innerJoin(
          ingredients,
          eq(ingredients.id, recipeIngredients.ingredientId),
        )
        .where(eq(recipeIngredients.recipeId, id))
        .orderBy(asc(recipeIngredients.ingredientId));
      // 분량 빈 줄(B3-72 8번)만 amountBlank: true와 바꾸기 전 분량(★15, 있으면)을 단다. 다른 줄은 전과 같은 모양이다.
      const lines: RecipeDetailLine[] = lineRows.map(
        ({ ingredientId, amount, previousAmount, previousUnit, unit }) => {
          if (!isBlankAmountLine(unit, amount)) return { ingredientId, amount };
          return {
            ingredientId,
            amount,
            amountBlank: true,
            ...(previousAmount === null || previousUnit === null
              ? {}
              : {
                  previousAmount: {
                    amount: previousAmount,
                    unit: previousUnit,
                  },
                }),
          };
        },
      );
      const hasBlankAmount = lines.some((line) => line.amountBlank === true);
      return {
        recipe: {
          ...detail,
          ...(hasBlankAmount ? { hasBlankAmount: true } : {}),
          lines,
          leftoverCellCount: await countLeftoversOfRecipe(tx, userId, id),
        },
        ingredients: await loadFormIngredients(tx, userId),
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

/**
 * 재료 줄을 저장한다: 새 재료를 만들고, 고친 쿠팡 검색어를 저장하고, 레시피의 재료 연결을 줄 그대로 바꾼다.
 * 새 재료는 구매 묶음이 없다 (필요량 그대로 산다). 단위가 있는 새 재료는 상시 재고가 아니고, 분량 없는 새 재료(단위 "분량 없음",
 * v3 B3-29)는 상시 재고로 만든다(기본 품목은 아니라 뺄 수 있다). 기존 재료 줄은 상시 재고 여부를 바꾸지 않는다 (B3-29 7번).
 */
async function saveLines(
  tx: Database,
  owner: UserId,
  recipeId: number,
  parsed: ParsedRecipe,
): Promise<void> {
  const links: {
    recipeId: number;
    ingredientId: number;
    amount: number | null;
  }[] = [];
  for (const line of parsed.lines) {
    if (line.kind === "new") {
      const [created] = await tx
        .insert(ingredients)
        .values({
          // 새 재료는 레시피 주인의 것이다 (식단·장보기가 주인으로 거른다)
          userId: owner,
          name: line.name,
          category: line.category,
          unit: line.unit,
          isStaple: line.unit === null,
          coupangQuery: line.coupangQuery,
          packSize: null,
          // 영양 값은 새 재료를 만들 때만 저장한다 (B2-26, Q58 B)
          nutritionKcal: line.nutrition?.kcal ?? null,
          nutritionProteinG: line.nutrition?.proteinG ?? null,
          nutritionCarbG: line.nutrition?.carbG ?? null,
          nutritionFatG: line.nutrition?.fatG ?? null,
          nutritionSource:
            line.nutrition === null ? null : line.nutritionSource,
        })
        .returning({ id: ingredients.id });
      if (created === undefined) throw new Error("새 재료를 넣지 못했다");
      links.push({ recipeId, ingredientId: created.id, amount: line.amount });
      continue;
    }
    if (line.coupangQuery !== null) {
      // 기존 재료 줄은 parseRecipeInput이 그 사람의 재료만 받았다. 고치는 조건에도 주인을 한 번 더 건다.
      await tx
        .update(ingredients)
        .set({ coupangQuery: line.coupangQuery })
        .where(
          and(
            eq(ingredients.id, line.ingredientId),
            eq(ingredients.userId, owner),
          ),
        );
    }
    links.push({
      recipeId,
      ingredientId: line.ingredientId,
      amount: line.amount,
    });
  }

  await tx
    .delete(recipeIngredients)
    .where(eq(recipeIngredients.recipeId, recipeId));
  await tx.insert(recipeIngredients).values(links);
}

/**
 * 레시피를 추가한다. 새 레시피는 활성이다 (B-18 1번).
 * 입력이 잘못되면 아무것도 저장하지 않고 항목별·재료 줄별 오류 코드를 돌려준다 (2·12번).
 * 재료 줄에서 새 재료를 만들거나(6번) 기존 재료의 쿠팡 검색어를 고칠 수 있다(7번).
 * 새 레시피·새 재료·중복 방지 키는 userId의 것으로 저장한다. 중복 방지 키는 사람마다다:
 * 다른 사람이 같은 키를 보냈어도 새 요청으로 다룬다 (B3-10 5번, 표의 기본 키 (user_id, key)).
 */
export async function addRecipe(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
  options: { idempotencyKey?: string | null } = {},
): Promise<AddRecipeResult> {
  const key = options.idempotencyKey ?? null;
  return db.transaction(async (tx) => {
    await lockRecipeWrites(tx, userId);
    if (key !== null) {
      // 같은 키로 이미 만들었으면 새로 만들지 않고 그 결과를 돌려준다 (앱의 다시 저장, api-v2 5.3)
      await tx
        .delete(recipeIdempotencyKeys)
        .where(
          lt(
            recipeIdempotencyKeys.createdAt,
            sql`now() - interval '${sql.raw(String(IDEMPOTENCY_KEY_TTL_HOURS))} hours'`,
          ),
        );
      const [seen] = await tx
        .select({ recipeId: recipeIdempotencyKeys.recipeId })
        .from(recipeIdempotencyKeys)
        .where(
          and(
            eq(recipeIdempotencyKeys.userId, userId),
            eq(recipeIdempotencyKeys.key, key),
          ),
        );
      if (seen !== undefined) {
        // 처음 결과와 같게: 저장된 레시피로 경고를 다시 낸다 (그사이 고치지 않았으면 처음과 같다)
        const [saved] = await tx
          .select({
            meal: recipes.meal,
            twoMeals: recipes.twoMeals,
            kcal: recipes.kcal,
            proteinG: recipes.proteinG,
          })
          .from(recipes)
          .where(
            and(eq(recipes.id, seen.recipeId), eq(recipes.userId, userId)),
          );
        return {
          ok: true,
          recipeId: seen.recipeId,
          warnings: saved === undefined ? [] : targetRangeWarningsOf(saved),
        };
      }
    }
    const parsed = parseRecipeInput(
      input,
      await loadKnownIngredients(tx, userId),
    );
    if (!parsed.ok) {
      return {
        ok: false,
        reason: "invalid_input",
        errors: parsed.errors,
        lineErrors: parsed.lineErrors,
        carbFatErrors: parsed.carbFatErrors,
        lineNutritionErrors: parsed.lineNutritionErrors,
        stepsErrors: parsed.stepsErrors,
        mealsErrors: parsed.mealsErrors,
      };
    }

    const { recipe } = parsed;
    const [created] = await tx
      .insert(recipes)
      .values({
        userId,
        name: recipe.name,
        meal: recipe.meal,
        twoMeals: recipe.twoMeals ?? false,
        mainProtein: recipe.mainProtein,
        kcal: recipe.kcal,
        proteinG: recipe.proteinG,
        // 탄수·지방을 보내지 않은 추가는 값 없음이다 (B2-10)
        carbG: recipe.carbG ?? null,
        fatG: recipe.fatG ?? null,
        // 만드는 법을 보내지 않은 추가는 없음이다 (B-5)
        steps: recipe.steps ?? null,
      })
      .returning({ id: recipes.id });
    if (created === undefined) throw new Error("레시피를 넣지 못했다");
    await saveLines(tx, userId, created.id, recipe);
    if (key !== null) {
      await tx
        .insert(recipeIdempotencyKeys)
        .values({ key, recipeId: created.id, userId });
    }
    // 목표 범위 밖이어도 저장한다. 경고만 함께 준다 (B-3, B2-40)
    return {
      ok: true,
      recipeId: created.id,
      warnings: targetRangeWarningsOf({
        ...recipe,
        twoMeals: recipe.twoMeals ?? false,
      }),
    };
  });
}

/**
 * 레시피를 수정한다. input은 addRecipe의 입력에 recipeId를 더한 것이다.
 *
 * - 끼니 (v3 B3-23): 점심·저녁 사이(점심만 ↔ 저녁만 ↔ 둘 다)는 meals로 바꿀 수 있다. 간식 ↔ 점심·저녁은 slot_locked다 (L2).
 *   끼니를 줄여도 이미 들어간 식단 칸은 그대로다 (식단은 레시피 id를 가리킨다). 다음 생성·교체부터 바뀐 끼니로 고른다.
 *   meals를 생략하면 지금 끼니다. 옛 slot만 보낸 요청(옛 앱 빌드)은 domain/recipe-input.ts resolveUpdateMeals.
 * - 재료 연결은 보낸 줄 그대로 바뀐다 (보내지 않은 재료는 빠진다).
 * - 활성 여부는 이 함수가 바꾸지 않는다 (setRecipeActive).
 * - 저장된 식단은 레시피를 id로 가리키므로 고친 값이 그 식단의 하루 합계와 장보기에도 반영된다 (3번, S5).
 * - 거절되면 아무것도 바뀌지 않는다.
 */
/** 수정 입력이 저장된 탄수·지방 값을 바꾸는가. 보내지 않은 항목(undefined)은 바꾸지 않는 것이다. */
function changesCarbFat(
  recipe: { carbG: number | null | undefined; fatG: number | null | undefined },
  stored: { carbG: number | null; fatG: number | null },
): boolean {
  return (
    (recipe.carbG !== undefined && recipe.carbG !== stored.carbG) ||
    (recipe.fatG !== undefined && recipe.fatG !== stored.fatG)
  );
}

export async function updateRecipe(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
): Promise<UpdateRecipeResult> {
  const raw =
    typeof input === "object" && input !== null
      ? (input as Record<string, unknown>)
      : {};
  const recipeId = readRecipeId(raw.recipeId);
  if (recipeId === null) return { ok: false, reason: "not_found" };

  return db.transaction(async (tx) => {
    await lockRecipeWrites(tx, userId);
    const [stored] = await tx
      .select({
        id: recipes.id,
        meal: recipes.meal,
        twoMeals: recipes.twoMeals,
        carbG: recipes.carbG,
        fatG: recipes.fatG,
        hiddenAt: recipes.hiddenAt,
      })
      .from(recipes)
      .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId)))
      .for("update");
    if (stored === undefined) return { ok: false, reason: "not_found" };
    // 휴지통의 레시피는 되살린 뒤에 고친다 (B3-21, 화면 명세(v3) 36.0·42.3)
    if (stored.hiddenAt !== null) return { ok: false, reason: "in_trash" };
    const meals = resolveUpdateMeals(raw, stored.meal);
    if (!meals.ok) return { ok: false, reason: "slot_locked" };

    const parsed = parseRecipeInput(
      { ...raw, meals: meals.meals, slot: undefined },
      await loadKnownIngredients(tx, userId),
    );
    if (!parsed.ok) {
      return {
        ok: false,
        reason: "invalid_input",
        errors: parsed.errors,
        lineErrors: parsed.lineErrors,
        carbFatErrors: parsed.carbFatErrors,
        lineNutritionErrors: parsed.lineNutritionErrors,
        stepsErrors: parsed.stepsErrors,
        mealsErrors: parsed.mealsErrors,
      };
    }

    const { recipe } = parsed;
    await tx
      .update(recipes)
      .set({
        name: recipe.name,
        meal: recipe.meal,
        ...(recipe.twoMeals === undefined ? {} : { twoMeals: recipe.twoMeals }),
        mainProtein: recipe.mainProtein,
        kcal: recipe.kcal,
        proteinG: recipe.proteinG,
        // 보내지 않은 탄수·지방은 지금 값 그대로 둔다. v1 웹 레시피 폼은 이 항목을 보내지 않는다 (B2-10 2번)
        ...(recipe.carbG === undefined ? {} : { carbG: recipe.carbG }),
        ...(recipe.fatG === undefined ? {} : { fatG: recipe.fatG }),
        // 보내지 않은 만드는 법은 지금 값 그대로 (B-5, 웹 폼은 보내지 않는다)
        ...(recipe.steps === undefined ? {} : { steps: recipe.steps }),
        // 값을 고쳤으면 더는 추정치가 아니다 (B2-11). 같은 값을 그대로 보낸 저장은 표시를 그대로 둔다.
        ...(changesCarbFat(recipe, stored) ? { carbFatEstimated: false } : {}),
      })
      .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId)));
    await saveLines(tx, userId, recipeId, recipe);
    if (stored.twoMeals && recipe.twoMeals === false) {
      // 두 끼 표시를 끄면 남은 끼니 칸은 보통 칸이 된다 (B3-25 5번, 팀 기본값)
      await lockPlanWrites(tx, userId);
      await clearLeftoversOfRecipe(tx, userId, recipeId);
    }
    return {
      ok: true,
      recipeId,
      warnings: targetRangeWarningsOf({
        ...recipe,
        twoMeals: recipe.twoMeals ?? stored.twoMeals,
      }),
    };
  });
}

/**
 * 비활성화(isActive: false)나 다시 활성화(true)를 저장한다. input은 { recipeId, isActive }다.
 * 폼의 다른 입력은 저장하지 않는다 (docs/design.md 4.5).
 * 비활성 레시피는 새 생성과 교체 후보에서 빠지고, 저장된 식단에는 그대로 남는다 (4·5번, S5).
 * 같은 값으로 다시 불러도 ok다. 휴지통의 레시피는 in_trash로 거절하고 바꾸지 않는다 (B3-21).
 */
export async function setRecipeActive(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
): Promise<SetRecipeActiveResult> {
  const raw =
    typeof input === "object" && input !== null
      ? (input as Record<string, unknown>)
      : {};
  const recipeId = readRecipeId(raw.recipeId);
  if (recipeId === null) return { ok: false, reason: "not_found" };
  if (typeof raw.isActive !== "boolean") {
    return { ok: false, reason: "invalid_input" };
  }
  const isActive = raw.isActive;

  return db.transaction(async (tx) => {
    const [stored] = await tx
      .select({ hiddenAt: recipes.hiddenAt })
      .from(recipes)
      .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId)))
      .for("update");
    if (stored === undefined) return { ok: false, reason: "not_found" };
    if (stored.hiddenAt !== null) return { ok: false, reason: "in_trash" };
    await tx
      .update(recipes)
      .set({ isActive })
      .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId)));
    return { ok: true, isActive };
  });
}

/**
 * 재료로 계산 (B2-27). input은 { ingredients: RecipeLineInput[] }로, 레시피 폼의 재료 줄 그대로다.
 * 기존 재료는 DB의 영양 값을, 아직 저장하지 않은 새 재료는 줄에 넣은 영양 값을 쓴다 (4번).
 * 레시피와 재료에 아무것도 저장하지 않는다 (5번). 읽기만 하므로 트랜잭션 하나에서 읽는다.
 */
export async function estimateRecipeFormNutrition(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
): Promise<EstimateRecipeNutritionResult> {
  const rows = await db
    .select({
      id: ingredients.id,
      name: ingredients.name,
      unit: ingredients.unit,
      kcal: ingredients.nutritionKcal,
      proteinG: ingredients.nutritionProteinG,
      carbG: ingredients.nutritionCarbG,
      fatG: ingredients.nutritionFatG,
    })
    .from(ingredients)
    .where(eq(ingredients.userId, userId));
  const parsed = parseNutritionEstimateInput(input, rows.map(withNutrition));
  if (!parsed.ok) {
    return {
      ok: false,
      reason: "invalid_input",
      lineErrors: parsed.lineErrors,
      lineNutritionErrors: parsed.lineNutritionErrors,
    };
  }
  return { ok: true, estimate: estimateRecipeNutrition(parsed.lines) };
}
