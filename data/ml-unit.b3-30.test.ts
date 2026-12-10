import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  ingredientCoupangProducts,
  ingredients,
  recipeIngredients,
  recipes,
} from "../db/schema.ts";
import { SEED_INGREDIENTS } from "../db/seed/ingredients.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { TEST_OWNER } from "../db/testing/test-owner.ts";
import type { Weekday } from "../domain/settings.ts";
import type { ShoppingItemView } from "../domain/shopping-list-view.ts";
import { runAssistantReadTool } from "./assistant/read-tools.ts";
import { saveCoupangProduct } from "./coupang-products.ts";
import {
  addRecipe,
  estimateRecipeFormNutrition,
  getRecipeFormIngredients,
} from "./recipes.ts";
import { getShoppingListViewForApp } from "./shopping-list.ts";
import { setStapleIngredient } from "./staples.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";

// B3-30 ml 단위 (v3 C-6, decisions 291행). DB 쪽: ml 재료 만들기, 장보기 합산, 상시 재고, 쿠팡 상품 1개의 양, 대화 읽기 도구.
// 오늘 2026-12-02(수), 이번 주 11-30을 확정한다. 참기름(ml)을 월·화·수 점심 레시피에 15·30·45 ml 넣는다.

const TODAY = "2026-12-02";
const THIS_WEEK = "2026-11-30";
const SNACK = "셰이크 2스쿱 + 바나나";
const JEYUK = "제육볶음 + 밥";
const MOKSAL = "돼지 목살 구이 + 밥";
const TOFU = "두부 김치찌개 + 밥";
const DAY: DaySpec = ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"];
const DAYS: Record<Weekday, DaySpec> = {
  mon: [JEYUK, SNACK, "연어 구이 + 밥"],
  tue: [MOKSAL, SNACK, "연어 구이 + 밥"],
  wed: [TOFU, SNACK, "연어 구이 + 밥"],
  thu: DAY,
  fri: DAY,
  sat: DAY,
  sun: ["cheat", SNACK, "연어 구이 + 밥"],
};

let test: TestDatabase;
let sesameOil: number;

beforeAll(async () => {
  test = await createSeededDatabase();
  // 레시피 폼의 새 재료 줄로 ml 재료를 만든다 (1번)
  const [rice] = await test.db
    .select({ id: ingredients.id })
    .from(ingredients)
    .where(
      and(eq(ingredients.userId, TEST_OWNER), eq(ingredients.name, "현미밥")),
    );
  const added = await addRecipe(
    TEST_OWNER,
    {
      slot: "dinner",
      name: "참기름 확인용",
      mainProtein: "chicken",
      kcal: 700,
      proteinG: 60,
      ingredients: [
        { kind: "existing", ingredientId: rice?.id ?? 0, amount: 1 },
        {
          kind: "new",
          name: "참기름",
          category: "veg_seasoning",
          unit: "ml",
          coupangQuery: null,
          amount: 15,
          nutrition: { kcal: 884, proteinG: 0, carbG: 0, fatG: 100 },
          nutritionSource: "직접 입력",
        },
      ],
    },
    test.db,
  );
  expect(added).toMatchObject({ ok: true });
  const [oil] = await test.db
    .select({ id: ingredients.id })
    .from(ingredients)
    .where(
      and(eq(ingredients.userId, TEST_OWNER), eq(ingredients.name, "참기름")),
    );
  sesameOil = oil?.id ?? 0;
  // 월·화·수 점심 레시피에 15·30·45 ml
  for (const [name, amount] of [
    [JEYUK, 15],
    [MOKSAL, 30],
    [TOFU, 45],
  ] as const) {
    const [recipe] = await test.db
      .select({ id: recipes.id })
      .from(recipes)
      .where(
        and(
          eq(recipes.userId, TEST_OWNER),
          inArray(recipes.meal, ["lunch", "lunch_dinner"]),
          eq(recipes.name, name),
        ),
      );
    await test.db
      .insert(recipeIngredients)
      .values({ recipeId: recipe?.id ?? 0, ingredientId: sesameOil, amount });
  }
});

beforeEach(async () => {
  await restoreSeededState(test);
  await test.db
    .delete(ingredientCoupangProducts)
    .where(eq(ingredientCoupangProducts.ingredientId, sesameOil));
  await insertWeekPlan(test.db, {
    userId: TEST_OWNER,
    weekStart: THIS_WEEK,
    status: "confirmed",
    days: DAYS,
  });
});

afterAll(async () => {
  await test.close();
});

