import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  ingredients,
  planItems,
  shoppingChecks,
  weeklyPlans,
} from "../db/schema.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { TEST_OWNER } from "../db/testing/test-owner.ts";
import type { Weekday } from "../domain/settings.ts";
import type { ShoppingItemView } from "../domain/shopping-list-view.ts";
import { addRecipe, getRecipeFormIngredients } from "./recipes.ts";
import {
  getShoppingListViewForApp,
  saveShoppingCheck,
} from "./shopping-list.ts";
import { getStapleSettingsView, setStapleIngredient } from "./staples.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";

// B-23 상시 재고 품목 추가·해제 저장. 메모리 DB(PGlite)에 마이그레이션과 시드를 적용한 뒤 검사한다.
// 장보기 결과는 장보기 화면이 부르는 getShoppingListViewForApp(TEST_OWNER, B-16)로, 레시피 폼은 B-18 함수로 확인한다.
// 오늘은 2026-12-02(수), 식단은 이번 주(2026-11-30 주)의 확정 식단이다.

const TODAY = "2026-12-02";
const THIS_WEEK = "2026-11-30";

/** 양파는 점심 "제육볶음 + 밥"에 1개씩 7끼, 단백질 파우더는 간식 "셰이크 2스쿱 + 바나나"에 2스쿱씩 7번. */
const DAY: DaySpec = [
  "제육볶음 + 밥",
  "셰이크 2스쿱 + 바나나",
  "연어 구이 + 밥",
];
const DAYS: Record<Weekday, DaySpec> = {
  mon: DAY,
  tue: DAY,
  wed: DAY,
  thu: DAY,
  fri: DAY,
  sat: DAY,
  sun: DAY,
};

const FIXED_FIVE = ["김치", "다진마늘", "고추장", "올리브유", "소금·후추"];

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});

beforeEach(async () => {
  await restoreSeededState(test);
});

afterAll(async () => {
  await test.close();
});

async function ingredientId(name: string): Promise<number> {
  const [row] = await test.db
    .select({ id: ingredients.id })
    .from(ingredients)
    .where(eq(ingredients.name, name));
  if (row === undefined) throw new Error(`재료가 없다: ${name}`);
  return row.id;
}

async function setStaple(name: string, isStaple: boolean) {
  return setStapleIngredient(
    TEST_OWNER,
    { ingredientId: await ingredientId(name), isStaple },
    test.db,
  );
}

async function insertConfirmedWeek() {
  await insertWeekPlan(test.db, {
    weekStart: THIS_WEEK,
    status: "confirmed",
    days: DAYS,
  });
}

async function shoppingItem(name: string): Promise<ShoppingItemView> {
  const view = await getShoppingListViewForApp(TEST_OWNER, THIS_WEEK, test.db, {
    today: TODAY,
  });
  if (view.list === null) throw new Error("확정된 식단의 목록이 나와야 한다");
  const item = view.list.categories
    .flatMap((group) => group.items)
    .find((each) => each.name === name);
  if (item === undefined) throw new Error(`장보기에 없다: ${name}`);
  return item;
}

async function stapleNames(): Promise<string[]> {
  return (await getStapleSettingsView(TEST_OWNER, test.db)).staples.map(
    (item) => item.name,
  );
}

/** 상시 재고 칸 전부. 거절됐을 때 아무것도 바뀌지 않았는지 보는 데 쓴다. */
async function allStapleFlags() {
  return test.db
    .select({ id: ingredients.id, isStaple: ingredients.isStaple })
    .from(ingredients)
    .orderBy(ingredients.id);
}

describe("B-23 1번 (N5): 시드 직후 상시 재고 품목은 6개이고 해제할 수 있는지가 함께 온다", () => {
  it("분량 없는 5개(해제 불가)가 재료 순서로 먼저, 그 뒤에 단백질 파우더(해제 가능)", async () => {
    const { staples } = await getStapleSettingsView(TEST_OWNER, test.db);
    expect(staples.map(({ name, removable }) => ({ name, removable }))).toEqual(
      [
        ...FIXED_FIVE.map((name) => ({ name, removable: false })),
        { name: "단백질 파우더", removable: true },
      ],
    );
  });
});

