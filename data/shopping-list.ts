import "server-only";

/**
 * 장보기 화면의 읽기와 쓰기 (B-16, B-17). 서버 전용이다.
 *
 * - 읽기: getShoppingListViewForApp. 합산, 구매량, 쿠팡 링크, 합산 내역, 저장된 "집에 있음" 체크, 과거 주 여부가 한 번에 온다.
 * - 쓰기: saveShoppingCheck. "집에 있음" 체크와 해제를 저장한다. 과거 주는 거절한다 (L4).
 * - 테스트는 db에 메모리 DB를, overrides에 오늘을 넘긴다. 앱에서는 둘 다 생략한다.
 * - 첫 인자는 요청의 주인이다 (v3 B3-09). 식단·재료·레시피는 주인 칸으로, 체크(shopping_checks)는 식단을 거쳐,
 *   레시피 재료 줄은 레시피를 거쳐, 저장한 쿠팡 상품은 재료를 거쳐 거른다.
 */
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import {
  ingredientCoupangProducts,
  ingredients,
  recipeIngredients,
  recipes,
  shoppingChecks,
  weeklyPlans,
} from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import { isWeekStart } from "../domain/date.ts";
import type {
  SaveShoppingCheckInput,
  SaveShoppingCheckResult,
} from "../domain/shopping-check.ts";
import type { RecipeIngredientAmount } from "../domain/shopping-list.ts";
import {
  buildShoppingListView,
  type ShoppingListView,
  type ShoppingViewIngredient,
} from "../domain/shopping-list-view.ts";
import { weekPeriodOf } from "../domain/week-period.ts";
import { getToday } from "./today.ts";
import { loadRecipePool, loadSavedWeek } from "./week-store.ts";

/** 테스트에서만 넘기는 값. */
export type ShoppingListOverrides = {
  /** 오늘 (YYYY-MM-DD). 생략하면 서버의 오늘이다. */
  today?: string;
};

/**
 * 그 사용자의 재료 전부와 저장해 둔 쿠팡 상품 (B2-23). id순(시드 순서)이 장보기 묶음 안 품목의 순서다. data/assistant/도 쓴다.
 */
export async function loadShoppingIngredients(
  tx: Database,
  userId: UserId,
): Promise<ShoppingViewIngredient[]> {
  const rows = await tx
    .select({
      id: ingredients.id,
      name: ingredients.name,
      category: ingredients.category,
      unit: ingredients.unit,
      isStaple: ingredients.isStaple,
      coupangQuery: ingredients.coupangQuery,
      packSize: ingredients.packSize,
      productUrl: ingredientCoupangProducts.url,
      productUnitAmount: ingredientCoupangProducts.unitAmount,
      productName: ingredientCoupangProducts.productName,
    })
    .from(ingredients)
    .leftJoin(
      ingredientCoupangProducts,
      eq(ingredientCoupangProducts.ingredientId, ingredients.id),
    )
    .where(eq(ingredients.userId, userId))
    .orderBy(asc(ingredients.id));
  return rows.map(
    ({ productUrl, productUnitAmount, productName, ...ingredient }) => ({
      ...ingredient,
      coupangProduct:
        productUrl === null
          ? null
          : { url: productUrl, unitAmount: productUnitAmount, productName },
    }),
  );
}

/** 그 사용자의 레시피 재료 줄. 레시피를 거쳐 거른다. */
export async function loadRecipeIngredients(
  tx: Database,
  userId: UserId,
): Promise<RecipeIngredientAmount[]> {
  return tx
    .select({
      recipeId: recipeIngredients.recipeId,
      ingredientId: recipeIngredients.ingredientId,
      amount: recipeIngredients.amount,
    })
    .from(recipeIngredients)
    .innerJoin(recipes, eq(recipes.id, recipeIngredients.recipeId))
    .where(eq(recipes.userId, userId));
}

/** 그 식단에서 "집에 있음"으로 체크된 재료의 id. planId는 그 사용자의 loadSavedWeek로 얻은 값이다. */
export async function loadCheckedIngredientIds(
  tx: Database,
  planId: number,
): Promise<number[]> {
  const rows = await tx
    .select({ ingredientId: shoppingChecks.ingredientId })
    .from(shoppingChecks)
    .where(
      and(
        eq(shoppingChecks.planId, planId),
        eq(shoppingChecks.haveAtHome, true),
      ),
    );
  return rows.map((row) => row.ingredientId);
}

/**
 * 한 주의 장보기 목록을 불러온다. 앱용 API(GET /api/weeks/{weekStart}/shopping-list)와 쿠팡 확장이 쓴다 (B2-25).
 * g 단위 일반 품목의 쿠팡 검색어에 판매 단계 무게("500g")가 붙는다 (domain/coupang-weight.ts).
 * 확정된 식단이 없는 주(식단이 없거나 초안뿐)는 오류가 아니라 list가 null인 결과다.
 * weekStart는 월요일이어야 한다. 월요일이 아니면 넘긴 쪽의 실수이므로 오류를 던진다.
 * 무게를 붙이지 않던 웹 장보기 화면용 getShoppingListView는 웹 화면과 함께 걷어냈다 (B2-24, Q48).
 */