async function oilItem(): Promise<ShoppingItemView | undefined> {
  const view = await getShoppingListViewForApp(TEST_OWNER, THIS_WEEK, test.db, {
    today: TODAY,
  });
  return view.list?.categories
    .flatMap((group) => group.items)
    .find((item) => item.name === "참기름");
}

describe("B3-30 1번: ml 재료를 만들 수 있다", () => {
  it("시드 재료의 단위는 바뀌지 않았다 (ml 시드 재료가 없다)", () => {
    expect(SEED_INGREDIENTS.filter((item) => item.unit === "ml")).toEqual([]);
  });

  it("레시피 폼 재료 목록에 단위 ml, 기준 100 ml로 온다", async () => {
    const oil = (await getRecipeFormIngredients(TEST_OWNER, test.db)).find(
      (item) => item.name === "참기름",
    );
    expect(oil).toMatchObject({
      unit: "ml",
      noAmount: false,
      nutrition: {
        kcal: 884,
        fatG: 100,
        basis: { amount: 100, unit: "ml" },
      },
    });
  });

  it("재료로 계산: 참기름 30 ml는 100 ml당 값 × 0.3 (265.2 → 265 kcal)", async () => {
    expect(
      await estimateRecipeFormNutrition(
        TEST_OWNER,
        {
          ingredients: [
            { kind: "existing", ingredientId: sesameOil, amount: 30 },
          ],
        },
        test.db,
      ),
    ).toMatchObject({ ok: true, estimate: { kcal: 265, fatG: 30 } });
  });
});

describe("B3-30 3번: 장보기 합산", () => {
  it("15·30·45 ml를 쓰는 확정 식단이면 참기름 90 ml 한 줄이다", async () => {
    expect(await oilItem()).toMatchObject({
      kind: "quantity",
      unit: "ml",
      neededAmount: 90,
      purchase: { amount: 90, packs: null },
      // 5번: ml 재료의 검색어에는 무게가 붙지 않는다
      coupangUrl: expect.not.stringContaining("ml"),
    });
  });

  it("상시 재고면 재고 확인이고 채울 수량이 없다", async () => {
    await setStapleIngredient(
      TEST_OWNER,
      { ingredientId: sesameOil, isStaple: true },
      test.db,
    );
    await saveCoupangProduct(
      TEST_OWNER,
      {
        ingredientId: sesameOil,
        url: "https://www.coupang.com/vp/products/77",
        unitAmount: 500,
      },
      test.db,
    );

    expect(await oilItem()).toMatchObject({
      kind: "stock_check",
      unit: "ml",
      coupangProduct: { unitAmount: 500, fillQuantity: null },
    });
  });
});

describe("B3-30 4·6번: 쿠팡 상품 1개의 양은 ml 값 그대로, 채울 수량은 90% 규칙", () => {
  it("1개의 양 500 ml를 저장하면 500으로 남고, 90 ml면 채울 수량 1", async () => {
    expect(
      await saveCoupangProduct(
        TEST_OWNER,
        {
          ingredientId: sesameOil,
          url: "https://www.coupang.com/vp/products/77",
          unitAmount: 500,
        },
        test.db,
      ),
    ).toEqual({
      ok: true,
      product: {
        url: "https://www.coupang.com/vp/products/77",
        unitAmount: 500,
        productName: null,
      },
    });

    expect((await oilItem())?.coupangProduct).toEqual({
      url: "https://www.coupang.com/vp/products/77",
      unitAmount: 500,
      productName: null,
      fillQuantity: 1,
    });
  });

  it("1개의 양 50 ml면 90 ml에 2개 (100 ml ≥ 81 ml), 1개는 모자람", async () => {
    await saveCoupangProduct(
      TEST_OWNER,
      {
        ingredientId: sesameOil,
        url: "https://www.coupang.com/vp/products/77",
        unitAmount: 50,
      },
      test.db,
    );
    expect((await oilItem())?.coupangProduct?.fillQuantity).toBe(2);
  });
});

describe("B3-30 7번: 대화가 읽는 장보기에 ml 재료가 단위와 함께 온다", () => {
  it("read_shopping_list: 참기름 90 ml", async () => {
    const result = await runAssistantReadTool(
      "read_shopping_list",
      { weekStart: THIS_WEEK },
      { userId: TEST_OWNER, today: TODAY, db: test.db },
    );
    expect(result.ok).toBe(true);
    const list = result.ok
      ? (result.data as { list: { name: string }[] }).list
      : [];
    expect(list.find((item) => item.name === "참기름")).toMatchObject({
      kind: "quantity",
      unit: "ml",
      neededAmount: 90,
    });
  });
});
