import { and, asc, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  ingredients,
  recipeIngredients,
  recipes,
  settings,
  weeklyPlans,
} from "../db/schema.ts";
import { SEED_SETTINGS } from "../db/seed/settings.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { seedTestOwner, TEST_OWNER } from "../db/testing/test-owner.ts";
import { generateWeekPlan } from "../domain/generate-week-plan.ts";
import type { PlanStatus } from "../domain/plan.ts";
import { type Slot, servesSlot } from "../domain/recipe.ts";
import type {
  RecipeFormInput,
  RecipeLineInput,
} from "../domain/recipe-input.ts";
import type { Weekday } from "../domain/settings.ts";
import type { ShoppingListView } from "../domain/shopping-list-view.ts";
import type { WeekPlanView } from "../domain/week-plan-view.ts";
import { saveMealSwap } from "./meal-change.ts";
import * as recipeData from "./recipes.ts";
import {
  addRecipe,
  getRecipeEditView,
  getRecipeFormIngredients,
  getRecipeListView,
  setRecipeActive,
  updateRecipe,
} from "./recipes.ts";
import { getSettings } from "./settings.ts";
import { getShoppingListViewForApp } from "./shopping-list.ts";
import { createSeededDatabase } from "./testing/seeded-database.ts";
import { getWeekPlanView, regenerateWeekPlan } from "./week-plan.ts";
import { loadRecipePool } from "./week-store.ts";

// B-18 레시피 풀 데이터: 추가·수정·비활성화. 메모리 DB(PGlite)에 마이그레이션과 시드를 적용한 뒤 검사한다.
// 값은 docs/tickets.md B-18에서 옮겨 적었다. 오늘은 2026-12-02(수)로 둔다.
// 레시피 변경이 식단 화면(getWeekPlanView), 새로 짜기(regenerateWeekPlan), 장보기(getShoppingListViewForApp)에
// 어떻게 반영되는지도 그 함수들로 확인한다 (SPEC 3장 "레시피 수정·비활성화", S5).

const TODAY = "2026-12-02";
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";
const at = { today: TODAY };

const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";
const BANANA_1 = "셰이크 1스쿱 + 바나나";
const TENDERLOIN = "소고기 안심 + 밥";

/** 규칙을 지키는 한 주 (data/meal-change.b14.test.ts와 같다). 월요일 점심이 "소고기 안심 + 밥"이다. */
const DAYS: Record<Weekday, DaySpec> = {
  mon: [TENDERLOIN, BANANA_2, "돼지 목살 구이 + 밥"],
  tue: ["두부 김치찌개 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["두부 김치찌개 + 밥", APPLE_2, "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", BANANA_1, "닭가슴살 스테이크 + 밥"],
};

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});

