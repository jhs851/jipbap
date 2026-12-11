import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DaySpec } from "../db/testing/insert-week-plan.ts";
import { insertWeekPlan } from "../db/testing/insert-week-plan.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../db/testing/test-database.ts";
import type { UserId } from "../domain/account.ts";
import { fillQuantityOf } from "../domain/coupang-product.ts";
import type { Weekday } from "../domain/settings.ts";
import type { ShoppingItemView } from "../domain/shopping-list-view.ts";
import { runAssistantReadTool } from "./assistant/read-tools.ts";
import { saveCoupangProduct } from "./coupang-products.ts";
import { changeIngredientUnit } from "./ingredient-manage.ts";
import { getRecipeTrashView, setRecipeHidden } from "./recipe-trash.ts";
import {
  estimateRecipeFormNutrition,
  getRecipeEditView,
  getRecipeListView,
  updateRecipe,
} from "./recipes.ts";
import { getShoppingListViewForApp } from "./shopping-list.ts";
import {
  insertIngredient,
  insertLine,
  linesOf,
  newSeededUser,
  recipeIdOf,
  recipeValues,
  SOY_NUTRITION,
} from "./testing/ingredient-manage-rows.ts";
import { loadRecipePool } from "./week-store.ts";

// B3-72 분량 빈 줄: 장보기·대화·채울 곳 (묶음 바 C-9, ★10·11·14·15·18·19, docs/api-v3.md 13.5). 오늘은 2026-12-09(수).
// A = "제육볶음 + 밥"(간장 줄을 단위 바꾸기로 비움), B = "돼지 목살 구이 + 밥"(점심, 간장 20 ml).

const TODAY = "2026-12-09";
const WEEK = "2026-12-07";
const LAST_WEEK = "2026-11-30";
const at = { today: TODAY };
const A = "제육볶음 + 밥";
const B = "돼지 목살 구이 + 밥";
const SNACK = "셰이크 2스쿱 + 바나나";
const PLAIN: DaySpec = ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"];

function week(
  days: Partial<Record<Weekday, DaySpec>>,
): Record<Weekday, DaySpec> {
  return {
    mon: PLAIN,
    tue: PLAIN,
    wed: PLAIN,
    thu: PLAIN,
    fri: PLAIN,
    sat: PLAIN,
    sun: ["cheat", SNACK, "연어 구이 + 밥"],
    ...days,
  };
}

let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
}, MIGRATED_DATABASE_TIMEOUT_MS);

afterAll(async () => {
  await test.close();
});

/**
 * 간장(g)을 A가 15 g 쓰다가 ml로 바꿔 A의 간장 줄이 분량 빈 줄이 됐다. withB면 그 뒤 B에 간장 20 ml 줄을 더한다.
 * 이번 주 확정 식단: 월 점심 A, 화 점심 A(같은 레시피 두 끼니, aOnce면 월만), withB면 수 점심 B.
 */
async function blankScene(
  label: string,
  options: { withB: boolean; aOnce?: boolean },
) {
  const db = test.db;
  const userId = await newSeededUser(db, label);
  const soy = await insertIngredient(db, userId, {
    name: "간장",
    unit: "g",
    nutrition: SOY_NUTRITION,
  });
  const a = await recipeIdOf(db, userId, A);
  const b = await recipeIdOf(db, userId, B, "lunch");
  await insertLine(db, a, soy, 15);
  expect(
    await changeIngredientUnit(userId, { ingredientId: soy, unit: "ml" }, db),
  ).toMatchObject({
    ok: true,
    changed: true,
  });
  if (options.withB) await insertLine(db, b, soy, 20);
  const days = week({
    mon: [A, SNACK, "연어 구이 + 밥"],
    ...(options.aOnce === true
      ? {}
      : { tue: [A, SNACK, "연어 구이 + 밥"] as DaySpec }),
    ...(options.withB ? { wed: [B, SNACK, "연어 구이 + 밥"] as DaySpec } : {}),
  });
  await insertWeekPlan(db, {
    userId,
    weekStart: WEEK,
    status: "confirmed",
    days,
  });
  return { userId, soy, a, b };
}

