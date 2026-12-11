import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ingredientCoupangProducts, ingredients } from "../db/schema.ts";
import { insertWeekPlan } from "../db/testing/insert-week-plan.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../db/testing/test-database.ts";
import { saveCoupangProduct } from "./coupang-products.ts";
import {
  changeIngredientUnit,
  getIngredientDetail,
  getUnitChangePreview,
} from "./ingredient-manage.ts";
import { setRecipeHidden } from "./recipe-trash.ts";
import { getShoppingListViewForApp } from "./shopping-list.ts";
import { getStapleSettingsView, setStapleIngredient } from "./staples.ts";
import {
  ingredientIdOf,
  insertIngredient,
  insertLine,
  linesOf,
  newSeededUser,
  recipeIdOf,
  recipeValues,
  SOY_NUTRITION,
} from "./testing/ingredient-manage-rows.ts";
import { getWeekPlanView } from "./week-plan.ts";

// B3-68 재료 단위 바꾸기 (묶음 바 C-9, Q-V3-54 C, Q-V3-57 B, docs/api-v3.md 13.4). 오늘은 2026-12-09(수).
// 간장(g)을 제육볶음 15 g, 돼지 목살 구이(점심) 30 g이 쓴다. 테스트마다 새 사용자(시드)를 만든다.

const TODAY = "2026-12-09";
const WEEK = "2026-12-07";
const at = { today: TODAY };
const JEYUK = "제육볶음 + 밥";
const PORK_GRILL = "돼지 목살 구이 + 밥";
const SNACK = "셰이크 2스쿱 + 바나나";

let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
}, MIGRATED_DATABASE_TIMEOUT_MS);

afterAll(async () => {
  await test.close();
});

async function soyScene(label: string) {
  const db = test.db;
  const userId = await newSeededUser(db, label);
  const soy = await insertIngredient(db, userId, {
    name: "간장",
    unit: "g",
    nutrition: SOY_NUTRITION,
    packSize: [500],
  });
  const jeyuk = await recipeIdOf(db, userId, JEYUK);
  const pork = await recipeIdOf(db, userId, PORK_GRILL, "lunch");
  await insertLine(db, jeyuk, soy, 15);
  await insertLine(db, pork, soy, 30);
  return { userId, soy, jeyuk, pork };
}

async function ingredientRow(id: number) {
  const [row] = await test.db
    .select({
      unit: ingredients.unit,
      isStaple: ingredients.isStaple,
      isFixedStaple: ingredients.isFixedStaple,
      packSize: ingredients.packSize,
      kcal: ingredients.nutritionKcal,
      source: ingredients.nutritionSource,
    })
    .from(ingredients)
    .where(eq(ingredients.id, id));
  return row;
}