beforeEach(async () => {
  // 이 파일의 테스트는 레시피와 재료를 더하고 고치므로 식단·레시피·재료를 지우고 시드를 다시 넣는다.
  // 레시피 삭제는 앱의 기능이 아니다 (B-18 8번). 시작 상태를 만드는 테스트 준비에서만 지운다.
  await test.db.delete(weeklyPlans);
  await test.db.delete(recipes);
  await test.db.delete(ingredients);
  await seedTestOwner(test.db);
  await test.db.update(settings).set(SEED_SETTINGS);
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

async function recipeId(slot: string, name: string): Promise<number> {
  const [row] = await test.db
    .select({ id: recipes.id, meal: recipes.meal })
    .from(recipes)
    .where(eq(recipes.name, name))
    .then((rows) => rows.filter((item) => servesSlot(item.meal, slot as Slot)));
  if (row === undefined) throw new Error(`레시피가 없다: ${slot} ${name}`);
  return row.id;
}

function existing(
  id: number,
  amount: number | string | null,
  coupangQuery?: string,
): RecipeLineInput {
  return coupangQuery === undefined
    ? { kind: "existing", ingredientId: id, amount }
    : { kind: "existing", ingredientId: id, amount, coupangQuery };
}

/** B-18 1번의 값. */
async function drumstickInput(): Promise<RecipeFormInput> {
  return {
    slot: "dinner",
    name: "테스트 닭다리",
    mainProtein: "chicken",
    kcal: 700,
    proteinG: 60,
    ingredients: [
      existing(await ingredientId("닭가슴살"), 200),
      existing(await ingredientId("현미밥"), 1),
    ],
  };
}

/** 수정 폼이 처음 열렸을 때의 값 그대로 (getRecipeEditView). */
async function editInputOf(id: number) {
  const view = await getRecipeEditView(TEST_OWNER, id, test.db);
  if (view === null) throw new Error(`레시피가 없다: id ${id}`);
  const { recipe } = view;
  return {
    recipeId: recipe.id,
    slot: recipe.slot,
    name: recipe.name,
    mainProtein: recipe.mainProtein,
    kcal: recipe.kcal,
    proteinG: recipe.proteinG,
    ingredients: recipe.lines.map(
      (line): RecipeLineInput => existing(line.ingredientId, line.amount),
    ),
  };
}

async function linksOf(id: number) {
  return test.db
    .select({
      name: ingredients.name,
      amount: recipeIngredients.amount,
    })
    .from(recipeIngredients)
    .innerJoin(ingredients, eq(recipeIngredients.ingredientId, ingredients.id))
    .where(eq(recipeIngredients.recipeId, id))
    .orderBy(asc(ingredients.id));
}

/** 레시피·재료·재료 연결 전부. 거절됐을 때 아무것도 바뀌지 않았는지 보는 데 쓴다. */
async function snapshot() {
  return {
    recipes: await test.db.select().from(recipes).orderBy(asc(recipes.id)),
    ingredients: await test.db
      .select()
      .from(ingredients)
      .orderBy(asc(ingredients.id)),
    links: await test.db
      .select()
      .from(recipeIngredients)
      .orderBy(
        asc(recipeIngredients.recipeId),
        asc(recipeIngredients.ingredientId),
      ),
  };
}

async function insert(weekStart: string, status: PlanStatus) {
  await insertWeekPlan(test.db, { weekStart, status, days: DAYS });
}

async function planView(weekStart: string): Promise<WeekPlanView> {
  return getWeekPlanView(TEST_OWNER, weekStart, test.db, at);
}

async function shoppingView(weekStart: string): Promise<ShoppingListView> {
  return getShoppingListViewForApp(TEST_OWNER, weekStart, test.db, at);
}

function shoppingItem(view: ShoppingListView, name: string) {
  if (view.list === null) throw new Error("목록이 나와야 한다");
  return view.list.categories
    .flatMap((group) => group.items)
    .find((item) => item.name === name);
}

function mondayOf(view: WeekPlanView) {
  const monday = view.plan?.days[0];
  if (monday === undefined) throw new Error("식단이 있어야 한다");
  return monday;
}

/** 교체 후보에 그 레시피가 나오는 칸의 수 (그 주 전체). */
function candidateCellsWith(view: WeekPlanView, id: number): number {
  return (view.plan?.days ?? [])
    .flatMap((day) => day.meals)
    .filter(
      (meal) =>
        meal.kind === "recipe" &&
        meal.swapCandidates.some((candidate) => candidate.recipe.id === id),
    ).length;
}

/** 같은 입력으로 시드 1~100의 식단을 만들어 그 레시피가 나온 식단 수를 센다 (생성 반복 검사). */
async function generatedWeeksWith(id: number): Promise<number> {
  const pool = await loadRecipePool(test.db, TEST_OWNER);
  const current = await getSettings(TEST_OWNER, test.db);
  let count = 0;
  for (let seed = 1; seed <= 100; seed += 1) {
    const result = generateWeekPlan({
      weekStart: NEXT_WEEK,
      recipes: pool,
      settings: current,
      fixedMeals: [],
      boundary: { previousSundayMenuNames: [], nextMondayMenuNames: [] },
      seed,
    });
    if (!result.ok) throw new Error(`생성이 거절됐다: ${result.reason}`);
    if (result.plan.items.some((item) => item.recipeId === id)) count += 1;
  }
  return count;
}

describe("B-18 1번: 레시피를 추가하면 활성으로 저장되고 재료가 연결된다", () => {
  it("'테스트 닭다리'(저녁, 닭, 닭가슴살 200 g + 현미밥 1개, 700 kcal, 60 g)", async () => {
    const result = await addRecipe(TEST_OWNER, await drumstickInput(), test.db);
    if (!result.ok) throw new Error(`저장돼야 한다: ${JSON.stringify(result)}`);

    const [row] = await test.db
      .select()
      .from(recipes)
      .where(eq(recipes.id, result.recipeId));
    expect(row).toMatchObject({
      name: "테스트 닭다리",
      meal: "dinner",
      mainProtein: "chicken",
      kcal: 700,
      proteinG: 60,
      isActive: true,
    });
    expect(await linksOf(result.recipeId)).toEqual([
      { name: "닭가슴살", amount: 200 },
      { name: "현미밥", amount: 1 },
    ]);
  });

  it("추가한 레시피는 목록의 저녁 묶음 맨 뒤에 나온다 (F-09 1번)", async () => {
    await addRecipe(TEST_OWNER, await drumstickInput(), test.db);
    const list = await getRecipeListView(TEST_OWNER, test.db);
    const dinner = list.groups.find((group) => group.slot === "dinner");
    expect(dinner?.recipes.at(-1)?.name).toBe("테스트 닭다리");
    // 옛 묶음의 저녁은 저녁만 3 + 둘 다 9 (B3-23) + 새 레시피
    expect(dinner).toMatchObject({ activeCount: 13, totalCount: 13 });
  });

  it("폼에서 온 글자 값('700', '0.5', 선택 칸의 '12')도 받는다", async () => {
    const result = await addRecipe(
      TEST_OWNER,
      {
        slot: "lunch",
        name: "  두부 덮밥  ",
        mainProtein: "tofu",
        kcal: "640",
        proteinG: "40",
        ingredients: [
          {
            kind: "existing",
            ingredientId: String(await ingredientId("두부")),
            amount: "0.5",
          },
          existing(await ingredientId("김치"), ""),
        ],
      },
      test.db,
    );
    if (!result.ok) throw new Error(`저장돼야 한다: ${JSON.stringify(result)}`);
    const view = await getRecipeEditView(TEST_OWNER, result.recipeId, test.db);
    expect(view?.recipe).toMatchObject({ name: "두부 덮밥", kcal: 640 });
    expect(await linksOf(result.recipeId)).toEqual([
      { name: "두부", amount: 0.5 },
      { name: "김치", amount: null },
    ]);
  });
});

describe("B-18 2번: 빈 항목, 0 이하 칼로리, 재료 0개는 저장되지 않고 항목과 코드가 온다", () => {
  it("이름·슬롯·주 단백질·칼로리·단백질이 비었고 재료가 0개", async () => {
    const before = await snapshot();
    const result = await addRecipe(
      TEST_OWNER,
      {
        slot: "",
        name: " ",
        mainProtein: null,
        kcal: "",
        proteinG: null,
        ingredients: [],
      },
      test.db,
    );
    expect(result).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [
        { field: "slot", code: "required" },
        { field: "name", code: "required" },
        { field: "kcal", code: "required" },
        { field: "proteinG", code: "required" },
        { field: "ingredients", code: "required" },
      ],
      lineErrors: [],
      carbFatErrors: [],
      lineNutritionErrors: [],
      stepsErrors: [],
      mealsErrors: [],
    });
    expect(await snapshot()).toEqual(before);
  });

  it("점심·저녁인데 주 단백질이 비었음", async () => {
    const input = { ...(await drumstickInput()), mainProtein: "" };
    const result = await addRecipe(TEST_OWNER, input, test.db);
    expect(result).toMatchObject({
      ok: false,
      errors: [{ field: "mainProtein", code: "required" }],
    });
  });

  it("간식은 주 단백질 없이 저장된다", async () => {
    const result = await addRecipe(
      TEST_OWNER,
      {
        slot: "snack",
        name: "셰이크 1스쿱 + 사과",
        mainProtein: null,
        kcal: 210,
        proteinG: 25,
        ingredients: [
          existing(await ingredientId("단백질 파우더"), 1),
          existing(await ingredientId("사과"), 1),
        ],
      },
      test.db,
    );
    expect(result.ok).toBe(true);
  });

  it.each([0, -100, "0"])("칼로리 %s는 out_of_range", async (kcal) => {
    const input = { ...(await drumstickInput()), kcal };
    expect(await addRecipe(TEST_OWNER, input, test.db)).toMatchObject({
      ok: false,
      errors: [{ field: "kcal", code: "out_of_range" }],
    });
  });

  it("재료 줄에 문제가 있으면 몇 번째 줄인지 함께 온다 (재료를 고르지 않음)", async () => {
    const input = await drumstickInput();
    const result = await addRecipe(
      TEST_OWNER,
      {
        ...input,
        ingredients: [
          ...input.ingredients,
          { kind: "existing", ingredientId: null, amount: null },
        ],
      },
      test.db,
    );
    expect(result).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [],
      lineErrors: [{ line: 2, field: "ingredient", code: "required" }],
      carbFatErrors: [],
      lineNutritionErrors: [],
      stepsErrors: [],
      mealsErrors: [],
    });
  });

  it("수정에서도 같은 검사를 한다", async () => {
    const id = await recipeId("lunch", TENDERLOIN);
    const before = await snapshot();
    const result = await updateRecipe(
      TEST_OWNER,
      { ...(await editInputOf(id)), kcal: 0, name: "" },
      test.db,
    );
    expect(result).toMatchObject({
      ok: false,
      reason: "invalid_input",
      errors: [
        { field: "name", code: "required" },
        { field: "kcal", code: "out_of_range" },
      ],
    });
    expect(await snapshot()).toEqual(before);
  });
});