export async function getShoppingListViewForApp(
  userId: UserId,
  weekStart: string,
  db: Database = getDb(),
  overrides: ShoppingListOverrides = {},
): Promise<ShoppingListView> {
  if (!isWeekStart(weekStart)) {
    throw new Error(`주의 시작은 월요일 날짜여야 한다: "${weekStart}"`);
  }
  const today = overrides.today ?? (await getToday());

  // 질의 여러 개가 같은 순간의 DB를 보게 한다. 읽는 사이에 식단이나 체크가 바뀌어도 섞인 결과가 나오지 않는다.
  return db.transaction(
    async (tx) => {
      const saved = await loadSavedWeek(tx, userId, weekStart);
      return buildShoppingListView({
        weekStart,
        today,
        saved,
        ingredients: await loadShoppingIngredients(tx, userId),
        recipeIngredients: await loadRecipeIngredients(tx, userId),
        recipes: await loadRecipePool(tx, userId),
        checkedIngredientIds:
          saved === null
            ? []
            : await loadCheckedIngredientIds(tx, saved.planId),
      });
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

function readCheckInput(input: unknown): SaveShoppingCheckInput | null {
  if (typeof input !== "object" || input === null) return null;
  const { weekStart, ingredientId, haveAtHome } = input as Record<
    string,
    unknown
  >;
  if (!isWeekStart(weekStart)) return null;
  if (typeof ingredientId !== "number" || !Number.isSafeInteger(ingredientId))
    return null;
  if (ingredientId <= 0) return null;
  if (typeof haveAtHome !== "boolean") return null;
  return { weekStart, ingredientId, haveAtHome };
}

/**
 * "집에 있음" 체크(haveAtHome: true)나 해제(false)를 저장한다 (B-17). input은 { weekStart, ingredientId, haveAtHome }다.
 *
 * - 체크는 식단(주)마다 따로다. 같은 재료를 다른 주에서 체크해도 서로 영향이 없다 (3번).
 * - 상시 재고 품목도 일반 품목과 같은 방식으로 저장한다 (4번).
 * - 과거 주는 저장하지 않고 past_week로 거절한다. 저장돼 있던 체크는 그대로다 (6번, L4). 이번 주와 미래 주는 저장한다.
 * - 확정된 식단이 없는 주(목록이 없는 주)는 no_confirmed_plan으로 거절한다.
 * - 그 주의 목록에 지금 없는 재료(외식 표시로 빠진 재료 등)여도 재료가 있으면 저장한다.
 *   목록은 식단에 있는 품목만 보이므로 화면에 나타나지 않고, 그 재료가 다시 식단에 들어오면 체크된 채로 보인다.
 * - 같은 값으로 다시 부르면 달라지는 것 없이 ok다.
 * - 다른 사용자의 재료 번호는 없는 재료와 같은 unknown_ingredient다 (B3-09 3번).
 * - DB 오류는 예외로 던진다. 서버 액션이 잡아 unexpected로 바꾼다 (docs/archive/api.md 6장, V5).
 */
export async function saveShoppingCheck(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
  overrides: ShoppingListOverrides = {},
): Promise<SaveShoppingCheckResult> {
  const checkInput = readCheckInput(input);
  if (checkInput === null) return { ok: false, reason: "invalid_input" };
  const { weekStart, ingredientId, haveAtHome } = checkInput;

  const today = overrides.today ?? (await getToday());
  if (weekPeriodOf(weekStart, today) === "past") {
    return { ok: false, reason: "past_week" };
  }

  return db.transaction(async (tx) => {
    const [plan] = await tx
      .select({ id: weeklyPlans.id })
      .from(weeklyPlans)
      .where(
        and(
          eq(weeklyPlans.userId, userId),
          eq(weeklyPlans.weekStart, weekStart),
          eq(weeklyPlans.status, "confirmed"),
        ),
      )
      // 확인과 저장 사이에 식단이 지워지거나 바뀌지 않게 그 줄을 잡아 둔다.
      .for("share");
    if (plan === undefined) return { ok: false, reason: "no_confirmed_plan" };

    const [ingredient] = await tx
      .select({ id: ingredients.id })
      .from(ingredients)
      .where(
        and(eq(ingredients.id, ingredientId), eq(ingredients.userId, userId)),
      )
      .for("share");
    if (ingredient === undefined) {
      return { ok: false, reason: "unknown_ingredient" };
    }

    await tx
      .insert(shoppingChecks)
      .values({ planId: plan.id, ingredientId, haveAtHome })
      .onConflictDoUpdate({
        target: [shoppingChecks.planId, shoppingChecks.ingredientId],
        set: { haveAtHome },
      });
    return { ok: true };
  });
}