describe("B3-68 1·2번: g → ml", () => {
  it("단위가 ml이 되고, 두 레시피의 간장 줄은 분량 빈 줄(바꾸기 전 15 g, 30 g)이며 영양 값·묶음·쿠팡 1개의 양이 빈다", async () => {
    const { userId, soy, jeyuk, pork } = await soyScene("unit-main");
    await saveCoupangProduct(
      userId,
      {
        ingredientId: soy,
        url: "https://www.coupang.com/vp/products/7002",
        unitAmount: 500,
        productName: "시험 간장",
      },
      test.db,
    );

    const result = await changeIngredientUnit(
      userId,
      { ingredientId: soy, unit: "ml" },
      test.db,
    );

    expect(result).toEqual({
      ok: true,
      changed: true,
      unit: "ml",
      recipeCount: 2,
      recalculatedCount: 2,
      keptCount: 0,
    });
    expect(await ingredientRow(soy)).toEqual({
      unit: "ml",
      isStaple: false,
      isFixedStaple: false,
      packSize: null,
      kcal: null,
      source: null,
    });
    expect(
      await test.db
        .select({
          url: ingredientCoupangProducts.url,
          unitAmount: ingredientCoupangProducts.unitAmount,
          productName: ingredientCoupangProducts.productName,
        })
        .from(ingredientCoupangProducts)
        .where(eq(ingredientCoupangProducts.ingredientId, soy)),
    ).toEqual([
      {
        url: "https://www.coupang.com/vp/products/7002",
        unitAmount: null,
        productName: "시험 간장",
      },
    ]);
    const soyLine = async (recipeId: number) =>
      (await linesOf(test.db, recipeId)).find(
        (line) => line.ingredientId === soy,
      );
    expect(await soyLine(jeyuk)).toEqual({
      ingredientId: soy,
      amount: null,
      previousAmount: 15,
      previousUnit: "g",
    });
    expect(await soyLine(pork)).toEqual({
      ingredientId: soy,
      amount: null,
      previousAmount: 30,
      previousUnit: "g",
    });
    // 간장이 0으로 빠진 재료 합으로 덮어쓴다 (제육: 616 / 35 / 46 / 31, B3-67과 같은 값)
    expect(await recipeValues(test.db, jeyuk)).toEqual({
      kcal: 616,
      proteinG: 35,
      carbG: 46,
      fatG: 31,
      carbFatEstimated: false,
    });
  });

  it("2번: 미리 보기(레시피마다 지금 값 → 바뀔 값, 비워지는 값)는 아무것도 바꾸지 않고, 바꾼 뒤 실제 값과 같다", async () => {
    const { userId, soy, jeyuk, pork } = await soyScene("unit-preview");
    await saveCoupangProduct(
      userId,
      {
        ingredientId: soy,
        url: "https://www.coupang.com/vp/products/7003",
        unitAmount: 500,
      },
      test.db,
    );
    const before = await recipeValues(test.db, jeyuk);

    const preview = await getUnitChangePreview(userId, soy, "ml", test.db);

    expect(preview).toMatchObject({
      ok: true,
      view: {
        ingredient: { id: soy, name: "간장", unit: "g" },
        from: "g",
        to: "ml",
        same: false,
        keptRecipes: [],
        cleared: {
          nutrition: { ...SOY_NUTRITION, basis: { amount: 100, unit: "g" } },
          coupangUnitAmount: 500,
          packSize: [500],
        },
        hasCoupangProduct: true,
        leavesFixedStaple: false,
      },
    });
    if (!preview.ok) throw new Error("미리 보기 실패");
    expect(
      preview.view.recipes.map((item) => [
        item.name,
        item.lineBefore,
        item.lineAfter,
      ]),
    ).toEqual([
      [
        PORK_GRILL,
        { kind: "amount", amount: 30, unit: "g" },
        { kind: "blank", previous: { amount: 30, unit: "g" } },
      ],
      [
        JEYUK,
        { kind: "amount", amount: 15, unit: "g" },
        { kind: "blank", previous: { amount: 15, unit: "g" } },
      ],
    ]);
    expect(preview.view.recipes[1]?.zeroIngredients).toEqual([
      "김치",
      "다진마늘",
      "고추장",
      "간장",
    ]);
    expect(await recipeValues(test.db, jeyuk)).toEqual(before);
    expect((await ingredientRow(soy))?.unit).toBe("g");

    await changeIngredientUnit(
      userId,
      { ingredientId: soy, unit: "ml" },
      test.db,
    );
    for (const impact of [
      ...preview.view.recipes,
      ...preview.view.keptRecipes,
    ]) {
      expect(await recipeValues(test.db, impact.id)).toMatchObject(
        impact.after,
      );
    }
    expect((await recipeValues(test.db, pork)).carbFatEstimated).toBe(false);
  });

  it("2-1번: 바꾼 뒤 확정한 주의 하루 판정 숫자가 새 값을 쓴다", async () => {
    const { userId, soy, jeyuk } = await soyScene("unit-week");
    const plain = ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"] as const;
    await insertWeekPlan(test.db, {
      userId,
      weekStart: WEEK,
      status: "confirmed",
      days: {
        mon: plain,
        tue: plain,
        wed: [JEYUK, SNACK, "연어 구이 + 밥"],
        thu: plain,
        fri: plain,
        sat: plain,
        sun: ["cheat", SNACK, "연어 구이 + 밥"],
      },
    });
    const wed = async () =>
      (await getWeekPlanView(userId, WEEK, test.db, at)).plan?.days.find(
        (day) => day.date === "2026-12-09",
      )?.verdict.kcal;
    const kcalBefore = await wed();
    const jeyukBefore = (await recipeValues(test.db, jeyuk)).kcal;

    await changeIngredientUnit(
      userId,
      { ingredientId: soy, unit: "ml" },
      test.db,
    );

    expect(await wed()).toBe((kcalBefore ?? 0) - jeyukBefore + 616);
  });

  it("1번: 중간에 실패하면(레시피 값 덮어쓰기에서 DB 오류) 단위·줄·영양 값이 하나도 바뀌지 않는다", async () => {
    const { userId, soy, jeyuk } = await soyScene("unit-atomic");
    const linesBefore = await linesOf(test.db, jeyuk);
    const valuesBefore = await recipeValues(test.db, jeyuk);
    await test.db.execute(
      sql.raw(`create or replace function im_fail_update() returns trigger language plpgsql as $$
        begin raise exception 'B3-68 시험 실패'; end $$`),
    );
    await test.db.execute(
      sql.raw(`create trigger im_fail_update before update on recipes for each row
        when (old.id = ${jeyuk}) execute function im_fail_update()`),
    );
    try {
      await expect(
        changeIngredientUnit(
          userId,
          { ingredientId: soy, unit: "ml" },
          test.db,
        ),
      ).rejects.toThrow();
    } finally {
      await test.db.execute(sql.raw("drop trigger im_fail_update on recipes"));
    }
    expect(await ingredientRow(soy)).toMatchObject({
      unit: "g",
      kcal: SOY_NUTRITION.kcal,
      packSize: [500],
    });
    expect(await linesOf(test.db, jeyuk)).toEqual(linesBefore);
    expect(await recipeValues(test.db, jeyuk)).toEqual(valuesBefore);
  });

  it("휴지통 레시피의 줄도 비우고 다시 계산한다. 두 번 바꿔도(g → ml → 개) 처음 분량 15 g이 남는다", async () => {
    const { userId, soy, jeyuk } = await soyScene("unit-twice");
    await setRecipeHidden(userId, { recipeId: jeyuk, hidden: true }, test.db);
    await changeIngredientUnit(
      userId,
      { ingredientId: soy, unit: "ml" },
      test.db,
    );
    await changeIngredientUnit(
      userId,
      { ingredientId: soy, unit: "개" },
      test.db,
    );
    expect(
      (await linesOf(test.db, jeyuk)).find((line) => line.ingredientId === soy),
    ).toEqual({
      ingredientId: soy,
      amount: null,
      previousAmount: 15,
      previousUnit: "g",
    });
    expect((await recipeValues(test.db, jeyuk)).kcal).toBe(616);
  });
});