describe("B-18 3번 (S5): 수정한 값은 다시 불러온 레시피와 저장된 식단의 하루 합계에 반영된다", () => {
  it("'소고기 안심 + 밥' 칼로리 680", async () => {
    await insert(THIS_WEEK, "confirmed");
    const id = await recipeId("lunch", TENDERLOIN);
    const before = mondayOf(await planView(THIS_WEEK)).verdict;
    expect(before.kcal).toBe(650 + 340 + 695);

    const result = await updateRecipe(
      TEST_OWNER,
      { ...(await editInputOf(id)), kcal: 680 },
      test.db,
    );
    expect(result).toEqual({
      ok: true,
      recipeId: id,
      warnings: expect.any(Array),
    });

    expect(
      (await getRecipeEditView(TEST_OWNER, id, test.db))?.recipe.kcal,
    ).toBe(680);
    const monday = mondayOf(await planView(THIS_WEEK));
    expect(monday.meals[0]).toMatchObject({
      kind: "recipe",
      recipe: { id, kcal: 680 },
    });
    expect(monday.verdict.kcal).toBe(680 + 340 + 695);
  });

  it("재료 분량을 고치면 확정 식단의 장보기 필요량도 바뀐다", async () => {
    await insert(THIS_WEEK, "confirmed");
    // 월요일 점심 한 끼에만 안심 150 g이 들어 있다.
    expect(shoppingItem(await shoppingView(THIS_WEEK), "안심")).toMatchObject({
      kind: "quantity",
      neededAmount: 150,
    });

    const id = await recipeId("lunch", TENDERLOIN);
    const input = await editInputOf(id);
    const tenderloin = await ingredientId("안심");
    await updateRecipe(
      TEST_OWNER,
      {
        ...input,
        ingredients: input.ingredients.map((line) =>
          line.kind === "existing" && line.ingredientId === tenderloin
            ? existing(tenderloin, 180)
            : line,
        ),
      },
      test.db,
    );

    expect(shoppingItem(await shoppingView(THIS_WEEK), "안심")).toMatchObject({
      kind: "quantity",
      neededAmount: 180,
    });
  });

  it("재료 줄을 빼면 그 재료의 연결이 사라진다", async () => {
    const id = await recipeId("lunch", TENDERLOIN);
    const input = await editInputOf(id);
    const egg = await ingredientId("계란");
    await updateRecipe(
      TEST_OWNER,
      {
        ...input,
        ingredients: input.ingredients.filter(
          (line) => !(line.kind === "existing" && line.ingredientId === egg),
        ),
      },
      test.db,
    );
    expect((await linksOf(id)).map((link) => link.name)).toEqual([
      "안심",
      "현미밥",
      "김치",
    ]);
  });
});

