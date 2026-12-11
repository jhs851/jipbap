import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ingredientCoupangProducts,
  ingredients,
  recipeIngredients,
  shoppingChecks,
} from "../db/schema.ts";
import type { DaySpec } from "../db/testing/insert-week-plan.ts";
import { insertWeekPlan } from "../db/testing/insert-week-plan.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../db/testing/test-database.ts";
import type { UserId } from "../domain/account.ts";
import type { Weekday } from "../domain/settings.ts";
import { saveCoupangProduct } from "./coupang-products.ts";
import {
  deleteIngredient,
  getIngredientDeletePreview,
  getIngredientManageList,
} from "./ingredient-manage.ts";
import { setRecipeHidden } from "./recipe-trash.ts";
import { addRecipe } from "./recipes.ts";
import {
  getShoppingListViewForApp,
  saveShoppingCheck,
} from "./shopping-list.ts";
import {
  createStapleIngredient,
  getStapleSettingsView,
  setStapleIngredient,
} from "./staples.ts";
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

// B3-67 재료 지우기 (묶음 바 C-9, Q-V3-53 C, Q-V3-57 B, docs/api-v3.md 13.3). 오늘은 2026-12-09(수).
// 테스트마다 새 사용자(시드)를 만든다. 간장(g, 100 g당 53 / 7.9 / 6.1 / 0.1)은 테스트가 더한 사용자 재료다.

const TODAY = "2026-12-09";
const WEEK = "2026-12-07";
const LAST_WEEK = "2026-11-30";
const at = { today: TODAY };
const JEYUK = "제육볶음 + 밥";
const SQUID = "오징어볶음 + 밥";
const PORK_GRILL = "돼지 목살 구이 + 밥";
const ANSIM = "소고기 안심 + 밥";
const SNACK = "셰이크 2스쿱 + 바나나";
const PLAIN: DaySpec = [ANSIM, SNACK, "연어 구이 + 밥"];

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

/** 1번의 준비: 간장을 레시피 3개(제육·목살 구이 점심 활성, 오징어볶음 휴지통)가 쓰고, 쿠팡 상품·상시 재고·집에 있음 표시가 있다. */
async function soyScene(label: string) {
  const db = test.db;
  const userId = await newSeededUser(db, label);
  const soy = await insertIngredient(db, userId, {
    name: "간장",
    unit: "g",
    nutrition: SOY_NUTRITION,
  });
  const jeyuk = await recipeIdOf(db, userId, JEYUK);
  const pork = await recipeIdOf(db, userId, PORK_GRILL, "lunch");
  const squid = await recipeIdOf(db, userId, SQUID);
  await insertLine(db, jeyuk, soy, 15);
  await insertLine(db, pork, soy, 30);
  await insertLine(db, squid, soy, 10);
  expect(
    await setRecipeHidden(userId, { recipeId: squid, hidden: true }, db),
  ).toEqual({
    ok: true,
    hidden: true,
  });
  expect(
    await saveCoupangProduct(
      userId,
      {
        ingredientId: soy,
        url: "https://www.coupang.com/vp/products/7001",
        unitAmount: 500,
      },
      db,
    ),
  ).toMatchObject({ ok: true });
  expect(
    await setStapleIngredient(
      userId,
      { ingredientId: soy, isStaple: true },
      db,
    ),
  ).toEqual({
    ok: true,
    isStaple: true,
  });
  await insertWeekPlan(db, {
    userId,
    weekStart: WEEK,
    status: "confirmed",
    days: week({
      wed: [JEYUK, SNACK, "연어 구이 + 밥"],
      thu: [PORK_GRILL, SNACK, "연어 구이 + 밥"],
    }),
  });
  await insertWeekPlan(db, {
    userId,
    weekStart: LAST_WEEK,
    status: "confirmed",
    days: week({ tue: [PORK_GRILL, SNACK, "연어 구이 + 밥"] }),
  });
  expect(
    await saveShoppingCheck(
      userId,
      { weekStart: WEEK, ingredientId: soy, haveAtHome: true },
      db,
      at,
    ),
  ).toEqual({ ok: true });
  return { userId, soy, jeyuk, pork, squid };
}