describe("B-23 2번: 추가할 수 있는 재료는 상시 재고가 아닌 17개다", () => {
  it("양파가 있고 상시 재고 6개는 없다. 이름 가나다순이다", async () => {
    const { options } = await getStapleSettingsView(TEST_OWNER, test.db);
    const names = options.map((option) => option.name);
    expect(names).toHaveLength(17);
    expect(names).toContain("양파");
    for (const staple of [...FIXED_FIVE, "단백질 파우더"]) {
      expect(names).not.toContain(staple);
    }
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "ko")));
  });
});

describe("B-23 3·4번: 양파를 추가하면 '재고 확인', 해제하면 수량으로 돌아온다", () => {
  it("추가하면 해제할 수 있는 품목으로 목록에 있고 선택 칸에서 빠진다", async () => {
    expect(await setStaple("양파", true)).toEqual({ ok: true, isStaple: true });

    const view = await getStapleSettingsView(TEST_OWNER, test.db);
    expect(view.staples.find((item) => item.name === "양파")).toMatchObject({
      removable: true,
    });
    expect(view.options.map((option) => option.name)).not.toContain("양파");
  });

  it("해제할 수 있는 품목은 이름 가나다순으로 5개 뒤에 온다 (docs/design.md 5.5)", async () => {
    await setStaple("양파", true);
    await setStaple("계란", true);
    expect(await stapleNames()).toEqual([
      ...FIXED_FIVE,
      "계란",
      "단백질 파우더",
      "양파",
    ]);
  });

  it("양파가 든 확정 식단을 합산하면 추가 뒤에는 '재고 확인', 해제 뒤에는 수량 7개다", async () => {
    await insertConfirmedWeek();
    expect(await shoppingItem("양파")).toMatchObject({
      kind: "quantity",
      neededAmount: 7,
    });

    await setStaple("양파", true);
    expect(await shoppingItem("양파")).toMatchObject({ kind: "stock_check" });

    expect(await setStaple("양파", false)).toEqual({
      ok: true,
      isStaple: false,
    });
    expect(await stapleNames()).not.toContain("양파");
    expect(await shoppingItem("양파")).toMatchObject({
      kind: "quantity",
      unit: "개",
      neededAmount: 7,
      purchase: { amount: 7 },
    });
  });
});

describe("B-23 5번 (N5): 분량 없는 5개는 해제할 수 없다", () => {
  it.each(FIXED_FIVE)(
    "%s 해제는 not_removable로 거절되고 상시 재고 그대로다",
    async (name) => {
      const before = await allStapleFlags();
      expect(await setStaple(name, false)).toEqual({
        ok: false,
        reason: "not_removable",
      });
      expect(await allStapleFlags()).toEqual(before);
      expect(await stapleNames()).toContain(name);
    },
  );
});

describe("B-23 6번 (N5): 단백질 파우더는 해제할 수 있다", () => {
  it("해제하면 스쿱 수 합계(2스쿱 × 7)로 나오고, 다시 추가하면 '재고 확인'이다", async () => {
    await insertConfirmedWeek();
    expect(await shoppingItem("단백질 파우더")).toMatchObject({
      kind: "stock_check",
    });

    expect(await setStaple("단백질 파우더", false)).toEqual({
      ok: true,
      isStaple: false,
    });
    expect(await shoppingItem("단백질 파우더")).toMatchObject({
      kind: "quantity",
      unit: "스쿱",
      neededAmount: 14,
    });

    expect(await setStaple("단백질 파우더", true)).toEqual({
      ok: true,
      isStaple: true,
    });
    expect(await shoppingItem("단백질 파우더")).toMatchObject({
      kind: "stock_check",
    });
  });
});