describe("B-18 4번 (S5): 비활성화하면 저장된 식단에는 남고, 새 생성과 교체 후보에서 빠진다", () => {
  it("저장된 식단(확정)의 월요일 점심은 그대로이고 장보기에도 안심이 남는다", async () => {
    await insert(THIS_WEEK, "confirmed");
    const id = await recipeId("lunch", TENDERLOIN);
    expect(
      await setRecipeActive(
        TEST_OWNER,
        { recipeId: id, isActive: false },
        test.db,
      ),
    ).toEqual({ ok: true, isActive: false });

    expect(mondayOf(await planView(THIS_WEEK)).meals[0]).toMatchObject({
      kind: "recipe",
      recipe: { id, name: TENDERLOIN },
    });
    expect(shoppingItem(await shoppingView(THIS_WEEK), "안심")).toMatchObject({
      neededAmount: 150,
    });
  });

  it("교체 후보에서 빠지고, 그 레시피로 교체하는 저장도 거절된다", async () => {
    await insert(THIS_WEEK, "draft");
    const id = await recipeId("lunch", TENDERLOIN);
    // 활성일 때는 후보로 나오는 칸이 있다 (이 확인이 없으면 아래 검사가 늘 통과한다).
    const active = await planView(THIS_WEEK);
    expect(candidateCellsWith(active, id)).toBeGreaterThan(0);
    const cell = active.plan?.days
      .flatMap((day) => day.meals)
      .find(
        (meal) =>
          meal.kind === "recipe" &&
          meal.swapCandidates.some((candidate) => candidate.recipe.id === id),
      );
    if (cell === undefined) throw new Error("후보로 나오는 칸이 있어야 한다");

    await setRecipeActive(
      TEST_OWNER,
      { recipeId: id, isActive: false },
      test.db,
    );
    expect(candidateCellsWith(await planView(THIS_WEEK), id)).toBe(0);
    expect(
      await saveMealSwap(
        TEST_OWNER,
        { date: cell.date, slot: cell.slot, recipeId: id },
        test.db,
        at,
      ),
    ).toEqual({ ok: false, reason: "not_a_candidate" });
  });

  it("새로 생성한 식단 100개(시드 1~100)에 한 번도 나오지 않는다", async () => {
    const id = await recipeId("lunch", TENDERLOIN);
    expect(await generatedWeeksWith(id)).toBeGreaterThan(0);

    await setRecipeActive(
      TEST_OWNER,
      { recipeId: id, isActive: false },
      test.db,
    );
    expect(await generatedWeeksWith(id)).toBe(0);
  });

  it("새로 짜기(regenerateWeekPlan)로 저장한 식단에도 나오지 않는다", async () => {
    const id = await recipeId("lunch", TENDERLOIN);
    await setRecipeActive(
      TEST_OWNER,
      { recipeId: id, isActive: false },
      test.db,
    );
    for (let seed = 1; seed <= 10; seed += 1) {
      const result = await regenerateWeekPlan(TEST_OWNER, NEXT_WEEK, test.db, {
        ...at,
        seed,
      });
      expect(result.ok).toBe(true);
      const meals = (await planView(NEXT_WEEK)).plan?.days.flatMap(
        (day) => day.meals,
      );
      expect(meals?.some((meal) => meal.recipe?.id === id)).toBe(false);
    }
  });

  it("목록에는 비활성으로 남고 자리가 그대로다", async () => {
    const id = await recipeId("lunch", TENDERLOIN);
    const before = await getRecipeListView(TEST_OWNER, test.db);
    await setRecipeActive(
      TEST_OWNER,
      { recipeId: id, isActive: false },
      test.db,
    );
    const after = await getRecipeListView(TEST_OWNER, test.db);

    const lunchOf = (view: typeof before) =>
      view.groups.find((group) => group.slot === "lunch");
    expect(lunchOf(after)?.recipes.map((recipe) => recipe.id)).toEqual(
      lunchOf(before)?.recipes.map((recipe) => recipe.id),
    );
    expect(
      lunchOf(after)?.recipes.find((recipe) => recipe.id === id),
    ).toMatchObject({ isActive: false });
    // 옛 묶음의 점심은 점심만 3 + 둘 다 9 (B3-23)
    expect(lunchOf(after)).toMatchObject({ activeCount: 11, totalCount: 12 });
  });
});

