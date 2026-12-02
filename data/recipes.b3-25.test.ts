import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ingredients, recipes, settings, weeklyPlans } from "../db/schema.ts";
import { seedUserDefaults } from "../db/seed/seed-database.ts";
import { SEED_SETTINGS } from "../db/seed/settings.ts";
import { insertWeekPlan } from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import {
  insertApprovedUser,
  seedTestOwner,
  TEST_OWNER,
} from "../db/testing/test-owner.ts";
import type { UserId } from "../domain/account.ts";
import { generateWeekPlan } from "../domain/generate-week-plan.ts";
import { perMealValue } from "../domain/recipe.ts";
import type { RecipeFormInput } from "../domain/recipe-input.ts";
import { getRecipeTrashView, setRecipeHidden } from "./recipe-trash.ts";
import {
  addRecipe,
  estimateRecipeFormNutrition,
  getRecipeEditView,
  getRecipeListView,
  updateRecipe,
} from "./recipes.ts";
import { getShoppingListViewForApp } from "./shopping-list.ts";
import { createSeededDatabase } from "./testing/seeded-database.ts";
import { confirmWeekPlan, getWeekPlanView } from "./week-plan.ts";
import { loadRecipePool } from "./week-store.ts";

// B3-25 두 끼 레시피: 표시·영양·장보기. 레시피에 넣는 값은 두 끼 몫이고, 한 끼 몫(반)이 하루 합계·판정·목록에 쓰인다.
// 오늘은 2026-12-02(수), 이번 주는 2026-11-30(월)~12-06(일).

const TODAY = "2026-12-02";
const THIS_WEEK = "2026-11-30";
const KIMCHI_STEW = "두부 김치찌개 + 밥";
const Y = "user-y" as UserId;

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
  await insertApprovedUser(test.db, Y);
});

beforeEach(async () => {
  await test.db.delete(weeklyPlans);
  await test.db.delete(recipes);
  await test.db.delete(ingredients);
  await seedTestOwner(test.db);
  await seedUserDefaults(test.db, Y);
  await test.db.update(settings).set(SEED_SETTINGS);
});

afterAll(async () => {
  await test.close();
});

async function recipeIdOf(name: string, owner: UserId = TEST_OWNER) {
  const [row] = await test.db
    .select({ id: recipes.id })
    .from(recipes)
    .where(and(eq(recipes.userId, owner), eq(recipes.name, name)));
  if (row === undefined) throw new Error(`레시피가 없다: ${name}`);
  return row.id;
}

/** 수정 폼에 지금 값을 채운 입력 (앱이 보내는 것과 같다). */
async function editInputOf(recipeId: number) {
  const view = await getRecipeEditView(TEST_OWNER, recipeId, test.db);
  if (view === null) throw new Error("레시피가 없다");
  const { recipe } = view;
  return {
    recipeId,
    name: recipe.name,
    mainProtein: recipe.mainProtein,
    kcal: recipe.kcal,
    proteinG: recipe.proteinG,
    ingredients: recipe.lines.map((line) => ({
      kind: "existing" as const,
      ingredientId: line.ingredientId,
      amount: line.amount,
    })),
  } satisfies RecipeFormInput & { recipeId: number };
}

/** 두부 김치찌개를 두 끼 레시피(두 끼 몫 1,400 kcal·100 g, 재료 두 배)로 바꾼다. */
async function makeStewTwoMeals(kcal = 1400, proteinG = 100) {
  const id = await recipeIdOf(KIMCHI_STEW);
  const input = await editInputOf(id);
  const result = await updateRecipe(
    TEST_OWNER,
    {
      ...input,
      twoMeals: true,
      kcal,
      proteinG,
      ingredients: input.ingredients.map((line) => ({
        ...line,
        amount: line.amount === null ? null : line.amount * 2,
      })),
    },
    test.db,
  );
  expect(result).toMatchObject({ ok: true });
  return id;
}