async function soyItem(
  userId: UserId,
  weekStart = WEEK,
): Promise<ShoppingItemView | undefined> {
  const view = await getShoppingListViewForApp(userId, weekStart, test.db, at);
  return view.list?.categories
    .flatMap((group) => group.items)
    .find((item) => item.name === "간장");
}

describe("B3-72 1~4번: 장보기", () => {
  it("1번: A(빔)와 B(20 ml)면 간장 줄은 20 ml이고 분량 빈 레시피 A의 이름(한 번)이 온다. 합산 내역의 A 줄은 분량 빔이다", async () => {
    const { userId } = await blankScene("blank-partial", { withB: true });
    const item = await soyItem(userId);
    expect(item).toMatchObject({
      kind: "quantity",
      unit: "ml",
      neededAmount: 20,
      purchase: { amount: 20, packs: null },
      blankAmountRecipeNames: [A],
    });
    expect(
      item?.usages.map((usage) => [
        usage.recipeName,
        usage.amount,
        usage.amountBlank ?? false,
      ]),
    ).toEqual([
      [A, null, true],
      [A, null, true],
      [B, 20, false],
    ]);
  });

  it("2번: 쓰임이 A뿐이면 숫자 없이 이름만 있는 줄(no_amount)이고 분량 빈 표시가 있다. 저장한 쿠팡 상품이 있으면 담을 수량은 1개다", async () => {
    const { userId, soy } = await blankScene("blank-all", { withB: false });
    await saveCoupangProduct(
      userId,
      {
        ingredientId: soy,
        url: "https://www.coupang.com/vp/products/7004",
        unitAmount: 500,
      },
      test.db,
    );
    expect(await soyItem(userId)).toMatchObject({
      kind: "no_amount",
      unit: null,
      blankAmountRecipeNames: [A],
      coupangProduct: { fillQuantity: 1 },
    });
  });

  it("2번 순서: 모두 빈 줄은 같은 카테고리의 보통 줄 뒤, 분량 없는 살 것 앞이다 (58.7-6)", async () => {
    const { userId, a } = await blankScene("blank-order", { withB: false });
    const mirin = await insertIngredient(test.db, userId, {
      name: "맛술",
      unit: null,
      isStaple: false,
    });
    await insertLine(test.db, a, mirin, null);
    const view = await getShoppingListViewForApp(userId, WEEK, test.db, at);
    const veg =
      view.list?.categories.find((group) => group.category === "veg_seasoning")
        ?.items ?? [];
    const kinds = veg.map((item) => [item.name, item.kind]);
    const soyAt = kinds.findIndex(([name]) => name === "간장");
    const mirinAt = kinds.findIndex(([name]) => name === "맛술");
    const lastQuantity = kinds.map(([, kind]) => kind).lastIndexOf("quantity");
    expect(soyAt).toBeGreaterThan(lastQuantity);
    expect(soyAt).toBeLessThan(mirinAt);
  });

  it("3번: 1번의 '모두 담기' 수량은 보이는 합계(20 ml)로 센다 (빈 줄 몫을 어림하지 않는다)", async () => {
    const { userId, soy } = await blankScene("blank-fill", { withB: true });
    await saveCoupangProduct(
      userId,
      {
        ingredientId: soy,
        url: "https://www.coupang.com/vp/products/7005",
        unitAmount: 500,
      },
      test.db,
    );
    const item = await soyItem(userId);
    expect(item?.coupangProduct?.fillQuantity).toBe(
      fillQuantityOf("ml", 20, 500),
    );
  });

  it("단위를 바꿔 쿠팡 1개의 양이 빈 상품은 다시 넣기 전까지 채울 수량이 없다 (58.6-3 쿠팡 알림 줄)", async () => {
    const userId = await newSeededUser(test.db, "blank-coupang");
    const soy = await insertIngredient(test.db, userId, {
      name: "간장",
      unit: "g",
      nutrition: SOY_NUTRITION,
    });
    const b = await recipeIdOf(test.db, userId, B, "lunch");
    await insertLine(test.db, b, soy, 20);
    await saveCoupangProduct(
      userId,
      {
        ingredientId: soy,
        url: "https://www.coupang.com/vp/products/7006",
        unitAmount: 500,
      },
      test.db,
    );
    await changeIngredientUnit(
      userId,
      { ingredientId: soy, unit: "ml" },
      test.db,
    );
    await updateRecipe(userId, await refill(userId, b, 20), test.db);
    await insertWeekPlan(test.db, {
      userId,
      weekStart: WEEK,
      status: "confirmed",
      days: week({ wed: [B, SNACK, "연어 구이 + 밥"] }),
    });
    expect((await soyItem(userId))?.coupangProduct).toMatchObject({
      unitAmount: null,
      fillQuantity: null,
    });
  });

  it("4번: 지난 주 확정 식단에 A가 있어도 같은 규칙이고 오류가 없다", async () => {
    const { userId } = await blankScene("blank-last", { withB: true });
    await insertWeekPlan(test.db, {
      userId,
      weekStart: LAST_WEEK,
      status: "confirmed",
      days: week({
        thu: [A, SNACK, "연어 구이 + 밥"],
        fri: [B, SNACK, "연어 구이 + 밥"],
      }),
    });
    expect(await soyItem(userId, LAST_WEEK)).toMatchObject({
      kind: "quantity",
      neededAmount: 20,
      blankAmountRecipeNames: [A],
    });
  });

  it("상시 재고 품목은 분량 빈 줄이 있어도 '재고 확인' 그대로이고 분량 빈 표시를 붙이지 않는다 (58.7-6)", async () => {
    const userId = await newSeededUser(test.db, "blank-staple");
    const soy = await insertIngredient(test.db, userId, {
      name: "간장",
      unit: "g",
      isStaple: true,
      nutrition: SOY_NUTRITION,
    });
    await insertLine(test.db, await recipeIdOf(test.db, userId, A), soy, 15);
    await changeIngredientUnit(
      userId,
      { ingredientId: soy, unit: "ml" },
      test.db,
    );
    await insertWeekPlan(test.db, {
      userId,
      weekStart: WEEK,
      status: "confirmed",
      days: week({ mon: [A, SNACK, "연어 구이 + 밥"] }),
    });
    const item = await soyItem(userId);
    expect(item).toMatchObject({ kind: "stock_check", unit: "ml" });
    expect(item).not.toHaveProperty("blankAmountRecipeNames");
    expect(item?.usages[0]).not.toHaveProperty("amountBlank");
  });
});