describe("B3-68 3·4번: 분량 없음", () => {
  it("3번: 단위 → 분량 없음이면 줄은 단위 없는 줄(분량 빈 줄이 아님)이고 상시 재고 여부는 그대로다. 상시 재고가 아니면 장보기에 분량 없는 살 것 줄이다", async () => {
    const { userId, soy, jeyuk } = await soyScene("unit-none");
    await insertWeekPlan(test.db, {
      userId,
      weekStart: WEEK,
      status: "confirmed",
      days: {
        mon: [JEYUK, SNACK, "연어 구이 + 밥"],
        tue: [JEYUK, SNACK, "연어 구이 + 밥"],
        wed: [JEYUK, SNACK, "연어 구이 + 밥"],
        thu: [JEYUK, SNACK, "연어 구이 + 밥"],
        fri: [JEYUK, SNACK, "연어 구이 + 밥"],
        sat: [JEYUK, SNACK, "연어 구이 + 밥"],
        sun: ["cheat", SNACK, "연어 구이 + 밥"],
      },
    });

    expect(
      await changeIngredientUnit(
        userId,
        { ingredientId: soy, unit: null },
        test.db,
      ),
    ).toMatchObject({
      ok: true,
      changed: true,
      unit: null,
      recipeCount: 2,
    });
    expect(await ingredientRow(soy)).toMatchObject({
      unit: null,
      isStaple: false,
      kcal: null,
      packSize: null,
    });
    expect(
      (await linesOf(test.db, jeyuk)).find((line) => line.ingredientId === soy),
    ).toEqual({
      ingredientId: soy,
      amount: null,
      previousAmount: null,
      previousUnit: null,
    });
    const detail = await getIngredientDetail(userId, soy, test.db);
    expect(detail?.blankRecipeCount).toBe(0);
    expect(detail?.recipes.map((use) => use.line)).toEqual([
      { kind: "no_amount" },
      { kind: "no_amount" },
    ]);
    const view = await getShoppingListViewForApp(userId, WEEK, test.db, at);
    const item = view.list?.categories
      .flatMap((group) => group.items)
      .find((row) => row.name === "간장");
    expect(item).toMatchObject({ kind: "no_amount", unit: null });
    expect(item).not.toHaveProperty("blankAmountRecipeNames");
  });

  it("4번: 분량 없음 → ml이면 그 재료를 쓰는 모든 줄이 분량 빈 줄이 된다 (바꾸기 전 분량 없음). 상시 재고는 그대로다", async () => {
    const userId = await newSeededUser(test.db, "unit-from-none");
    const mirin = await insertIngredient(test.db, userId, {
      name: "맛술",
      unit: null,
      isStaple: true,
    });
    const jeyuk = await recipeIdOf(test.db, userId, JEYUK);
    const pork = await recipeIdOf(test.db, userId, PORK_GRILL, "lunch");
    await insertLine(test.db, jeyuk, mirin, null);
    await insertLine(test.db, pork, mirin, null);

    expect(
      await changeIngredientUnit(
        userId,
        { ingredientId: mirin, unit: "ml" },
        test.db,
      ),
    ).toMatchObject({
      ok: true,
      changed: true,
      recipeCount: 2,
    });
    const detail = await getIngredientDetail(userId, mirin, test.db);
    expect(detail).toMatchObject({
      unit: "ml",
      isStaple: true,
      recipeCount: 2,
      blankRecipeCount: 2,
    });
    expect(detail?.recipes.map((use) => use.line)).toEqual([
      { kind: "blank", previous: null },
      { kind: "blank", previous: null },
    ]);
  });
});