describe("B3-25 1번: 두 끼 표시를 켜고 끈다", () => {
  it("기본 레시피는 모두 꺼짐이고, 점심·저녁 레시피는 켜고 끌 수 있다", async () => {
    const view = await getRecipeListView(TEST_OWNER, test.db);
    expect(
      view.sections?.flatMap((section) =>
        section.recipes.map((recipe) => recipe.twoMeals),
      ),
    ).toEqual(Array(19).fill(false));

    const id = await makeStewTwoMeals();
    expect(
      (await getRecipeEditView(TEST_OWNER, id, test.db))?.recipe.twoMeals,
    ).toBe(true);
    const off = await updateRecipe(
      TEST_OWNER,
      { ...(await editInputOf(id)), twoMeals: false },
      test.db,
    );
    expect(off).toMatchObject({ ok: true });
    expect(
      (await getRecipeEditView(TEST_OWNER, id, test.db))?.recipe.twoMeals,
    ).toBe(false);
  });

  it("수정에서 twoMeals를 생략하면 지금 값 그대로다", async () => {
    const id = await makeStewTwoMeals();
    await updateRecipe(
      TEST_OWNER,
      { ...(await editInputOf(id)), kcal: 1380 },
      test.db,
    );
    expect(
      (await getRecipeEditView(TEST_OWNER, id, test.db))?.recipe.twoMeals,
    ).toBe(true);
  });

  it("간식에 켜면 mealsErrors의 twoMeals not_allowed, 참/거짓이 아니면 invalid_choice이고 저장되지 않는다", async () => {
    const shake = await recipeIdOf("셰이크 2스쿱 + 바나나");
    expect(
      await updateRecipe(
        TEST_OWNER,
        { ...(await editInputOf(shake)), twoMeals: true },
        test.db,
      ),
    ).toMatchObject({
      ok: false,
      reason: "invalid_input",
      mealsErrors: [{ field: "twoMeals", code: "not_allowed" }],
    });
    const stew = await recipeIdOf(KIMCHI_STEW);
    expect(
      await updateRecipe(
        TEST_OWNER,
        {
          ...(await editInputOf(stew)),
          twoMeals: "yes" as unknown as boolean,
        },
        test.db,
      ),
    ).toMatchObject({
      ok: false,
      mealsErrors: [{ field: "twoMeals", code: "invalid_choice" }],
    });
    expect(
      (await getRecipeEditView(TEST_OWNER, stew, test.db))?.recipe.twoMeals,
    ).toBe(false);
  });

  it("새 간식 레시피를 두 끼로 추가하면 거절된다", async () => {
    const result = await addRecipe(
      TEST_OWNER,
      {
        meals: ["snack"],
        twoMeals: true,
        name: "요거트",
        mainProtein: null,
        kcal: 200,
        proteinG: 20,
        ingredients: [
          {
            kind: "existing",
            ingredientId: (await editInputOf(await recipeIdOf(KIMCHI_STEW)))
              .ingredients[0].ingredientId,
            amount: 1,
          },
        ],
      },
      test.db,
    );
    expect(result).toMatchObject({
      ok: false,
      mealsErrors: [{ field: "twoMeals", code: "not_allowed" }],
    });
  });
});