describe("B3-72 5번: 식단 생성·교체 후보", () => {
  it("A는 분량 빈 줄이 있어도 새로 고를 수 있는 레시피 풀에 그대로 있고, 값은 B3-68에서 다시 계산한 값이다 (★11)", async () => {
    const { userId, a } = await blankScene("blank-pool", { withB: false });
    const pool = await loadRecipePool(test.db, userId);
    const found = pool.find((recipe) => recipe.id === a);
    expect(found).toMatchObject({ kcal: 616, proteinG: 35, isActive: true });
    expect(found).not.toHaveProperty("hiddenAt", expect.anything());
  });
});

/** 레시피 수정 입력: 지금 줄 그대로, 간장 줄의 분량만 soyAmount(빈 글자면 비움)로. */
async function refill(
  userId: UserId,
  recipeId: number,
  soyAmount: number | "",
  kcal?: number,
) {
  const view = await getRecipeEditView(userId, recipeId, test.db);
  if (view === null) throw new Error("레시피가 없다");
  const { recipe, ingredients } = view;
  const soyId = ingredients.find((item) => item.name === "간장")?.id;
  return {
    recipeId,
    name: recipe.name,
    meals: recipe.meals,
    mainProtein: recipe.mainProtein,
    kcal: kcal ?? recipe.kcal,
    proteinG: recipe.proteinG,
    carbG: recipe.carbG,
    fatG: recipe.fatG,
    ingredients: recipe.lines.map((line) => ({
      kind: "existing",
      ingredientId: line.ingredientId,
      amount: line.ingredientId === soyId ? soyAmount : line.amount,
    })),
  };
}