async function dayKcal(userId: UserId, weekStart: string, date: string) {
  const view = await getWeekPlanView(userId, weekStart, test.db, at);
  const day = view.plan?.days.find((item) => item.date === date);
  if (day === undefined) throw new Error(`없는 날 ${date}`);
  return {
    kcal: day.verdict.kcal,
    proteinG: day.verdict.proteinG,
    meals: day.meals.map((meal) => meal.recipe?.name ?? meal.kind),
  };
}

function shoppingNames(
  view: Awaited<ReturnType<typeof getShoppingListViewForApp>>,
) {
  return (
    view.list?.categories.flatMap((group) =>
      group.items.map((item) => item.name),
    ) ?? []
  );
}

describe("B3-67 2번: 지우기 미리 보기", () => {
  it("쓰는 레시피 수와 이름·휴지통 여부, 레시피마다 지금 값과 다시 계산할 값, 함께 지워지는 것이 오고 아무것도 바뀌지 않는다", async () => {
    const { userId, soy, jeyuk } = await soyScene("del-preview");
    const before = await recipeValues(test.db, jeyuk);

    const preview = await getIngredientDeletePreview(userId, soy, test.db);

    expect(preview).toMatchObject({
      ingredient: {
        id: soy,
        name: "간장",
        unit: "g",
        isStaple: true,
        isFixedStaple: false,
      },
      blockedBy: [],
      keptRecipes: [],
      recipeCount: 3,
      trashRecipeCount: 1,
      alsoDeleted: { coupangProduct: true, staple: true, haveAtHome: true },
    });
    // 이름 가나다순, 휴지통은 맨 뒤
    expect(preview?.recipes.map((item) => [item.name, item.inTrash])).toEqual([
      [PORK_GRILL, false],
      [JEYUK, false],
      [SQUID, true],
    ]);
    // 제육볶음: 목살 180 g + 현미밥 1 + 양파 1 (김치·다진마늘·고추장은 단위 없음) — tickets 바-3 표의 재료 합
    // 227×1.8 + 175 + 31.9 = 615.5 → 616, 17.21×1.8 + 3 + 1.06 = 35.04 → 35, 0 + 39 + 7.17 = 46.17 → 46, 29.448 + 1 + 0.19 = 30.638 → 31
    expect(preview?.recipes[1]).toMatchObject({
      id: jeyuk,
      lineBefore: { kind: "amount", amount: 15, unit: "g" },
      lineAfter: null,
      recalculated: true,
      before: {
        kcal: before.kcal,
        proteinG: before.proteinG,
        carbG: before.carbG,
        fatG: before.fatG,
      },
      after: { kcal: 616, proteinG: 35, carbG: 46, fatG: 31 },
      zeroIngredients: ["김치", "다진마늘", "고추장"],
    });
    // 미리 보기는 아무것도 바꾸지 않는다
    expect(await recipeValues(test.db, jeyuk)).toEqual(before);
    expect(
      (await linesOf(test.db, jeyuk)).some((line) => line.ingredientId === soy),
    ).toBe(true);
  });

  it("쓰는 레시피가 없는 재료는 빈 목록이다 (짧은 확인 창, D3-32 3번). 없는 재료·숫자가 아닌 id는 null", async () => {
    const userId = await newSeededUser(test.db, "del-preview-empty");
    const mirin = await insertIngredient(test.db, userId, {
      name: "맛술",
      unit: null,
      isStaple: true,
    });
    expect(
      await getIngredientDeletePreview(userId, mirin, test.db),
    ).toMatchObject({
      blockedBy: [],
      recipes: [],
      keptRecipes: [],
      recipeCount: 0,
      trashRecipeCount: 0,
      alsoDeleted: { coupangProduct: false, staple: true, haveAtHome: false },
    });
    expect(
      await getIngredientDeletePreview(userId, 999_999, test.db),
    ).toBeNull();
    expect(await getIngredientDeletePreview(userId, "abc", test.db)).toBeNull();
  });
});