describe("B3-25 2번: 한 끼 몫 영양", () => {
  it("1,400 kcal·100 g이면 목록·한 개 읽기의 perMeal, 레시피 풀(생성·판정·조합 수)이 700 kcal·50 g이다", async () => {
    const id = await makeStewTwoMeals();
    const view = await getRecipeListView(TEST_OWNER, test.db);
    const item = view.sections
      ?.flatMap((section) => section.recipes)
      .find((recipe) => recipe.id === id);
    expect(item).toMatchObject({
      kcal: 1400,
      proteinG: 100,
      twoMeals: true,
      perMeal: { kcal: 700, proteinG: 50 },
    });
    expect(
      (await getRecipeEditView(TEST_OWNER, id, test.db))?.recipe.perMeal,
    ).toMatchObject({ kcal: 700, proteinG: 50 });
    const pool = await loadRecipePool(test.db, TEST_OWNER);
    expect(pool.find((recipe) => recipe.id === id)).toMatchObject({
      kcal: 700,
      proteinG: 50,
      twoMeals: true,
    });
  });

  it("반올림: 1,401 kcal → 701, 단백질 101 g → 51 (.5는 올림), 짝수는 그대로 반", () => {
    expect(perMealValue(1401, true)).toBe(701);
    expect(perMealValue(101, true)).toBe(51);
    expect(perMealValue(1400, true)).toBe(700);
    expect(perMealValue(1, true)).toBe(1);
    expect(perMealValue(1401, false)).toBe(1401);
    expect(perMealValue(null, true)).toBeNull();
  });

  it("목표 범위 경고는 한 끼 몫으로 판정한다: 1,400 kcal·100 g(한 끼 700·50)은 경고가 없다", async () => {
    const id = await recipeIdOf(KIMCHI_STEW);
    const input = await editInputOf(id);
    const result = await updateRecipe(
      TEST_OWNER,
      { ...input, twoMeals: true, kcal: 1400, proteinG: 100 },
      test.db,
    );
    expect(result).toEqual({ ok: true, recipeId: id, warnings: [] });
    // 두 끼가 아니면 1,400은 두 끼니 모두 높음
    const plain = await updateRecipe(
      TEST_OWNER,
      { ...input, twoMeals: false, kcal: 1400, proteinG: 100 },
      test.db,
    );
    expect(plain).toMatchObject({ ok: true });
    expect(
      plain.ok ? plain.warnings?.map((w) => `${w.field}/${w.slot}`) : [],
    ).toEqual([
      "kcal/lunch",
      "kcal/dinner",
      "proteinG/lunch",
      "proteinG/dinner",
    ]);
  });

  it("재료로 계산은 두 끼 몫 합계와 한 끼 몫(perMeal)을 함께 준다", async () => {
    const input = await editInputOf(await recipeIdOf(KIMCHI_STEW));
    const result = await estimateRecipeFormNutrition(
      TEST_OWNER,
      { ingredients: input.ingredients },
      test.db,
    );
    if (!result.ok) throw new Error("계산돼야 한다");
    expect(result.estimate.perMeal).toEqual({
      kcal: perMealValue(result.estimate.kcal, true),
      proteinG: perMealValue(result.estimate.proteinG, true),
      carbG: perMealValue(result.estimate.carbG, true),
      fatG: perMealValue(result.estimate.fatG, true),
    });
  });

  it("식단 칸과 하루 합계에 한 끼 몫이 들어간다 (화요일 점심이 두부 김치찌개)", async () => {
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: THIS_WEEK,
      days: weekWithStewOnTuesday(),
    });
    const before = await getWeekPlanView(TEST_OWNER, THIS_WEEK, test.db, {
      today: TODAY,
    });
    const id = await makeStewTwoMeals(1400, 100);
    const after = await getWeekPlanView(TEST_OWNER, THIS_WEEK, test.db, {
      today: TODAY,
    });
    const tuesday = (view: typeof after) =>
      view.plan?.days.find((day) => day.date === "2026-12-01");
    const lunch = tuesday(after)?.meals.find((meal) => meal.slot === "lunch");
    expect(lunch?.recipe).toMatchObject({
      id,
      kcal: 700,
      proteinG: 50,
      twoMeals: true,
    });
    // 원래 두부 김치찌개는 SPEC 4장 값. 하루 합계는 (700 - 원래 kcal)만큼 바뀐다
    const original = tuesday(before)?.meals.find(
      (meal) => meal.slot === "lunch",
    );
    expect(
      (tuesday(after)?.verdict.kcal ?? 0) -
        (tuesday(before)?.verdict.kcal ?? 0),
    ).toBe(700 - (original?.recipe?.kcal ?? 0));
  });
});

/** 화요일 점심과 목요일 저녁에 두부 김치찌개가 든, 규칙을 지키는 한 주. */
function weekWithStewOnTuesday() {
  const shake = "셰이크 2스쿱 + 바나나";
  return {
    mon: ["소고기 등심 + 밥", shake, "돼지 목살 구이 + 밥"],
    tue: [KIMCHI_STEW, shake, "연어 구이 + 밥"],
    wed: ["제육볶음 + 밥", shake, "대구 구이 + 밥"],
    thu: ["오징어볶음 + 밥", shake, KIMCHI_STEW],
    fri: ["차돌박이 숙주볶음 + 밥", shake, "닭가슴살 스테이크 + 밥"],
    sat: ["소고기 안심 + 밥", shake, "새우 + 두부 + 밥"],
    sun: ["cheat", shake, "대구 구이 + 밥"],
  } as const;
}