describe("B-23 7번: 이미 상시 재고인 품목이나 없는 재료를 추가해도 목록이 바뀌지 않는다", () => {
  it("이미 상시 재고인 단백질 파우더와 김치를 다시 추가하면 ok이고 그대로다 (중복 없음)", async () => {
    const before = await getStapleSettingsView(TEST_OWNER, test.db);
    expect(await setStaple("단백질 파우더", true)).toEqual({
      ok: true,
      isStaple: true,
    });
    expect(await setStaple("김치", true)).toEqual({ ok: true, isStaple: true });
    expect(await getStapleSettingsView(TEST_OWNER, test.db)).toEqual(before);
  });

  it("같은 품목을 두 번 추가해도 한 줄이다", async () => {
    await setStaple("양파", true);
    await setStaple("양파", true);
    expect(
      (await stapleNames()).filter((name) => name === "양파"),
    ).toHaveLength(1);
  });

  it("없는 재료는 unknown_ingredient이고 아무것도 바뀌지 않는다", async () => {
    const before = await allStapleFlags();
    expect(
      await setStapleIngredient(
        TEST_OWNER,
        { ingredientId: 999_999, isStaple: true },
        test.db,
      ),
    ).toEqual({ ok: false, reason: "unknown_ingredient" });
    expect(await allStapleFlags()).toEqual(before);
  });

  it("상시 재고가 아닌 품목을 해제해도 ok이고 그대로다", async () => {
    const before = await allStapleFlags();
    expect(await setStaple("양파", false)).toEqual({
      ok: true,
      isStaple: false,
    });
    expect(await allStapleFlags()).toEqual(before);
  });

  it("id가 양의 정수가 아니거나 isStaple이 참/거짓이 아니면 invalid_input이다", async () => {
    const before = await allStapleFlags();
    for (const input of [
      null,
      {},
      { ingredientId: 0, isStaple: true },
      { ingredientId: 1.5, isStaple: true },
      { ingredientId: "abc", isStaple: true },
      { ingredientId: 1, isStaple: "true" },
    ]) {
      expect(
        await setStapleIngredient(TEST_OWNER, input, test.db),
        JSON.stringify(input),
      ).toEqual({ ok: false, reason: "invalid_input" });
    }
    expect(await allStapleFlags()).toEqual(before);
  });

  it('선택 칸의 글자 값("12")도 id로 받는다', async () => {
    const onion = await ingredientId("양파");
    expect(
      await setStapleIngredient(
        TEST_OWNER,
        { ingredientId: String(onion), isStaple: true },
        test.db,
      ),
    ).toEqual({ ok: true, isStaple: true });
    expect(await stapleNames()).toContain("양파");
  });
});

describe("B-23 8번: 추가·해제는 저장된 식단과 '집에 있음' 체크를 바꾸지 않는다", () => {
  it("메뉴와 체크가 그대로다", async () => {
    await insertConfirmedWeek();
    const onion = await ingredientId("양파");
    expect(
      await saveShoppingCheck(
        TEST_OWNER,
        { weekStart: THIS_WEEK, ingredientId: onion, haveAtHome: true },
        test.db,
        { today: TODAY },
      ),
    ).toEqual({ ok: true });

    async function saved() {
      return {
        plans: await test.db.select().from(weeklyPlans),
        items: await test.db.select().from(planItems).orderBy(planItems.id),
        checks: await test.db.select().from(shoppingChecks),
      };
    }
    const before = await saved();

    await setStaple("양파", true);
    await setStaple("단백질 파우더", false);
    await setStaple("양파", false);

    expect(await saved()).toEqual(before);
    expect(await shoppingItem("양파")).toMatchObject({
      kind: "quantity",
      haveAtHome: true,
    });
  });
});

describe("B-23 9번 (B-18 11·12번, 2026-11-29 결정): 상시 재고로 추가해도 레시피에는 분량을 받는다", () => {
  it("양파를 추가해도 레시피 폼 재료 목록에서 noAmount가 아니고, 분량을 비운 저장은 거절된다. 해제 뒤 합산은 수량이다", async () => {
    await insertConfirmedWeek();
    await setStaple("양파", true);

    const options = await getRecipeFormIngredients(TEST_OWNER, test.db);
    expect(options.find((option) => option.name === "양파")).toMatchObject({
      noAmount: false,
      unit: "개",
    });
    expect(
      options
        .filter((option) => option.noAmount)
        .map((option) => option.name)
        .sort(),
    ).toEqual([...FIXED_FIVE].sort());

    const result = await addRecipe(
      TEST_OWNER,
      {
        slot: "dinner",
        name: "양파 분량 없는 레시피",
        mainProtein: "chicken",
        kcal: "700",
        proteinG: "60",
        ingredients: [
          {
            kind: "existing",
            ingredientId: await ingredientId("닭가슴살"),
            amount: "200",
          },
          {
            kind: "existing",
            ingredientId: await ingredientId("양파"),
            amount: "",
          },
        ],
      },
      test.db,
    );
    expect(result).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [],
      lineErrors: [{ line: 1, field: "amount", code: "required" }],
      carbFatErrors: [],
      lineNutritionErrors: [],
      stepsErrors: [],
      mealsErrors: [],
    });

    await setStaple("양파", false);
    expect(await shoppingItem("양파")).toMatchObject({
      kind: "quantity",
      neededAmount: 7,
    });
  });
});