describe("B3-67 1·3번: 지우기", () => {
  it("재료, 세 레시피의 간장 줄, 쿠팡 상품·상시 재고·집에 있음이 지워지고 세 레시피의 값이 미리 보기의 바뀔 값이 된다. 다른 줄은 그대로다", async () => {
    const { userId, soy, jeyuk, pork, squid } = await soyScene("del-main");
    const preview = await getIngredientDeletePreview(userId, soy, test.db);
    const otherLines = async (recipeId: number) =>
      (await linesOf(test.db, recipeId)).filter(
        (line) => line.ingredientId !== soy,
      );
    const othersBefore = [
      await otherLines(jeyuk),
      await otherLines(pork),
      await otherLines(squid),
    ];

    expect(
      await deleteIngredient(userId, { ingredientId: soy }, test.db),
    ).toEqual({
      ok: true,
      recalculatedCount: 3,
      keptCount: 0,
    });

    expect(
      await test.db.select().from(ingredients).where(eq(ingredients.id, soy)),
    ).toEqual([]);
    expect(
      await test.db
        .select()
        .from(recipeIngredients)
        .where(eq(recipeIngredients.ingredientId, soy)),
    ).toEqual([]);
    expect(
      await test.db
        .select()
        .from(ingredientCoupangProducts)
        .where(eq(ingredientCoupangProducts.ingredientId, soy)),
    ).toEqual([]);
    expect(
      await test.db
        .select()
        .from(shoppingChecks)
        .where(eq(shoppingChecks.ingredientId, soy)),
    ).toEqual([]);
    expect([
      await otherLines(jeyuk),
      await otherLines(pork),
      await otherLines(squid),
    ]).toEqual(othersBefore);
    // 미리 보기의 바뀔 값 = 지운 뒤 실제 값. 추정 표시는 꺼진다 (★16)
    for (const impact of preview?.recipes ?? []) {
      expect(await recipeValues(test.db, impact.id)).toEqual({
        ...impact.after,
        carbFatEstimated: false,
      });
    }
    expect(await recipeValues(test.db, jeyuk)).toEqual({
      kcal: 616,
      proteinG: 35,
      carbG: 46,
      fatG: 31,
      carbFatEstimated: false,
    });
    expect(
      (await getStapleSettingsView(userId, test.db)).staples.some(
        (item) => item.name === "간장",
      ),
    ).toBe(false);
  });

  it("3번 예: 목살 150 g + 김치 + 영양 값이 없는 맛술 + 간장 → 간장을 지우면 칼로리 341(목살만), 김치·맛술은 0으로 빠진 재료다", async () => {
    const userId = await newSeededUser(test.db, "del-example");
    const soy = await insertIngredient(test.db, userId, {
      name: "간장",
      unit: "g",
      nutrition: SOY_NUTRITION,
    });
    const mirin = await insertIngredient(test.db, userId, {
      name: "맛술",
      unit: "ml",
    });
    const added = await addRecipe(
      userId,
      {
        slot: "dinner",
        name: "목살 간장구이",
        mainProtein: "pork",
        kcal: 500,
        proteinG: 30,
        ingredients: [
          {
            kind: "existing",
            ingredientId: await ingredientIdOf(test.db, userId, "목살"),
            amount: 150,
          },
          {
            kind: "existing",
            ingredientId: await ingredientIdOf(test.db, userId, "김치"),
            amount: null,
          },
          { kind: "existing", ingredientId: mirin, amount: 10 },
          { kind: "existing", ingredientId: soy, amount: 15 },
        ],
      },
      test.db,
    );
    if (!added.ok) throw new Error("레시피를 만들지 못했다");

    const preview = await getIngredientDeletePreview(userId, soy, test.db);
    expect(preview?.recipes).toEqual([
      expect.objectContaining({
        id: added.recipeId,
        before: { kcal: 500, proteinG: 30, carbG: null, fatG: null },
        after: { kcal: 341, proteinG: 26, carbG: 0, fatG: 25 },
        afterPerMeal: { kcal: 341, proteinG: 26 },
        zeroIngredients: ["김치", "맛술"],
      }),
    ]);
    await deleteIngredient(userId, { ingredientId: soy }, test.db);
    expect(await recipeValues(test.db, added.recipeId)).toEqual({
      kcal: 341,
      proteinG: 26,
      carbG: 0,
      fatG: 25,
      carbFatEstimated: false,
    });
  });

  it("3-1번 ★17: 남은 줄로 계산할 수 없는 레시피(김치만 남음)는 줄만 빠지고 영양 값은 그대로이며 keptCount로 센다", async () => {
    const userId = await newSeededUser(test.db, "del-kept");
    const soy = await insertIngredient(test.db, userId, {
      name: "간장",
      unit: "g",
      nutrition: SOY_NUTRITION,
    });
    const added = await addRecipe(
      userId,
      {
        slot: "snack",
        name: "김치 간장무침",
        mainProtein: null,
        kcal: 120,
        proteinG: 5,
        ingredients: [
          {
            kind: "existing",
            ingredientId: await ingredientIdOf(test.db, userId, "김치"),
            amount: null,
          },
          { kind: "existing", ingredientId: soy, amount: 10 },
        ],
      },
      test.db,
    );
    if (!added.ok) throw new Error("레시피를 만들지 못했다");

    const preview = await getIngredientDeletePreview(userId, soy, test.db);
    expect(preview?.recipes).toEqual([]);
    expect(preview?.keptRecipes).toEqual([
      expect.objectContaining({
        id: added.recipeId,
        recalculated: false,
        after: { kcal: 120, proteinG: 5, carbG: null, fatG: null },
      }),
    ]);
    expect(
      await deleteIngredient(userId, { ingredientId: soy }, test.db),
    ).toEqual({
      ok: true,
      recalculatedCount: 0,
      keptCount: 1,
    });
    expect(await recipeValues(test.db, added.recipeId)).toEqual({
      kcal: 120,
      proteinG: 5,
      carbG: null,
      fatG: null,
      carbFatEstimated: false,
    });
    expect(await linesOf(test.db, added.recipeId)).toHaveLength(1);
  });

  it("1번: 중간에 실패하면(재료 줄을 지우는 단계에서 DB 오류) 줄·영양 값·쿠팡 상품이 하나도 바뀌지 않는다", async () => {
    const { userId, soy, jeyuk } = await soyScene("del-atomic");
    const valuesBefore = await recipeValues(test.db, jeyuk);
    const linesBefore = await linesOf(test.db, jeyuk);
    await test.db.execute(
      sql.raw(`create or replace function im_fail_delete() returns trigger language plpgsql as $$
        begin raise exception 'B3-67 시험 실패'; end $$`),
    );
    await test.db.execute(
      sql.raw(`create trigger im_fail_delete before delete on ingredients for each row
        when (old.id = ${soy}) execute function im_fail_delete()`),
    );
    try {
      await expect(
        deleteIngredient(userId, { ingredientId: soy }, test.db),
      ).rejects.toThrow();
    } finally {
      await test.db.execute(
        sql.raw("drop trigger im_fail_delete on ingredients"),
      );
    }
    expect(await recipeValues(test.db, jeyuk)).toEqual(valuesBefore);
    expect(await linesOf(test.db, jeyuk)).toEqual(linesBefore);
    expect(
      await test.db
        .select({ url: ingredientCoupangProducts.url })
        .from(ingredientCoupangProducts)
        .where(eq(ingredientCoupangProducts.ingredientId, soy)),
    ).toHaveLength(1);
  });
});