describe("B3-72 6·7·7-1번: 재료로 계산과 채워 저장", () => {
  it("6번: 폼을 연 때 분량 빈 줄(amountBlank: true)을 비운 채 재료로 계산하면 간장은 더하지 않고 계산에서 뺀 재료에 나온다. 표시 없는 빈 분량은 전처럼 required다", async () => {
    const { userId, a } = await blankScene("blank-estimate", { withB: false });
    const view = await getRecipeEditView(userId, a, test.db);
    const lines = (view?.recipe.lines ?? []).map((line) => ({
      kind: "existing",
      ingredientId: line.ingredientId,
      amount: line.amount,
      ...(line.amountBlank === true ? { amountBlank: true } : {}),
    }));
    const result = await estimateRecipeFormNutrition(
      userId,
      { ingredients: lines },
      test.db,
    );
    expect(result).toMatchObject({
      ok: true,
      estimate: {
        kcal: 616,
        proteinG: 35,
        noAmountIngredients: ["김치", "다진마늘", "고추장", "간장"],
      },
    });
    const unmarked = lines.map(({ kind, ingredientId, amount }) => ({
      kind,
      ingredientId,
      amount,
    }));
    expect(
      await estimateRecipeFormNutrition(
        userId,
        { ingredients: unmarked },
        test.db,
      ),
    ).toMatchObject({
      ok: false,
      lineErrors: [{ field: "amount", code: "required" }],
    });
  });

  it("7번 ★14: 간장 분량을 비운 채 저장하면 그 줄 분량 칸 오류로 거절되고 아무것도 바뀌지 않는다", async () => {
    const { userId, a } = await blankScene("blank-save-empty", { withB: true });
    const before = await linesOf(test.db, a);
    const result = await updateRecipe(
      userId,
      await refill(userId, a, "", 999),
      test.db,
    );
    expect(result).toMatchObject({ ok: false, reason: "invalid_input" });
    if (result.ok || result.reason !== "invalid_input")
      throw new Error("거절이 아니다");
    expect(result.lineErrors).toEqual([
      expect.objectContaining({ field: "amount", code: "required" }),
    ]);
    expect(await linesOf(test.db, a)).toEqual(before);
    expect((await recipeValues(test.db, a)).kcal).toBe(616);
  });

  it("7·7-1번: 20 ml를 넣어 저장하면 분량 빈 줄이 없어지고(바꾸기 전 분량도 지워짐) 장보기 합계가 40 ml다. 영양 값은 폼이 보낸 값 그대로다", async () => {
    const { userId, a, soy } = await blankScene("blank-save", {
      withB: true,
      aOnce: true,
    });
    expect(
      await updateRecipe(userId, await refill(userId, a, 20, 640), test.db),
    ).toMatchObject({ ok: true });
    expect(
      (await linesOf(test.db, a)).find((line) => line.ingredientId === soy),
    ).toEqual({
      ingredientId: soy,
      amount: 20,
      previousAmount: null,
      previousUnit: null,
    });
    // 서버가 같은 저장에서 다시 계산해 덮어쓰지 않는다 (★18). 간장 영양 값이 비어 있어 계산했어도 616이었을 것이다 (★19)
    expect((await recipeValues(test.db, a)).kcal).toBe(640);
    const item = await soyItem(userId);
    expect(item).toMatchObject({ kind: "quantity", neededAmount: 40 });
    expect(item).not.toHaveProperty("blankAmountRecipeNames");
    const edit = await getRecipeEditView(userId, a, test.db);
    expect(edit?.recipe).not.toHaveProperty("hasBlankAmount");
    expect(edit?.recipe.lines.some((line) => line.amountBlank === true)).toBe(
      false,
    );
  });
});