describe("B-18 5번: 다시 활성화하면 생성·교체 후보에 다시 나온다", () => {
  it("교체 후보와 생성 결과에 다시 나온다", async () => {
    await insert(THIS_WEEK, "draft");
    const id = await recipeId("lunch", TENDERLOIN);
    await setRecipeActive(
      TEST_OWNER,
      { recipeId: id, isActive: false },
      test.db,
    );
    expect(
      await setRecipeActive(
        TEST_OWNER,
        { recipeId: id, isActive: true },
        test.db,
      ),
    ).toEqual({ ok: true, isActive: true });

    expect(candidateCellsWith(await planView(THIS_WEEK), id)).toBeGreaterThan(
      0,
    );
    expect(await generatedWeeksWith(id)).toBeGreaterThan(0);
  });

  it("같은 값으로 다시 불러도 ok이고, 없는 레시피와 잘못된 값은 거절된다", async () => {
    const id = await recipeId("lunch", TENDERLOIN);
    expect(
      await setRecipeActive(
        TEST_OWNER,
        { recipeId: id, isActive: true },
        test.db,
      ),
    ).toEqual({ ok: true, isActive: true });
    expect(
      await setRecipeActive(
        TEST_OWNER,
        { recipeId: 999_999, isActive: false },
        test.db,
      ),
    ).toEqual({ ok: false, reason: "not_found" });
    expect(
      await setRecipeActive(
        TEST_OWNER,
        { recipeId: id, isActive: "false" },
        test.db,
      ),
    ).toEqual({ ok: false, reason: "invalid_input" });
  });
});

describe("B-18 6번 (Q10): 새 재료를 레시피 폼에서 만든다", () => {
  it("'부채살'이 이름·카테고리·단위·검색어와 함께 생기고 레시피에 연결된다", async () => {
    const input = await drumstickInput();
    const result = await addRecipe(
      TEST_OWNER,
      {
        ...input,
        mainProtein: "beef",
        name: "부채살 구이 + 밥",
        ingredients: [
          {
            kind: "new",
            name: "부채살",
            category: "protein",
            unit: "g",
            coupangQuery: "소고기 부채살 구이용",
            amount: 200,
          },
          existing(await ingredientId("현미밥"), 1),
        ],
      },
      test.db,
    );
    if (!result.ok) throw new Error(`저장돼야 한다: ${JSON.stringify(result)}`);

    const [row] = await test.db
      .select()
      .from(ingredients)
      .where(eq(ingredients.name, "부채살"));
    expect(row).toMatchObject({
      category: "protein",
      unit: "g",
      isStaple: false,
      coupangQuery: "소고기 부채살 구이용",
      packSize: null,
    });
    expect(await linksOf(result.recipeId)).toEqual([
      { name: "현미밥", amount: 1 },
      { name: "부채살", amount: 200 },
    ]);
    // 다음 폼부터 선택 칸에 나온다.
    const options = await getRecipeFormIngredients(TEST_OWNER, test.db);
    expect(options.find((option) => option.name === "부채살")).toMatchObject({
      unit: "g",
      noAmount: false,
    });
  });

  it("검색어를 비우면 재료 이름이 검색어가 된다", async () => {
    const input = await drumstickInput();
    await addRecipe(
      TEST_OWNER,
      {
        ...input,
        ingredients: [
          {
            kind: "new",
            name: "부채살",
            category: "protein",
            unit: "g",
            coupangQuery: "  ",
            amount: 200,
          },
        ],
      },
      test.db,
    );
    const [row] = await test.db
      .select({ coupangQuery: ingredients.coupangQuery })
      .from(ingredients)
      .where(eq(ingredients.name, "부채살"));
    expect(row?.coupangQuery).toBe("부채살");
  });

  it("기존 재료와 같은 이름이면 name_taken으로 거절되고 아무것도 생기지 않는다", async () => {
    const before = await snapshot();
    const input = await drumstickInput();
    const result = await addRecipe(
      TEST_OWNER,
      {
        ...input,
        ingredients: [
          ...input.ingredients,
          {
            kind: "new",
            name: "목살",
            category: "protein",
            unit: "g",
            coupangQuery: null,
            amount: 100,
          },
        ],
      },
      test.db,
    );
    expect(result).toMatchObject({
      ok: false,
      lineErrors: [{ line: 2, field: "newName", code: "name_taken" }],
      carbFatErrors: [],
      lineNutritionErrors: [],
      stepsErrors: [],
      mealsErrors: [],
    });
    expect(await snapshot()).toEqual(before);
  });

  it("새로 만든 재료는 확정 식단의 장보기에 그 검색어 링크로 나온다 (F-09 5번)", async () => {
    const id = await recipeId("lunch", TENDERLOIN);
    const input = await editInputOf(id);
    await updateRecipe(
      TEST_OWNER,
      {
        ...input,
        ingredients: [
          ...input.ingredients,
          {
            kind: "new",
            name: "부채살",
            category: "protein",
            unit: "g",
            coupangQuery: "소고기 부채살 구이용",
            amount: 50,
          },
        ],
      },
      test.db,
    );
    await insert(THIS_WEEK, "confirmed");
    const item = shoppingItem(await shoppingView(THIS_WEEK), "부채살");
    expect(item).toMatchObject({ kind: "quantity", neededAmount: 50 });
    // 검색어 뒤의 무게는 판매 단계다 (B2-25, domain/coupang-weight.ts).
    expect(new URL(item?.coupangUrl ?? "").searchParams.get("q")).toBe(
      "소고기 부채살 구이용 300g",
    );
  });
});