describe("B3-67 3-2·4번: 지운 뒤 식단·하루 판정·장보기", () => {
  it("확정한 이번 주·지난 주의 하루 판정 숫자가 새 값으로 바뀌고 식단 칸은 그대로다. 두 주 장보기에서 간장이 사라지고 오류가 없다", async () => {
    const { userId, soy, jeyuk, pork } = await soyScene("del-week");
    const jeyukBefore = await recipeValues(test.db, jeyuk);
    const porkBefore = await recipeValues(test.db, pork);
    const wedBefore = await dayKcal(userId, WEEK, "2026-12-09");
    const lastTueBefore = await dayKcal(userId, LAST_WEEK, "2026-12-01");
    expect(
      shoppingNames(await getShoppingListViewForApp(userId, WEEK, test.db, at)),
    ).toContain("간장");

    await deleteIngredient(userId, { ingredientId: soy }, test.db);

    const jeyukAfter = await recipeValues(test.db, jeyuk);
    const porkAfter = await recipeValues(test.db, pork);
    const wedAfter = await dayKcal(userId, WEEK, "2026-12-09");
    const lastTueAfter = await dayKcal(userId, LAST_WEEK, "2026-12-01");
    expect(wedAfter.meals).toEqual(wedBefore.meals);
    expect(wedAfter.kcal).toBe(
      wedBefore.kcal - jeyukBefore.kcal + jeyukAfter.kcal,
    );
    expect(wedAfter.proteinG).toBe(
      wedBefore.proteinG - jeyukBefore.proteinG + jeyukAfter.proteinG,
    );
    expect(wedAfter.kcal).not.toBe(wedBefore.kcal);
    expect(lastTueAfter.meals).toEqual(lastTueBefore.meals);
    expect(lastTueAfter.kcal).toBe(
      lastTueBefore.kcal - porkBefore.kcal + porkAfter.kcal,
    );

    for (const weekStart of [WEEK, LAST_WEEK]) {
      const view = await getShoppingListViewForApp(
        userId,
        weekStart,
        test.db,
        at,
      );
      expect(view.list).not.toBeNull();
      expect(shoppingNames(view)).not.toContain("간장");
    }
    expect(
      (await getWeekPlanView(userId, LAST_WEEK, test.db, at)).plan?.status,
    ).toBe("confirmed");
  });
});