describe("B3-68 5번: 기본 품목", () => {
  it("김치(기본 품목)는 단위를 바꿀 수 있고, 바꾸면 기본 품목에서 빠지며 상시 재고에는 남는다. 그 뒤로는 상시 재고에서 뺄 수 있다", async () => {
    const userId = await newSeededUser(test.db, "unit-kimchi");
    const kimchi = await ingredientIdOf(test.db, userId, "김치");

    const preview = await getUnitChangePreview(userId, kimchi, "g", test.db);
    expect(preview).toMatchObject({
      ok: true,
      view: { leavesFixedStaple: true, from: null, to: "g" },
    });
    expect(
      await setStapleIngredient(
        userId,
        { ingredientId: kimchi, isStaple: false },
        test.db,
      ),
    ).toEqual({
      ok: false,
      reason: "not_removable",
    });

    expect(
      await changeIngredientUnit(
        userId,
        { ingredientId: kimchi, unit: "g" },
        test.db,
      ),
    ).toMatchObject({
      ok: true,
      changed: true,
      recipeCount: 15,
      // 김치는 원래 0으로 빠지던 줄이라 시드 레시피는 재료 합으로 다시 계산된다
      recalculatedCount: 15,
    });
    expect(await ingredientRow(kimchi)).toMatchObject({
      unit: "g",
      isStaple: true,
      isFixedStaple: false,
    });
    const staple = (await getStapleSettingsView(userId, test.db)).staples.find(
      (item) => item.name === "김치",
    );
    expect(staple).toMatchObject({ removable: true });
    expect(
      await setStapleIngredient(
        userId,
        { ingredientId: kimchi, isStaple: false },
        test.db,
      ),
    ).toEqual({
      ok: true,
      isStaple: false,
    });
  });

  it("김치를 분량 없음으로 '바꾸면' 같은 단위라 아무것도 바뀌지 않는다 (기본 품목 그대로)", async () => {
    const userId = await newSeededUser(test.db, "unit-kimchi-same");
    const kimchi = await ingredientIdOf(test.db, userId, "김치");
    expect(
      await changeIngredientUnit(
        userId,
        { ingredientId: kimchi, unit: null },
        test.db,
      ),
    ).toMatchObject({
      ok: true,
      changed: false,
    });
    expect(await ingredientRow(kimchi)).toMatchObject({
      unit: null,
      isFixedStaple: true,
    });
  });
});

