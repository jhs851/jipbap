import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { recipes } from "../db/schema.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { TEST_OWNER } from "../db/testing/test-owner.ts";
import type { MainProtein } from "../domain/recipe.ts";
import type { Weekday } from "../domain/settings.ts";
import type { MealView } from "../domain/week-plan-view.ts";
import { getRecipeTrashView, setRecipeHidden } from "./recipe-trash.ts";
import {
  getRecipeEditView,
  getRecipeListView,
  updateRecipe,
} from "./recipes.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";
import { getWeekPlanView } from "./week-plan.ts";

// B3-27 레시피 그림을 정할 값 (v3 C-2). 그림은 점심·저녁이면 주 단백질, 간식이면 간식 그림이다 (화면 명세(v3) 39장).
// 응답마다 "주 단백질(간식은 null)"이 오는지 본다. 오늘 2026-12-02(수), 이번 주 11-30.

const TODAY = "2026-12-02";
const THIS_WEEK = "2026-11-30";
const at = { today: TODAY };
const JEYUK = "제육볶음 + 밥";
const SNACK = "셰이크 2스쿱 + 바나나";
const DAYS: Record<Weekday, DaySpec> = {
  mon: [JEYUK, SNACK, "연어 구이 + 밥"],
  tue: ["eat_out", SNACK, "닭가슴살 스테이크 + 밥"],
  wed: [JEYUK, "skip", "대구 구이 + 밥"],
  thu: ["두부 김치찌개 + 밥", SNACK, "소고기 등심 + 밥"],
  fri: ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"],
  sat: ["오징어볶음 + 밥", SNACK, "돼지 목살 구이 + 밥"],
  sun: ["cheat", SNACK, "닭가슴살 스테이크 + 밥"],
};

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});

beforeEach(async () => {
  await restoreSeededState(test);
  await insertWeekPlan(test.db, {
    userId: TEST_OWNER,
    weekStart: THIS_WEEK,
    days: DAYS,
  });
});

afterAll(async () => {
  await test.close();
});

async function proteinOf(slot: "lunch" | "dinner" | "snack", name: string) {
  const [row] = await test.db
    .select({ id: recipes.id, mainProtein: recipes.mainProtein })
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
  return row;
}

async function meals(): Promise<MealView[]> {
  const view = await getWeekPlanView(TEST_OWNER, THIS_WEEK, test.db, at);
  return view.plan?.days.flatMap((day) => day.meals) ?? [];
}

describe("B3-27 1번: 응답마다 그림을 정할 값이 온다", () => {
  it("식단 주 읽기(위젯·7일 훑어보기도 이 값을 쓴다): 레시피 칸마다 그 레시피의 주 단백질, 간식은 null, 교체 후보도 같다", async () => {
    const all = await meals();
    const recipeMeals = all.filter((meal) => meal.kind === "recipe");
    expect(recipeMeals.length).toBeGreaterThan(0);
    for (const meal of recipeMeals) {
      if (meal.kind !== "recipe") continue;
      const stored = await proteinOf(meal.slot, meal.recipe.name);
      expect(meal.recipe.mainProtein, `${meal.date} ${meal.slot}`).toBe(
        stored.mainProtein,
      );
      if (meal.slot === "snack") expect(meal.recipe.mainProtein).toBeNull();
      for (const candidate of meal.swapCandidates) {
        expect(candidate.recipe).toHaveProperty("mainProtein");
      }
    }
  });

  it("레시피 목록·한 개 읽기·휴지통에는 이미 주 단백질과 끼니가 온다 (간식은 null)", async () => {
    const list = await getRecipeListView(TEST_OWNER, test.db);
    for (const recipe of list.groups.flatMap((group) => group.recipes)) {
      expect(recipe.mainProtein === null).toBe(recipe.slot === "snack");
    }
    const jeyuk = await proteinOf("lunch", JEYUK);
    expect(
      (await getRecipeEditView(TEST_OWNER, jeyuk.id, test.db))?.recipe,
    ).toMatchObject({ mainProtein: "pork", slot: "lunch" });
    const snack = await proteinOf("snack", SNACK);
    await setRecipeHidden(
      TEST_OWNER,
      { recipeId: snack.id, hidden: true },
      test.db,
    );
    expect((await getRecipeTrashView(TEST_OWNER, test.db)).recipes).toEqual([
      expect.objectContaining({
        id: snack.id,
        mainProtein: null,
        meals: ["snack"],
      }),
    ]);
  });
});

describe("B3-27 2번: 주 단백질을 바꾸면 다음 읽기부터 모든 칸에 새 값", () => {
  it("제육볶음을 돼지 → 닭으로 바꾸면 월·수 점심 칸이 닭이다", async () => {
    const jeyuk = await proteinOf("lunch", JEYUK);
    const view = await getRecipeEditView(TEST_OWNER, jeyuk.id, test.db);
    const chicken: MainProtein = "chicken";

    expect(
      await updateRecipe(
        TEST_OWNER,
        {
          ...view?.recipe,
          recipeId: jeyuk.id,
          mainProtein: chicken,
          ingredients: (view?.recipe.lines ?? []).map((line) => ({
            kind: "existing",
            ingredientId: line.ingredientId,
            amount: line.amount,
          })),
        },
        test.db,
      ),
    ).toMatchObject({ ok: true });

    const jeyukCells = (await meals()).filter(
      (meal) => meal.kind === "recipe" && meal.recipe.name === JEYUK,
    );
    expect(jeyukCells.map((meal) => `${meal.date} ${meal.slot}`)).toEqual([
      "2026-11-30 lunch",
      "2026-12-02 lunch",
    ]);
    for (const meal of jeyukCells) {
      expect(meal.recipe?.mainProtein).toBe("chicken");
    }
  });
});

describe("B3-27 3번: 외식·스킵·치팅 칸에는 그림 값이 없다", () => {
  it("레시피가 null이다", async () => {
    const others = (await meals()).filter((meal) => meal.kind !== "recipe");
    expect(others.map((meal) => meal.kind).sort()).toEqual([
      "cheat",
      "eat_out",
      "skip",
    ]);
    for (const meal of others) expect(meal.recipe).toBeNull();
  });
});