describe("B3-67 5·6·7번", () => {
  it("5번 ★12: 간장 하나만 든 레시피가 있으면 only_ingredient와 그 레시피 이름이 오고 아무것도 지워지지 않는다", async () => {
    const { userId, soy, jeyuk } = await soyScene("del-only");
    const added = await addRecipe(
      userId,
      {
        slot: "snack",
        name: "간장 소스",
        mainProtein: null,
        kcal: 30,
        proteinG: 2,
        ingredients: [{ kind: "existing", ingredientId: soy, amount: 30 }],
      },
      test.db,
    );
    if (!added.ok) throw new Error("레시피를 만들지 못했다");
    const jeyukLines = await linesOf(test.db, jeyuk);

    expect(
      (await getIngredientDeletePreview(userId, soy, test.db))?.blockedBy,
    ).toEqual([{ id: added.recipeId, name: "간장 소스", inTrash: false }]);
    expect(
      await deleteIngredient(userId, { ingredientId: soy }, test.db),
    ).toEqual({
      ok: false,
      reason: "only_ingredient",
      recipes: [{ id: added.recipeId, name: "간장 소스", inTrash: false }],
    });
    expect(
      await test.db
        .select({ id: ingredients.id })
        .from(ingredients)
        .where(eq(ingredients.id, soy)),
    ).toHaveLength(1);
    expect(await linesOf(test.db, jeyuk)).toEqual(jeyukLines);
    expect(await linesOf(test.db, added.recipeId)).toHaveLength(1);
  });

  it("6번 ★4: 기본 품목 김치도 지울 수 있다. 쓰는 시드 레시피에서 빠지고 다시 계산되며, 상시 재고와 장보기 재고 확인에서 사라진다", async () => {
    const userId = await newSeededUser(test.db, "del-kimchi");
    const kimchi = await ingredientIdOf(test.db, userId, "김치");
    const ansim = await recipeIdOf(test.db, userId, ANSIM);
    await insertWeekPlan(test.db, {
      userId,
      weekStart: WEEK,
      status: "confirmed",
      days: week({}),
    });
    expect(
      shoppingNames(await getShoppingListViewForApp(userId, WEEK, test.db, at)),
    ).toContain("김치");

    const preview = await getIngredientDeletePreview(userId, kimchi, test.db);
    expect(preview?.ingredient).toMatchObject({
      isFixedStaple: true,
      isStaple: true,
    });
    expect(preview?.alsoDeleted.staple).toBe(true);
    expect(preview?.blockedBy).toEqual([]);

    const result = await deleteIngredient(
      userId,
      { ingredientId: kimchi },
      test.db,
    );
    expect(result).toMatchObject({ ok: true, keptCount: 0 });
    // 소고기 안심 + 밥: 안심 150 g + 현미밥 1 + 계란 1 = 307.5 + 175 + 68 = 550.5 → 551, 28.755 + 3 + 6.46 = 38.215 → 38
    expect(await recipeValues(test.db, ansim)).toMatchObject({
      kcal: 551,
      proteinG: 38,
      carbFatEstimated: false,
    });
    expect(
      (await getStapleSettingsView(userId, test.db)).staples.some(
        (item) => item.name === "김치",
      ),
    ).toBe(false);
    const view = await getShoppingListViewForApp(userId, WEEK, test.db, at);
    expect(shoppingNames(view)).not.toContain("김치");
    expect(
      (await getIngredientManageList(userId, test.db)).ingredients.some(
        (item) => item.name === "김치",
      ),
    ).toBe(false);
  });

  it("7번: 지운 뒤 같은 이름으로 새 재료를 만들 수 있다 (C-5)", async () => {
    const { userId, soy } = await soyScene("del-rename");
    await deleteIngredient(userId, { ingredientId: soy }, test.db);
    expect(
      await createStapleIngredient(
        userId,
        { name: "간장", category: "veg_seasoning" },
        test.db,
      ),
    ).toMatchObject({ ok: true, ingredient: { name: "간장" } });
  });
});