describe("B-18 7번 (Q10): 기존 재료의 쿠팡 검색어를 레시피 폼에서 고친다", () => {
  it("등심 검색어를 '소고기 등심 구이용'으로 고치면 확정 식단의 등심 링크 q 값이 바뀐다", async () => {
    await insert(THIS_WEEK, "confirmed");
    const before = shoppingItem(await shoppingView(THIS_WEEK), "등심");
    // 검색어 뒤의 무게는 판매 단계다 (B2-25, domain/coupang-weight.ts).
    expect(new URL(before?.coupangUrl ?? "").searchParams.get("q")).toBe(
      "등심 300g",
    );

    const id = await recipeId("dinner", "소고기 등심 + 밥");
    const input = await editInputOf(id);
    const sirloin = await ingredientId("등심");
    const result = await updateRecipe(
      TEST_OWNER,
      {
        ...input,
        ingredients: input.ingredients.map((line) =>
          line.kind === "existing" && line.ingredientId === sirloin
            ? existing(sirloin, line.amount, "소고기 등심 구이용")
            : line,
        ),
      },
      test.db,
    );
    expect(result.ok).toBe(true);

    const after = shoppingItem(await shoppingView(THIS_WEEK), "등심");
    expect(new URL(after?.coupangUrl ?? "").searchParams.get("q")).toBe(
      "소고기 등심 구이용 300g",
    );
    // 이 재료를 쓰는 다른 레시피의 폼에도 같은 검색어가 보인다.
    const options = await getRecipeFormIngredients(TEST_OWNER, test.db);
    expect(options.find((option) => option.name === "등심")?.coupangQuery).toBe(
      "소고기 등심 구이용",
    );
  });

  it("검색어를 비우면 재료 이름으로 돌아간다", async () => {
    const id = await recipeId("lunch", "돼지 목살 구이 + 밥");
    const input = await editInputOf(id);
    const neck = await ingredientId("목살");
    await updateRecipe(
      TEST_OWNER,
      {
        ...input,
        ingredients: input.ingredients.map((line) =>
          line.kind === "existing" && line.ingredientId === neck
            ? existing(neck, line.amount, "")
            : line,
        ),
      },
      test.db,
    );
    const options = await getRecipeFormIngredients(TEST_OWNER, test.db);
    expect(options.find((option) => option.name === "목살")?.coupangQuery).toBe(
      "목살",
    );
  });

  it("검색어를 보내지 않으면 지금 검색어 그대로다", async () => {
    const id = await recipeId("lunch", "돼지 목살 구이 + 밥");
    await updateRecipe(TEST_OWNER, await editInputOf(id), test.db);
    const options = await getRecipeFormIngredients(TEST_OWNER, test.db);
    expect(options.find((option) => option.name === "목살")?.coupangQuery).toBe(
      "돼지 목살 구이용",
    );
  });
});

describe("B-18 8번: 레시피 삭제 기능이 없다", () => {
  // v3 B3-21·B3-22에서 숨기기(휴지통)와 휴지통의 완전 삭제가 생겼다. 그 길은 data/recipe-trash.ts에만 있다.
  it("data/recipes.ts가 내보내는 함수에 삭제가 없다", () => {
    expect(Object.keys(recipeData).sort()).toEqual([
      "addRecipe",
      // 재료로 계산 (B2-27): 레시피에 아무것도 저장하지 않는다
      "estimateRecipeFormNutrition",
      "getRecipeEditView",
      "getRecipeFormIngredients",
      "getRecipeListView",
      // 분량 빈 줄이 있는 레시피 번호 (B3-72, data/recipe-trash.ts와 함께 쓴다)
      "loadBlankAmountRecipeIds",
      // 레시피 쓰기 잠금 (B3-67·B3-68 재료 관리가 함께 쓴다)
      "lockRecipeWrites",
      // 레시피 번호 읽기 (data/recipe-trash.ts와 함께 쓴다)
      "readRecipeId",
      "setRecipeActive",
      "updateRecipe",
      // 영양 값 붙이기 (B3-67·B3-68 재료 관리가 함께 쓴다)
      "withNutrition",
    ]);
  });
});

