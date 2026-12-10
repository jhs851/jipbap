import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  ingredientCoupangProducts,
  ingredients,
  recipeIngredients,
  recipes,
} from "../db/schema.ts";
import { seedUserDefaults } from "../db/seed/seed-database.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { insertApprovedUser, TEST_OWNER } from "../db/testing/test-owner.ts";
import type { UserId } from "../domain/account.ts";
import type { Slot } from "../domain/recipe.ts";
import type { Weekday } from "../domain/settings.ts";
import type { ShoppingItemView } from "../domain/shopping-list-view.ts";
import { runAssistantReadTool } from "./assistant/read-tools.ts";
import { saveCoupangProduct } from "./coupang-products.ts";
import { saveMealOut, saveMealSwap } from "./meal-change.ts";
import {
  getShoppingListViewForApp,
  saveShoppingCheck,
} from "./shopping-list.ts";
import { createStapleIngredient, setStapleIngredient } from "./staples.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";
import { getWeekPlanView } from "./week-plan.ts";

// B3-34 분량 없는 살 것 줄 (v3 C-5, Q-T3-4 B). 주는 2026-12-07(월)~12-13(일), 오늘 2026-12-02.
// X는 "맛술"(사용자가 만든 분량 없는 재료)을 상시 재고에서 뺐다. "제육볶음 + 밥"(점심)과 "닭가슴살 스테이크 + 밥"(저녁)에
// 맛술이 분량 없이 들어 있다 (티켓의 "닭갈비 + 밥"은 시드에 없어 닭가슴살 스테이크로 대신한다).

const TODAY = "2026-12-02";
const WEEK = "2026-12-07";
const WED = "2026-12-09";
const at = { today: TODAY };
const JEYUK = "제육볶음 + 밥";
const CHICKEN = "닭가슴살 스테이크 + 밥";
const SNACK = "셰이크 2스쿱 + 바나나";
const Y = "user-y-noamount" as UserId;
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
let mirin: number;

async function recipeId(slot: Slot, name: string): Promise<number> {
  const [row] = await test.db
    .select({ id: recipes.id })
    .from(recipes)
    .where(
      and(
        eq(recipes.userId, TEST_OWNER),
        inArray(recipes.meal, [
          slot,
          slot === "snack" ? "snack" : "lunch_dinner",
        ]),
        eq(recipes.name, name),
      ),
    );
  if (row === undefined) throw new Error(`없는 레시피: ${name}`);
  return row.id;
}

beforeAll(async () => {
  test = await createSeededDatabase();
  await insertApprovedUser(test.db, Y);
  await seedUserDefaults(test.db, Y);
  const made = await createStapleIngredient(
    TEST_OWNER,
    { name: "맛술", category: "veg_seasoning" },
    test.db,
  );
  if (!made.ok) throw new Error("맛술을 만들지 못했다");
  mirin = made.ingredient.id;
  for (const [slot, name] of [
    ["lunch", JEYUK],
    ["dinner", CHICKEN],
  ] as const) {
    await test.db.insert(recipeIngredients).values({
      recipeId: await recipeId(slot, name),
      ingredientId: mirin,
      amount: null,
    });
  }
});

beforeEach(async () => {
  await restoreSeededState(test);
  // restoreSeededState가 기본 품목 밖의 상시 재고를 모두 내리므로 맛술도 뺀 상태다
  await test.db
    .delete(ingredientCoupangProducts)
    .where(eq(ingredientCoupangProducts.ingredientId, mirin));
});

afterAll(async () => {
  await test.close();
});

async function confirmed(days: Partial<Record<Weekday, DaySpec>>) {
  await insertWeekPlan(test.db, {
    userId: TEST_OWNER,
    weekStart: WEEK,
    status: "confirmed",
    days: week(days),
  });
}

async function items(userId: UserId = TEST_OWNER): Promise<ShoppingItemView[]> {
  const view = await getShoppingListViewForApp(userId, WEEK, test.db, at);
  return view.list?.categories.flatMap((group) => group.items) ?? [];
}

async function mirinItems(): Promise<ShoppingItemView[]> {
  return (await items()).filter((item) => item.name === "맛술");
}