describe("B3-72 8번: 레시피 목록·보기·휴지통", () => {
  it("분량 빈 줄이 있는 레시피에만 hasBlankAmount가 붙고, 보기의 그 줄에 amountBlank와 바꾸기 전 분량(15 g)이 온다", async () => {
    const { userId, a, b, soy } = await blankScene("blank-views", {
      withB: true,
    });
    const list = await getRecipeListView(userId, test.db);
    const flat = (list.sections ?? []).flatMap((section) => section.recipes);
    expect(flat.find((recipe) => recipe.id === a)?.hasBlankAmount).toBe(true);
    expect(flat.find((recipe) => recipe.id === b)).not.toHaveProperty(
      "hasBlankAmount",
    );
    expect(
      flat.filter((recipe) => recipe.hasBlankAmount === true),
    ).toHaveLength(1);
    // 옛 묶음(groups)에도 같은 값이 실린다
    expect(
      list.groups
        .flatMap((group) => group.recipes)
        .filter((recipe) => recipe.hasBlankAmount === true),
    ).toHaveLength(2);

    const view = await getRecipeEditView(userId, a, test.db);
    expect(view?.recipe.hasBlankAmount).toBe(true);
    expect(
      view?.recipe.lines.find((line) => line.ingredientId === soy),
    ).toEqual({
      ingredientId: soy,
      amount: null,
      amountBlank: true,
      previousAmount: { amount: 15, unit: "g" },
    });
    // 단위 없는 김치 줄은 전과 같은 모양 (amountBlank 없음)
    const kimchiLine = view?.recipe.lines.find(
      (line) =>
        view.ingredients.find((item) => item.id === line.ingredientId)?.name ===
        "김치",
    );
    expect(kimchiLine).toEqual({
      ingredientId: kimchiLine?.ingredientId,
      amount: null,
    });

    await setRecipeHidden(userId, { recipeId: a, hidden: true }, test.db);
    const trash = await getRecipeTrashView(userId, test.db);
    expect(
      trash.recipes.find((recipe) => recipe.id === a)?.hasBlankAmount,
    ).toBe(true);
  });
});

describe("B3-72 9번: 대화 읽기 도구", () => {
  it("read_shopping_list는 분량 빈 줄을 숫자 없이 '분량 비어 있음'과 레시피 이름으로 준다", async () => {
    const partial = await blankScene("blank-tool-partial", { withB: true });
    const all = await blankScene("blank-tool-all", { withB: false });
    const read = async (userId: UserId) => {
      const result = await runAssistantReadTool(
        "read_shopping_list",
        { weekStart: WEEK },
        { userId, today: TODAY, db: test.db },
      );
      if (!result.ok) throw new Error("읽기 실패");
      return (result.data as { list: Record<string, unknown>[] }).list.find(
        (item) => item.name === "간장",
      );
    };
    expect(await read(partial.userId)).toEqual({
      name: "간장",
      category: "veg_seasoning",
      kind: "quantity",
      unit: "ml",
      neededAmount: 20,
      buyAmount: 20,
      packs: null,
      haveAtHome: false,
      blankAmount: "분량 비어 있음",
      blankAmountRecipes: [A],
    });
    expect(await read(all.userId)).toEqual({
      name: "간장",
      category: "veg_seasoning",
      kind: "no_amount",
      haveAtHome: false,
      blankAmount: "분량 비어 있음",
      blankAmountRecipes: [A],
    });
  });
});