describe("B-18 9번 (S3): 싫어하는 재료가 들어도 막지 않는다", () => {
  it("새 재료 '브로콜리'가 든 레시피가 저장된다", async () => {
    const input = await drumstickInput();
    const result = await addRecipe(
      TEST_OWNER,
      {
        ...input,
        ingredients: [
          ...input.ingredients,
          {
            kind: "new",
            name: "브로콜리",
            category: "veg_seasoning",
            unit: "개",
            coupangQuery: null,
            amount: 1,
          },
        ],
      },
      test.db,
    );
    expect(result.ok).toBe(true);
  });
});

describe("B-18 10번 (L2): 수정에서 슬롯은 바꿀 수 없다", () => {
  // B3-23 뒤: 옛 slot으로는 끼니 하나인 레시피의 다른 끼니를 보낼 때 거절이다. 둘 다인 레시피(안심)는 data/recipes.b3-23.test.ts
  it("점심만 '소고기 등심 + 밥'을 저녁으로 바꾸려 하면 거절되고 아무것도 바뀌지 않는다", async () => {
    const id = await recipeId("lunch", "소고기 등심 + 밥");
    const before = await snapshot();
    const result = await updateRecipe(
      TEST_OWNER,
      { ...(await editInputOf(id)), slot: "dinner", kcal: 680 },
      test.db,
    );
    expect(result).toEqual({ ok: false, reason: "slot_locked" });
    expect(await snapshot()).toEqual(before);
  });

  it("슬롯을 그대로 보내거나 생략한 수정은 저장된다", async () => {
    const id = await recipeId("lunch", TENDERLOIN);
    const input = await editInputOf(id);
    expect(
      await updateRecipe(
        TEST_OWNER,
        { ...input, slot: "lunch", kcal: 660 },
        test.db,
      ),
    ).toEqual({ ok: true, recipeId: id, warnings: expect.any(Array) });
    const { slot: _slot, ...withoutSlot } = input;
    expect(
      await updateRecipe(TEST_OWNER, { ...withoutSlot, kcal: 670 }, test.db),
    ).toEqual({
      ok: true,
      recipeId: id,
      warnings: expect.any(Array),
    });
    expect(
      (await getRecipeEditView(TEST_OWNER, id, test.db))?.recipe,
    ).toMatchObject({
      slot: "lunch",
      kcal: 670,
    });
  });

  it("없는 레시피의 수정은 not_found다", async () => {
    const input = await editInputOf(await recipeId("lunch", TENDERLOIN));
    expect(
      await updateRecipe(TEST_OWNER, { ...input, recipeId: 999_999 }, test.db),
    ).toEqual({ ok: false, reason: "not_found" });
    expect(
      await updateRecipe(TEST_OWNER, { ...input, recipeId: "abc" }, test.db),
    ).toEqual({
      ok: false,
      reason: "not_found",
    });
  });
});

describe("B-18 11번: 레시피 폼의 재료 목록에 '분량을 정하지 않는 품목인지'가 온다", () => {
  it("김치, 다진마늘, 고추장, 올리브유, 소금·후추만 noAmount이고 목살과 단백질 파우더는 아니다", async () => {
    const options = await getRecipeFormIngredients(TEST_OWNER, test.db);
    expect(options).toHaveLength(23);
    expect(
      options
        .filter((option) => option.noAmount)
        .map((option) => option.name)
        .sort(),
    ).toEqual(["고추장", "김치", "다진마늘", "소금·후추", "올리브유"].sort());
    expect(options.find((option) => option.name === "목살")).toMatchObject({
      noAmount: false,
      unit: "g",
      coupangQuery: "돼지 목살 구이용",
    });
    expect(
      options.find((option) => option.name === "단백질 파우더"),
    ).toMatchObject({ noAmount: false, unit: "스쿱" });
  });

  it("이름 가나다순이다 (docs/design.md 4.3의 선택 칸)", async () => {
    const names = (await getRecipeFormIngredients(TEST_OWNER, test.db)).map(
      (option) => option.name,
    );
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "ko")));
    expect(names[0]).toBe("계란");
  });

  it("양파를 상시 재고로 바꿔도 noAmount가 아니다 (B-23 9번)", async () => {
    await test.db
      .update(ingredients)
      .set({ isStaple: true })
      .where(eq(ingredients.name, "양파"));
    const options = await getRecipeFormIngredients(TEST_OWNER, test.db);
    expect(options.find((option) => option.name === "양파")?.noAmount).toBe(
      false,
    );
  });

  it("수정 폼은 레시피와 재료 줄, 선택 칸을 한 번에 준다. 없는 레시피는 null이다", async () => {
    const id = await recipeId("lunch", TENDERLOIN);
    const view = await getRecipeEditView(TEST_OWNER, String(id), test.db);
    expect(view?.recipe).toMatchObject({
      id,
      name: TENDERLOIN,
      slot: "lunch",
      mainProtein: "beef",
      kcal: 650,
      proteinG: 53,
      isActive: true,
      lines: [
        { ingredientId: await ingredientId("안심"), amount: 150 },
        { ingredientId: await ingredientId("계란"), amount: 1 },
        { ingredientId: await ingredientId("현미밥"), amount: 1 },
        { ingredientId: await ingredientId("김치"), amount: null },
      ],
    });
    expect(view?.ingredients).toHaveLength(23);
    expect(await getRecipeEditView(TEST_OWNER, 999_999, test.db)).toBeNull();
    expect(await getRecipeEditView(TEST_OWNER, "abc", test.db)).toBeNull();
  });
});