describe("B3-34 1번: 확정한 주의 장보기에 분량 없는 살 것 줄", () => {
  it("수요일 점심 제육볶음이면 맛술이 이름만 있는 한 줄로 온다 (분량·단위 없음, 재료 카테고리, 보통 줄 뒤·재고 확인 앞)", async () => {
    await confirmed({ wed: [JEYUK, SNACK, "연어 구이 + 밥"] });

    const [item] = await mirinItems();
    expect(item).toEqual({
      ingredientId: mirin,
      name: "맛술",
      category: "veg_seasoning",
      kind: "no_amount",
      unit: null,
      coupangUrl: expect.stringContaining("coupang.com"),
      coupangProduct: null,
      usages: [
        {
          date: WED,
          weekday: "wed",
          slot: "lunch",
          recipeName: JEYUK,
          amount: null,
          twoMeals: false,
        },
      ],
      haveAtHome: false,
    });
    const view = await getShoppingListViewForApp(TEST_OWNER, WEEK, test.db, at);
    const kinds = view.list?.categories
      .find((group) => group.category === "veg_seasoning")
      ?.items.map((each) => each.kind);
    const firstNoAmount = kinds?.indexOf("no_amount") ?? -1;
    expect(kinds?.slice(0, firstNoAmount).every((k) => k === "quantity")).toBe(
      true,
    );
    expect(
      kinds?.slice(firstNoAmount + 1).every((k) => k === "stock_check"),
    ).toBe(true);
  });
});

describe("B3-34 2번: 여러 번 쓰여도 한 줄", () => {
  it("제육볶음 두 번, 닭가슴살 스테이크 한 번이어도 맛술은 한 줄이고 합산 내역이 셋이다", async () => {
    await confirmed({
      mon: [JEYUK, SNACK, "연어 구이 + 밥"],
      wed: [JEYUK, SNACK, CHICKEN],
    });

    const found = await mirinItems();
    expect(found).toHaveLength(1);
    expect(found[0]?.usages.map((usage) => usage.recipeName)).toEqual([
      JEYUK,
      JEYUK,
      CHICKEN,
    ]);
  });
});

describe("B3-34 3번: 쓰지 않으면 줄이 없고, 다시 상시 재고에 넣으면 어느 주든 재고 확인", () => {
  it("맛술을 쓰는 레시피가 없으면 줄이 없다. 다시 넣으면 stock_check다", async () => {
    await confirmed({});
    expect(await mirinItems()).toEqual([]);

    await setStapleIngredient(
      TEST_OWNER,
      { ingredientId: mirin, isStaple: true },
      test.db,
    );
    expect(await mirinItems()).toEqual([
      expect.objectContaining({ kind: "stock_check", unit: null, usages: [] }),
    ]);
  });
});

describe("B3-34 4번 (경계): 외식·스킵, 확정 뒤 교체", () => {
  it("(가) 맛술을 쓰는 레시피가 외식·스킵으로 바뀐 칸에만 있으면 줄이 없다", async () => {
    await confirmed({ wed: [JEYUK, SNACK, "연어 구이 + 밥"] });
    expect(await mirinItems()).toHaveLength(1);

    expect(
      await saveMealOut(
        TEST_OWNER,
        { date: WED, slot: "lunch", kind: "eat_out" },
        test.db,
        at,
      ),
    ).toMatchObject({ ok: true });

    expect(await mirinItems()).toEqual([]);
  });

  it("확정 뒤 교체로 맛술 레시피가 빠지면 줄이 사라지고, 들어오면 생긴다", async () => {
    await confirmed({ wed: [JEYUK, SNACK, "연어 구이 + 밥"] });
    const view = await getWeekPlanView(TEST_OWNER, WEEK, test.db, at);
    const meal = view.plan?.days
      .flatMap((day) => day.meals)
      .find((each) => each.date === WED && each.slot === "lunch");
    const other =
      meal?.kind === "recipe"
        ? meal.swapCandidates.find((c) => c.recipe.name !== JEYUK)
        : undefined;
    if (other === undefined) throw new Error("교체 후보가 없다");

    await saveMealSwap(
      TEST_OWNER,
      { date: WED, slot: "lunch", recipeId: other.recipe.id },
      test.db,
      at,
    );
    expect(await mirinItems()).toEqual([]);

    // 저녁 칸에 닭가슴살 스테이크(맛술)가 들어오면 다시 생긴다
    const after = await getWeekPlanView(TEST_OWNER, WEEK, test.db, at);
    const dinner = after.plan?.days
      .flatMap((day) => day.meals)
      .find((each) => each.date === WED && each.slot === "dinner");
    const chicken =
      dinner?.kind === "recipe"
        ? dinner.swapCandidates.find((c) => c.recipe.name === CHICKEN)
        : undefined;
    if (chicken === undefined)
      throw new Error("닭가슴살 스테이크가 후보에 없다");
    await saveMealSwap(
      TEST_OWNER,
      { date: WED, slot: "dinner", recipeId: chicken.recipe.id },
      test.db,
      at,
    );
    expect(await mirinItems()).toHaveLength(1);
  });
});