describe("B3-25 3·4번: 장보기와 생성", () => {
  it("3번: 처음 끼니 칸마다 두 끼 몫 재료가 한 번 들어간다 (남은 끼니를 고르기 전)", async () => {
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: THIS_WEEK,
      status: "draft",
      days: weekWithStewOnTuesday(),
    });
    await confirmWeekPlan(TEST_OWNER, THIS_WEEK, test.db, { today: TODAY });
    const tofuOf = async () => {
      const list = await getShoppingListViewForApp(
        TEST_OWNER,
        THIS_WEEK,
        test.db,
        { today: TODAY },
      );
      const items = list.list?.categories.flatMap((group) => group.items);
      const tofu = items?.find((item) => item.name === "두부");
      if (tofu?.kind !== "quantity") throw new Error("두부는 수량 줄이다");
      return tofu;
    };
    const before = await tofuOf();
    await makeStewTwoMeals();
    const after = await tofuOf();
    // 두부 김치찌개의 두부 1모가 두 끼 몫 2모가 됐다: 두 칸(화 점심, 목 저녁) 각각 2모
    expect(after.neededAmount - before.neededAmount).toBe(2);
  });

  it("4번: 생성은 두 끼 레시피를 보통 레시피처럼 넣고 남은 끼니 칸을 만들지 않는다. 한 주에 두 번(규칙 9 상한)이면 처음 끼니가 둘이다", async () => {
    const id = await makeStewTwoMeals();
    const pool = await loadRecipePool(test.db, TEST_OWNER);
    let twice = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const result = generateWeekPlan({
        weekStart: "2026-12-07",
        recipes: pool,
        settings: { ...SEED_SETTINGS, cheatWeekday: "sun", cheatSlot: "lunch" },
        fixedMeals: [],
        boundary: { previousSundayMenuNames: [], nextMondayMenuNames: [] },
        seed,
      });
      if (!result.ok) throw new Error(result.reason);
      for (const item of result.plan.items) {
        expect(Object.keys(item).sort()).toEqual(
          ["date", "kind", "recipeId", "slot"].sort(),
        );
      }
      const count = result.plan.items.filter(
        (item) => item.kind === "recipe" && item.recipeId === id,
      ).length;
      expect(count).toBeLessThanOrEqual(2);
      if (count === 2) twice += 1;
    }
    expect(twice).toBeGreaterThan(0);
  });
});

describe("B3-25 6번: 다른 사용자의 레시피 두 끼 표시는 바꿀 수 없다", () => {
  it("Y의 세션으로 X의 레시피를 twoMeals로 수정하면 not_found이고 그대로다", async () => {
    const id = await recipeIdOf(KIMCHI_STEW);
    expect(
      await updateRecipe(
        Y,
        { ...(await editInputOf(id)), twoMeals: true },
        test.db,
      ),
    ).toEqual({ ok: false, reason: "not_found" });
    expect(
      (await getRecipeEditView(TEST_OWNER, id, test.db))?.recipe.twoMeals,
    ).toBe(false);
  });
});

describe("B3-25 뒤: 휴지통의 줄에도 두 끼 표시가 온다 (휴지통 칸의 두 끼 알약, fe 요청)", () => {
  it("두 끼로 켠 두부 김치찌개는 twoMeals true, 그대로인 레시피는 false로 휴지통에 나온다", async () => {
    const stew = await makeStewTwoMeals();
    const shake = await recipeIdOf("셰이크 2스쿱 + 바나나");
    for (const recipeId of [stew, shake]) {
      expect(
        await setRecipeHidden(TEST_OWNER, { recipeId, hidden: true }, test.db),
      ).toEqual({ ok: true, hidden: true });
    }

    const view = await getRecipeTrashView(TEST_OWNER, test.db);
    expect(view.recipes.find((item) => item.id === stew)?.twoMeals).toBe(true);
    expect(view.recipes.find((item) => item.id === shake)?.twoMeals).toBe(
      false,
    );
  });
});