describe("B3-67 8번: 두 사용자", () => {
  it("Y가 X의 재료 번호로 미리 보기·지우기를 부르면 없는 재료와 같고 X의 재료와 레시피 줄이 남는다", async () => {
    const { userId: x, soy, jeyuk } = await soyScene("del-x");
    const y = await newSeededUser(test.db, "del-y");
    const xLines = await linesOf(test.db, jeyuk);

    expect(await getIngredientDeletePreview(y, soy, test.db)).toBeNull();
    expect(await deleteIngredient(y, { ingredientId: soy }, test.db)).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(
      await test.db
        .select({ id: ingredients.id })
        .from(ingredients)
        .where(eq(ingredients.id, soy)),
    ).toHaveLength(1);
    expect(await linesOf(test.db, jeyuk)).toEqual(xLines);
    // X는 지울 수 있다
    expect(
      await deleteIngredient(x, { ingredientId: soy }, test.db),
    ).toMatchObject({ ok: true });
  });

  it("숫자가 아닌 번호·없는 번호는 not_found다", async () => {
    const userId = await newSeededUser(test.db, "del-bad");
    expect(
      await deleteIngredient(userId, { ingredientId: "abc" }, test.db),
    ).toEqual({ ok: false, reason: "not_found" });
    expect(await deleteIngredient(userId, {}, test.db)).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(
      await deleteIngredient(userId, { ingredientId: 999_999 }, test.db),
    ).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("재료 관리 목록 (58.2, 58.11 1번)", () => {
  it("재료마다 쓰는 레시피 수(휴지통 포함)와 분량 빈 레시피 수가 오고, 카테고리 → 이름 가나다순이다", async () => {
    const { userId } = await soyScene("list");
    const { ingredients: items } = await getIngredientManageList(
      userId,
      test.db,
    );
    expect(items).toHaveLength(24);
    expect(items.find((item) => item.name === "간장")).toEqual({
      id: expect.any(Number),
      name: "간장",
      category: "veg_seasoning",
      unit: "g",
      isStaple: true,
      isFixedStaple: false,
      recipeCount: 3,
      blankRecipeCount: 0,
    });
    expect(items.find((item) => item.name === "김치")).toMatchObject({
      unit: null,
      isFixedStaple: true,
      isStaple: true,
      recipeCount: 15,
    });
    const categories = items.map((item) => item.category);
    expect(categories).toEqual(
      [...categories].sort(
        (a, b) =>
          ["protein", "carb", "veg_seasoning"].indexOf(a) -
          ["protein", "carb", "veg_seasoning"].indexOf(b),
      ),
    );
    const protein = items
      .filter((item) => item.category === "protein")
      .map((item) => item.name);
    expect(protein).toEqual(
      [...protein].sort((a, b) => a.localeCompare(b, "ko")),
    );
  });
});