describe("B3-34 5번: 쿠팡 수량 (팀 기본값: 저장한 상품이 있으면 1)", () => {
  it("상품을 저장했으면 채울 수량 1, 1개의 양은 없음", async () => {
    await confirmed({ wed: [JEYUK, SNACK, "연어 구이 + 밥"] });
    expect(
      await saveCoupangProduct(
        TEST_OWNER,
        {
          ingredientId: mirin,
          url: "https://www.coupang.com/vp/products/555",
          unitAmount: null,
        },
        test.db,
      ),
    ).toMatchObject({ ok: true });

    expect((await mirinItems())[0]?.coupangProduct).toEqual({
      url: "https://www.coupang.com/vp/products/555",
      unitAmount: null,
      productName: null,
      fillQuantity: 1,
    });
  });

  it("저장한 상품이 없으면 쿠팡 검색이고 검색어에 무게·용량이 붙지 않는다", async () => {
    await confirmed({ wed: [JEYUK, SNACK, "연어 구이 + 밥"] });
    const [item] = await mirinItems();
    expect(item?.coupangProduct).toBeNull();
    expect(decodeURIComponent(item?.coupangUrl ?? "")).toContain("q=맛술");
    expect(decodeURIComponent(item?.coupangUrl ?? "")).not.toMatch(/맛술\s/);
  });
});

describe("B3-34 6번: 집에 있음 체크", () => {
  it("보통 줄처럼 저장·해제된다", async () => {
    await confirmed({ wed: [JEYUK, SNACK, "연어 구이 + 밥"] });
    const check = (haveAtHome: boolean) =>
      saveShoppingCheck(
        TEST_OWNER,
        { weekStart: WEEK, ingredientId: mirin, haveAtHome },
        test.db,
        at,
      );

    expect(await check(true)).toEqual({ ok: true });
    expect((await mirinItems())[0]?.haveAtHome).toBe(true);
    expect(await check(false)).toEqual({ ok: true });
    expect((await mirinItems())[0]?.haveAtHome).toBe(false);
  });
});

describe("B3-34 7번: 시드 분량 없는 재료 5개와 모두 상시 재고인 사용자", () => {
  it("기본 품목은 재고 확인이고, 맛술을 다시 넣으면 분량 없는 살 것 줄이 하나도 없다", async () => {
    await setStapleIngredient(
      TEST_OWNER,
      { ingredientId: mirin, isStaple: true },
      test.db,
    );
    await confirmed({ wed: [JEYUK, SNACK, CHICKEN] });

    const all = await items();
    expect(all.filter((item) => item.kind === "no_amount")).toEqual([]);
    for (const name of [
      "김치",
      "다진마늘",
      "고추장",
      "올리브유",
      "소금·후추",
    ]) {
      expect(all.find((item) => item.name === name)).toMatchObject({
        kind: "stock_check",
      });
    }
  });
});

describe("B3-34 8번: 대화가 읽는 장보기", () => {
  it("read_shopping_list: 맛술은 kind no_amount이고 분량·살 양 숫자가 없다", async () => {
    await confirmed({ wed: [JEYUK, SNACK, "연어 구이 + 밥"] });
    const result = await runAssistantReadTool(
      "read_shopping_list",
      { weekStart: WEEK },
      { userId: TEST_OWNER, today: TODAY, db: test.db },
    );
    const list = result.ok
      ? (result.data as { list: Record<string, unknown>[] }).list
      : [];

    expect(list.find((item) => item.name === "맛술")).toEqual({
      name: "맛술",
      category: "veg_seasoning",
      kind: "no_amount",
      haveAtHome: false,
    });
  });
});

describe("B3-34 11번: 다른 사용자", () => {
  it("Y의 장보기에 X의 맛술이 없다 (Y는 같은 주에 같은 메뉴를 확정함)", async () => {
    await confirmed({ wed: [JEYUK, SNACK, CHICKEN] });
    await insertWeekPlan(test.db, {
      userId: Y,
      weekStart: WEEK,
      status: "confirmed",
      days: week({ wed: [JEYUK, SNACK, CHICKEN] }),
    });

    expect((await items(Y)).map((item) => item.name)).not.toContain("맛술");
    expect(await mirinItems()).toHaveLength(1);
  });
});