describe("B3-68 6·7번과 입력", () => {
  it("6번: 같은 단위면 분량이 비지 않고 다시 계산하지 않는다", async () => {
    const { userId, soy, jeyuk } = await soyScene("unit-same");
    const lines = await linesOf(test.db, jeyuk);
    const values = await recipeValues(test.db, jeyuk);
    expect(await getUnitChangePreview(userId, soy, "g", test.db)).toMatchObject(
      {
        ok: true,
        view: {
          same: true,
          recipes: [],
          keptRecipes: [],
          cleared: { nutrition: null, coupangUnitAmount: null, packSize: null },
        },
      },
    );
    expect(
      await changeIngredientUnit(
        userId,
        { ingredientId: soy, unit: "g" },
        test.db,
      ),
    ).toEqual({
      ok: true,
      changed: false,
      unit: "g",
      recipeCount: 0,
      recalculatedCount: 0,
      keptCount: 0,
    });
    expect(await linesOf(test.db, jeyuk)).toEqual(lines);
    expect(await recipeValues(test.db, jeyuk)).toEqual(values);
    expect(await ingredientRow(soy)).toMatchObject({
      unit: "g",
      kcal: SOY_NUTRITION.kcal,
    });
  });

  it("7번: Y는 X의 재료를 바꿀 수 없다 (없는 재료와 같음)", async () => {
    const { soy, jeyuk } = await soyScene("unit-x");
    const y = await newSeededUser(test.db, "unit-y");
    const lines = await linesOf(test.db, jeyuk);
    expect(await getUnitChangePreview(y, soy, "ml", test.db)).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(
      await changeIngredientUnit(y, { ingredientId: soy, unit: "ml" }, test.db),
    ).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(await getIngredientDetail(y, soy, test.db)).toBeNull();
    expect((await ingredientRow(soy))?.unit).toBe("g");
    expect(await linesOf(test.db, jeyuk)).toEqual(lines);
  });

  it("단위 값이 목록에 없으면 invalid_input이다. 본문의 분량 없음은 null만 받는다(none은 주소용)", async () => {
    const { userId, soy } = await soyScene("unit-bad");
    expect(await getUnitChangePreview(userId, soy, "kg", test.db)).toEqual({
      ok: false,
      reason: "invalid_input",
    });
    expect(await getUnitChangePreview(userId, soy, undefined, test.db)).toEqual(
      {
        ok: false,
        reason: "invalid_input",
      },
    );
    expect(
      await getUnitChangePreview(userId, soy, "none", test.db),
    ).toMatchObject({ ok: true, view: { to: null } });
    for (const unit of ["kg", "none", undefined, 3]) {
      expect(
        await changeIngredientUnit(
          userId,
          { ingredientId: soy, unit },
          test.db,
        ),
      ).toEqual({
        ok: false,
        reason: "invalid_input",
      });
    }
    expect((await ingredientRow(soy))?.unit).toBe("g");
  });
});