describe("B-18 12번 (2026-11-29 결정): 분량 없이 저장되는 재료는 N5의 고정 5개뿐이다", () => {
  async function refusedLine(
    line: RecipeLineInput,
    code: string,
    mode: "add" | "update",
  ) {
    const before = await snapshot();
    const kimchi = existing(await ingredientId("김치"), null);
    const rice = existing(await ingredientId("현미밥"), 1);
    const result =
      mode === "add"
        ? await addRecipe(
            TEST_OWNER,
            {
              ...(await drumstickInput()),
              ingredients: [kimchi, rice, line],
            },
            test.db,
          )
        : await updateRecipe(
            TEST_OWNER,
            {
              ...(await editInputOf(await recipeId("lunch", TENDERLOIN))),
              ingredients: [kimchi, rice, line],
            },
            test.db,
          );
    expect(result).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [],
      lineErrors: [{ line: 2, field: "amount", code }],
      carbFatErrors: [],
      lineNutritionErrors: [],
      stepsErrors: [],
      mealsErrors: [],
    });
    expect(await snapshot()).toEqual(before);
  }

  for (const mode of ["add", "update"] as const) {
    it(`${mode}: 닭가슴살 분량이 비었거나 0 이하`, async () => {
      const chicken = await ingredientId("닭가슴살");
      await refusedLine(existing(chicken, null), "required", mode);
      await refusedLine(existing(chicken, ""), "required", mode);
      await refusedLine(existing(chicken, 0), "out_of_range", mode);
      await refusedLine(existing(chicken, "-1"), "out_of_range", mode);
    });

    it(`${mode}: 단백질 파우더(상시 재고지만 단위가 있다) 분량이 비었음`, async () => {
      await refusedLine(
        existing(await ingredientId("단백질 파우더"), null),
        "required",
        mode,
      );
    });

    it(`${mode}: 새 재료 '부채살'의 분량이 비었음`, async () => {
      await refusedLine(
        {
          kind: "new",
          name: "부채살",
          category: "protein",
          unit: "g",
          coupangQuery: null,
          amount: "",
        },
        "required",
        mode,
      );
    });

    it(`${mode}: 상시 재고로 추가한 양파의 분량이 비었음`, async () => {
      await test.db
        .update(ingredients)
        .set({ isStaple: true })
        .where(eq(ingredients.name, "양파"));
      await refusedLine(
        existing(await ingredientId("양파"), null),
        "required",
        mode,
      );
    });
  }

  it("같은 레시피에서 김치·다진마늘·고추장·올리브유·소금·후추는 분량 없이 저장된다", async () => {
    const names = ["김치", "다진마늘", "고추장", "올리브유", "소금·후추"];
    const result = await addRecipe(
      TEST_OWNER,
      {
        ...(await drumstickInput()),
        ingredients: [
          existing(await ingredientId("닭가슴살"), 200),
          ...(await Promise.all(
            names.map(async (name) => existing(await ingredientId(name), null)),
          )),
        ],
      },
      test.db,
    );
    if (!result.ok) throw new Error(`저장돼야 한다: ${JSON.stringify(result)}`);
    const links = await linksOf(result.recipeId);
    expect(
      links.filter((link) => link.amount === null).map((l) => l.name),
    ).toEqual(["김치", "다진마늘", "고추장", "올리브유", "소금·후추"]);
  });

  it("양파를 상시 재고로 넣고 분량과 함께 저장한 뒤 해제해도 장보기가 수량으로 나온다", async () => {
    const onion = await ingredientId("양파");
    await test.db
      .update(ingredients)
      .set({ isStaple: true })
      .where(eq(ingredients.id, onion));
    const id = await recipeId("lunch", TENDERLOIN);
    const input = await editInputOf(id);
    expect(
      (
        await updateRecipe(
          TEST_OWNER,
          { ...input, ingredients: [...input.ingredients, existing(onion, 1)] },
          test.db,
        )
      ).ok,
    ).toBe(true);
    await insert(THIS_WEEK, "confirmed");
    expect(shoppingItem(await shoppingView(THIS_WEEK), "양파")?.kind).toBe(
      "stock_check",
    );

    await test.db
      .update(ingredients)
      .set({ isStaple: false })
      .where(and(eq(ingredients.id, onion)));
    // 월 점심 안심(이번에 넣은 1) + 화·금 점심 두부 김치찌개(1씩) + 수 점심 제육(1) + 목 점심 차돌박이(1) + 금 저녁 등심(1)
    const item = shoppingItem(await shoppingView(THIS_WEEK), "양파");
    expect(item).toMatchObject({ kind: "quantity" });
    expect(item?.kind === "quantity" ? item.neededAmount : null).toBe(6);
  });
});
