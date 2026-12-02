import { and, asc, eq, isNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserId } from "../../domain/account.ts";
import type { MainProtein, RecipeMeal, Slot } from "../../domain/recipe.ts";
import {
  ingredients,
  recipeIngredients,
  recipes,
  settings,
} from "../schema.ts";
import {
  createTestDatabase,
  type TestDatabase,
} from "../testing/test-database.ts";
import { insertApprovedUser, TEST_OWNER } from "../testing/test-owner.ts";
import { seedDatabase, seedUserDefaults } from "./seed-database.ts";
import { SEED_DISLIKED_INGREDIENTS } from "./settings.ts";

// 메모리 DB(PGlite)에 마이그레이션을 적용하고 시드를 "두 번" 넣은 뒤 DB에서 읽어 검사한다.
// 기대값은 SPEC 4장과 docs/tickets.md B-03, B-04의 인수 조건에서 직접 옮겨 적었다.
// (시드 파일의 값을 가져다 비교하지 않는다. 같은 오타가 양쪽에 들어가는 것을 막으려는 것이다.)
let test: TestDatabase;
let firstRun: Awaited<ReturnType<typeof seedUserDefaults>>;
let secondRun: Awaited<ReturnType<typeof seedUserDefaults>>;

// v3 (B3-11): 시드는 계정 한 사람의 기본값이다. 테스트 계정(TEST_OWNER)에 두 번 넣는다.
beforeAll(async () => {
  test = await createTestDatabase();
  await insertApprovedUser(test.db, TEST_OWNER);
  firstRun = await seedUserDefaults(test.db, TEST_OWNER);
  secondRun = await seedUserDefaults(test.db, TEST_OWNER);
});

afterAll(async () => {
  await test.close();
});

/**
 * v3 B3-23: DB의 레시피는 SPEC 4장의 끼니(slot) 대신 쓰일 끼니(meal)를 가진다. 같은 이름 3쌍은 그 끼니 그대로이고,
 * 나머지 점심·저녁 9개는 둘 다(lunch_dinner)다. 아래 표로 SPEC 4장의 끼니를 되찾아 "끼니/이름"으로 검사한다
 * (시드 파일의 값을 가져다 쓰지 않는다).
 */
const SPEC_SLOT_OF_BOTH: Record<string, Slot> = {
  "소고기 안심 + 밥": "lunch",
  "제육볶음 + 밥": "lunch",
  "오징어볶음 + 밥": "lunch",
  "두부 김치찌개 + 밥": "lunch",
  "새우 볶음 + 밥": "lunch",
  "연어 구이 + 밥": "dinner",
  "새우 + 두부 + 밥": "dinner",
  "대구 구이 + 밥": "dinner",
  "닭가슴살 스테이크 + 밥": "dinner",
};

function specSlotOf(row: { meal: RecipeMeal; name: string }): Slot {
  if (row.meal !== "lunch_dinner") return row.meal;
  const slot = SPEC_SLOT_OF_BOTH[row.name];
  if (slot === undefined)
    throw new Error(`둘 다 표에 없는 레시피: ${row.name}`);
  return slot;
}

/** SPEC 4장의 끼니와 이름으로 DB의 쓰일 끼니를 고른다. */
function mealOf(slot: Slot, name: string): RecipeMeal {
  return SPEC_SLOT_OF_BOTH[name] === slot ? "lunch_dinner" : slot;
}

function allIngredients() {
  return test.db.select().from(ingredients).orderBy(asc(ingredients.id));
}

/** 레시피 하나의 재료를 "재료 이름 → 분량" 으로 읽는다. 분량이 없으면 null. */
async function ingredientsOf(slot: Slot, name: string) {
  const rows = await test.db
    .select({ name: ingredients.name, amount: recipeIngredients.amount })
    .from(recipeIngredients)
    .innerJoin(recipes, eq(recipes.id, recipeIngredients.recipeId))
    .innerJoin(ingredients, eq(ingredients.id, recipeIngredients.ingredientId))
    .where(and(eq(recipes.meal, mealOf(slot, name)), eq(recipes.name, name)));
  return Object.fromEntries(rows.map((row) => [row.name, row.amount]));
}

/** 그 재료가 연결된 레시피를 "끼니/이름" 목록으로 읽는다. */
async function recipesUsing(ingredientName: string) {
  const rows = await test.db
    .select({
      meal: recipes.meal,
      name: recipes.name,
      amount: recipeIngredients.amount,
    })
    .from(recipeIngredients)
    .innerJoin(recipes, eq(recipes.id, recipeIngredients.recipeId))
    .innerJoin(ingredients, eq(ingredients.id, recipeIngredients.ingredientId))
    .where(eq(ingredients.name, ingredientName));
  return rows
    .map((row) => ({
      recipe: `${specSlotOf(row)}/${row.name}`,
      amount: row.amount,
    }))
    .sort((a, b) => a.recipe.localeCompare(b.recipe));
}

const LUNCH_NAMES = [
  "소고기 등심 + 밥",
  "소고기 안심 + 밥",
  "제육볶음 + 밥",
  "오징어볶음 + 밥",
  "차돌박이 숙주볶음 + 밥",
  "두부 김치찌개 + 밥",
  "돼지 목살 구이 + 밥",
  "새우 볶음 + 밥",
];
const DINNER_NAMES = [
  "연어 구이 + 밥",
  "새우 + 두부 + 밥",
  "대구 구이 + 밥",
  "돼지 목살 구이 + 밥",
  "닭가슴살 스테이크 + 밥",
  "차돌박이 숙주볶음 + 밥",
  "소고기 등심 + 밥",
];
const ALL_MEALS = [
  ...LUNCH_NAMES.map((name) => `lunch/${name}`),
  ...DINNER_NAMES.map((name) => `dinner/${name}`),
].sort((a, b) => a.localeCompare(b));

describe("B-03 재료 시드", () => {
  it("1번: SPEC 4장의 재료 22개와 소금·후추가 한 행씩, 합계 23행이다", async () => {
    const names = (await allIngredients()).map((row) => row.name);

    expect(names).toHaveLength(23);
    expect([...names].sort()).toEqual(
      [
        "등심",
        "안심",
        "목살",
        "손질 오징어",
        "차돌박이",
        "두부",
        "새우",
        "연어",
        "대구(또는 광어)",
        "닭가슴살",
        "계란",
        "단백질 파우더",
        "현미밥",
        "바나나",
        "사과",
        "김치",
        "양파",
        "다진마늘",
        "마늘",
        "고추장",
        "숙주",
        "올리브유",
        "소금·후추",
      ].sort(),
    );
  });

  it("2번: 상시 재고는 정확히 6개이고 양파와 마늘은 아니다 (Q9)", async () => {
    const rows = await allIngredients();
    const staples = rows.filter((row) => row.isStaple).map((row) => row.name);

    expect(staples.sort()).toEqual(
      [
        "김치",
        "다진마늘",
        "단백질 파우더",
        "고추장",
        "올리브유",
        "소금·후추",
      ].sort(),
    );
    expect(rows.find((row) => row.name === "양파")?.isStaple).toBe(false);
    expect(rows.find((row) => row.name === "마늘")?.isStaple).toBe(false);
  });

  it("3번: 카테고리 (S6: 바나나·사과는 탄수화물)", async () => {
    const rows = await allIngredients();
    const namesIn = (category: string) =>
      rows
        .filter((row) => row.category === category)
        .map((row) => row.name)
        .sort();

    expect(namesIn("protein")).toEqual(
      [
        "등심",
        "안심",
        "목살",
        "손질 오징어",
        "차돌박이",
        "새우",
        "연어",
        "대구(또는 광어)",
        "닭가슴살",
        "계란",
        "두부",
        "단백질 파우더",
      ].sort(),
    );
    expect(namesIn("carb")).toEqual(["현미밥", "바나나", "사과"].sort());
    expect(namesIn("veg_seasoning")).toEqual(
      [
        "김치",
        "양파",
        "다진마늘",
        "마늘",
        "고추장",
        "숙주",
        "올리브유",
        "소금·후추",
      ].sort(),
    );
  });

  it("4번: 단위 (Q9: 양파는 개, 마늘은 쪽)", async () => {
    const rows = await allIngredients();
    const unitOf = Object.fromEntries(rows.map((row) => [row.name, row.unit]));

    expect(unitOf).toEqual({
      등심: "g",
      안심: "g",
      목살: "g",
      "손질 오징어": "g",
      차돌박이: "g",
      새우: "g",
      연어: "g",
      "대구(또는 광어)": "g",
      닭가슴살: "g",
      계란: "개",
      두부: "모",
      숙주: "봉",
      "단백질 파우더": "스쿱",
      현미밥: "개",
      바나나: "개",
      사과: "개",
      양파: "개",
      마늘: "쪽",
      // SPEC이 분량을 정하지 않은 5개는 단위도 없다. 지어내지 않는다.
      김치: null,
      다진마늘: null,
      고추장: null,
      올리브유: null,
      소금·후추: null,
    });
  });

  it("5번: 쿠팡 검색어는 목살 '돼지 목살 구이용', 대구(또는 광어) '대구', 현미밥 '즉석 현미밥'이고 나머지 20개는 재료 이름이다 (Q10)", async () => {
    const rows = await allIngredients();
    const changed: Record<string, string> = {
      목살: "돼지 목살 구이용",
      "대구(또는 광어)": "대구",
      현미밥: "즉석 현미밥",
    };

    const sameAsName = rows.filter((row) => row.coupangQuery === row.name);
    expect(sameAsName).toHaveLength(20);
    for (const row of rows) {
      expect(row.coupangQuery, row.name).toBe(changed[row.name] ?? row.name);
    }
  });

  it("6번: 두 번 실행해도 재료가 중복으로 생기지 않는다", async () => {
    expect(firstRun.ingredientsAdded).toBe(23);
    expect(secondRun.ingredientsAdded).toBe(0);
    expect(await allIngredients()).toHaveLength(23);
  });

  it("구매 단위: 계란은 10구·15구 판, 두부는 모 단위, 현미밥은 개수이고 나머지는 없다 (SPEC 5장-4)", async () => {
    const rows = await allIngredients();
    const withPack = Object.fromEntries(
      rows
        .filter((row) => row.packSize !== null)
        .map((row) => [row.name, row.packSize]),
    );

    expect(withPack).toEqual({ 계란: [10, 15], 두부: [1], 현미밥: [1] });
  });

  it("다시 실행해도 앱에서 고친 값은 되돌아가지 않는다 (없는 것만 넣는다)", async () => {
    await test.db
      .update(ingredients)
      .set({ coupangQuery: "소고기 등심 구이용" })
      .where(eq(ingredients.name, "등심"));

    await seedUserDefaults(test.db, TEST_OWNER);

    const [row] = await test.db
      .select()
      .from(ingredients)
      .where(eq(ingredients.name, "등심"));
    expect(row?.coupangQuery).toBe("소고기 등심 구이용");
    await test.db
      .update(ingredients)
      .set({ coupangQuery: "등심" })
      .where(eq(ingredients.name, "등심"));
  });
});

describe("B-04 레시피 시드 19개", () => {
  it("1번: lunch 8, dinner 7, snack 4, 합계 19행이고 모두 활성이다", async () => {
    const rows = await test.db.select().from(recipes);
    const countOf = (slot: Slot) =>
      rows.filter((row) => specSlotOf(row) === slot).length;

    expect(rows).toHaveLength(19);
    expect([countOf("lunch"), countOf("dinner"), countOf("snack")]).toEqual([
      8, 7, 4,
    ]);
    expect(rows.every((row) => row.isActive)).toBe(true);
  });

  it("B3-23 5번: 쓰일 끼니는 점심만 3·저녁만 3·둘 다 9·간식 4다 (같은 이름 3쌍만 끼니 하나)", async () => {
    const rows = await test.db.select().from(recipes);
    const byMeal = (meal: RecipeMeal) =>
      rows
        .filter((row) => row.meal === meal)
        .map((row) => row.name)
        .sort();
    const pairs = [
      "돼지 목살 구이 + 밥",
      "소고기 등심 + 밥",
      "차돌박이 숙주볶음 + 밥",
    ];
    expect(byMeal("lunch")).toEqual(pairs);
    expect(byMeal("dinner")).toEqual(pairs);
    expect(byMeal("lunch_dinner")).toEqual(
      Object.keys(SPEC_SLOT_OF_BOTH).sort(),
    );
    expect(byMeal("snack")).toHaveLength(4);
  });

  it("2번: 19개의 칼로리·단백질이 SPEC 4장 표와 같다 (저녁은 괄호 밖 값)", async () => {
    const rows = await test.db.select().from(recipes);
    const actual = rows
      .map(
        (row) =>
          `${specSlotOf(row)}/${row.name}: ${row.kcal} kcal, ${row.proteinG} g`,
      )
      .sort();

    expect(actual).toEqual(
      [
        "lunch/소고기 등심 + 밥: 720 kcal, 60 g",
        "lunch/소고기 안심 + 밥: 650 kcal, 53 g",
        "lunch/제육볶음 + 밥: 700 kcal, 45 g",
        "lunch/오징어볶음 + 밥: 650 kcal, 50 g",
        "lunch/차돌박이 숙주볶음 + 밥: 750 kcal, 45 g",
        "lunch/두부 김치찌개 + 밥: 650 kcal, 50 g",
        "lunch/돼지 목살 구이 + 밥: 720 kcal, 55 g",
        "lunch/새우 볶음 + 밥: 620 kcal, 45 g",
        "dinner/연어 구이 + 밥: 675 kcal, 55 g",
        "dinner/새우 + 두부 + 밥: 625 kcal, 53 g",
        "dinner/대구 구이 + 밥: 625 kcal, 58 g",
        "dinner/돼지 목살 구이 + 밥: 695 kcal, 58 g",
        "dinner/닭가슴살 스테이크 + 밥: 655 kcal, 65 g",
        "dinner/차돌박이 숙주볶음 + 밥: 725 kcal, 48 g",
        "dinner/소고기 등심 + 밥: 755 kcal, 65 g",
        "snack/셰이크 2스쿱 + 바나나: 340 kcal, 50 g",
        "snack/셰이크 2스쿱 + 사과: 330 kcal, 50 g",
        "snack/셰이크 1스쿱 + 바나나: 220 kcal, 25 g",
        "snack/셰이크 1스쿱 + 삶은 계란: 190 kcal, 31 g",
      ].sort(),
    );
  });

  it("3번: 목살 분량은 제육볶음 180 g, 두부 김치찌개 130 g, 점심·저녁 돼지 목살 구이 각 200 g이다", async () => {
    expect(await recipesUsing("목살")).toEqual([
      { recipe: "dinner/돼지 목살 구이 + 밥", amount: 200 },
      { recipe: "lunch/돼지 목살 구이 + 밥", amount: 200 },
      { recipe: "lunch/두부 김치찌개 + 밥", amount: 130 },
      { recipe: "lunch/제육볶음 + 밥", amount: 180 },
    ]);
  });

  it("3번: 두부 '반 모'는 0.5모, '1모'는 1모다", async () => {
    expect(await recipesUsing("두부")).toEqual([
      { recipe: "dinner/닭가슴살 스테이크 + 밥", amount: 0.5 },
      { recipe: "dinner/대구 구이 + 밥", amount: 0.5 },
      { recipe: "dinner/돼지 목살 구이 + 밥", amount: 0.5 },
      { recipe: "dinner/새우 + 두부 + 밥", amount: 0.5 },
      { recipe: "dinner/연어 구이 + 밥", amount: 0.5 },
      { recipe: "lunch/두부 김치찌개 + 밥", amount: 1 },
      { recipe: "lunch/새우 볶음 + 밥", amount: 0.5 },
    ]);
  });

  it("3번: 점심 8개·저녁 7개 모두 현미밥 1개이고 간식에는 없다", async () => {
    expect(await recipesUsing("현미밥")).toEqual(
      ALL_MEALS.map((recipe) => ({ recipe, amount: 1 })),
    );
  });

  it("3번: 레시피별 재료와 분량이 SPEC 4장의 재료 칸과 같다 (대표 4개를 통째로 비교)", async () => {
    expect(await ingredientsOf("lunch", "오징어볶음 + 밥")).toEqual({
      "손질 오징어": 250,
      양파: 1,
      다진마늘: null,
      고추장: null,
      현미밥: 1,
      김치: null,
      계란: 1,
    });
    expect(await ingredientsOf("lunch", "새우 볶음 + 밥")).toEqual({
      새우: 150,
      다진마늘: null,
      올리브유: null,
      두부: 0.5,
      현미밥: 1,
      김치: null,
    });
    expect(await ingredientsOf("dinner", "대구 구이 + 밥")).toEqual({
      "대구(또는 광어)": 200,
      두부: 0.5,
      김치: null,
      계란: 1,
      현미밥: 1,
    });
    expect(await ingredientsOf("snack", "셰이크 1스쿱 + 삶은 계란")).toEqual({
      "단백질 파우더": 1,
      계란: 1,
    });
  });

  it("4번: 주 단백질 분류 (Q2). 간식 4개는 없다", async () => {
    const rows = await test.db.select().from(recipes);
    const actual: Record<string, MainProtein | null> = Object.fromEntries(
      rows.map((row) => [`${specSlotOf(row)}/${row.name}`, row.mainProtein]),
    );

    expect(actual).toEqual({
      "lunch/소고기 등심 + 밥": "beef",
      "lunch/소고기 안심 + 밥": "beef",
      "lunch/차돌박이 숙주볶음 + 밥": "beef",
      "dinner/차돌박이 숙주볶음 + 밥": "beef",
      "dinner/소고기 등심 + 밥": "beef",
      "lunch/제육볶음 + 밥": "pork",
      "lunch/돼지 목살 구이 + 밥": "pork",
      "dinner/돼지 목살 구이 + 밥": "pork",
      "dinner/닭가슴살 스테이크 + 밥": "chicken",
      "lunch/오징어볶음 + 밥": "seafood",
      "lunch/새우 볶음 + 밥": "seafood",
      "dinner/연어 구이 + 밥": "seafood",
      "dinner/새우 + 두부 + 밥": "seafood",
      "dinner/대구 구이 + 밥": "seafood",
      "lunch/두부 김치찌개 + 밥": "tofu",
      "snack/셰이크 2스쿱 + 바나나": null,
      "snack/셰이크 2스쿱 + 사과": null,
      "snack/셰이크 1스쿱 + 바나나": null,
      "snack/셰이크 1스쿱 + 삶은 계란": null,
    });
  });

  it("5번: 양파는 양파가 든 7개 레시피에만 연결돼 있고 모두 1개다 (Q9)", async () => {
    expect(await recipesUsing("양파")).toEqual([
      { recipe: "dinner/소고기 등심 + 밥", amount: 1 },
      { recipe: "dinner/차돌박이 숙주볶음 + 밥", amount: 1 },
      { recipe: "lunch/두부 김치찌개 + 밥", amount: 1 },
      { recipe: "lunch/소고기 등심 + 밥", amount: 1 },
      { recipe: "lunch/오징어볶음 + 밥", amount: 1 },
      { recipe: "lunch/제육볶음 + 밥", amount: 1 },
      { recipe: "lunch/차돌박이 숙주볶음 + 밥", amount: 1 },
    ]);
  });

  it("6번: 마늘은 점심·저녁 돼지 목살 구이 2개에만 연결돼 있고 모두 10쪽이다 (Q9)", async () => {
    expect(await recipesUsing("마늘")).toEqual([
      { recipe: "dinner/돼지 목살 구이 + 밥", amount: 10 },
      { recipe: "lunch/돼지 목살 구이 + 밥", amount: 10 },
    ]);
  });

  it("6번: 다진마늘이 든 5개 레시피에는 마늘이 아니라 다진마늘이 분량 없이 연결돼 있다", async () => {
    expect(await recipesUsing("다진마늘")).toEqual([
      { recipe: "dinner/새우 + 두부 + 밥", amount: null },
      { recipe: "lunch/두부 김치찌개 + 밥", amount: null },
      { recipe: "lunch/새우 볶음 + 밥", amount: null },
      { recipe: "lunch/오징어볶음 + 밥", amount: null },
      { recipe: "lunch/제육볶음 + 밥", amount: null },
    ]);
  });

  it("7번: 김치는 점심 8개·저녁 7개 전부에 분량 없이 연결돼 있다", async () => {
    expect(await recipesUsing("김치")).toEqual(
      ALL_MEALS.map((recipe) => ({ recipe, amount: null })),
    );
  });

  it("7번: 고추장은 제육볶음과 오징어볶음, 올리브유는 점심 새우 볶음과 저녁 새우 + 두부에 분량 없이 연결돼 있다", async () => {
    expect(await recipesUsing("고추장")).toEqual([
      { recipe: "lunch/오징어볶음 + 밥", amount: null },
      { recipe: "lunch/제육볶음 + 밥", amount: null },
    ]);
    expect(await recipesUsing("올리브유")).toEqual([
      { recipe: "dinner/새우 + 두부 + 밥", amount: null },
      { recipe: "lunch/새우 볶음 + 밥", amount: null },
    ]);
  });

  it("7번: 단백질 파우더 분량은 SPEC대로 1스쿱 또는 2스쿱이다", async () => {
    expect(await recipesUsing("단백질 파우더")).toEqual([
      { recipe: "snack/셰이크 1스쿱 + 바나나", amount: 1 },
      { recipe: "snack/셰이크 1스쿱 + 삶은 계란", amount: 1 },
      { recipe: "snack/셰이크 2스쿱 + 바나나", amount: 2 },
      { recipe: "snack/셰이크 2스쿱 + 사과", amount: 2 },
    ]);
  });

  it("7번: 분량이 없는 연결은 김치, 다진마늘, 고추장, 올리브유뿐이다 (분량을 지어내지 않는다)", async () => {
    const rows = await test.db
      .selectDistinct({ name: ingredients.name })
      .from(recipeIngredients)
      .innerJoin(
        ingredients,
        eq(ingredients.id, recipeIngredients.ingredientId),
      )
      .where(isNull(recipeIngredients.amount));

    expect(rows.map((row) => row.name).sort()).toEqual(
      ["김치", "다진마늘", "고추장", "올리브유"].sort(),
    );
  });

  it("7번: 소금·후추는 SPEC 4장의 어느 레시피에도 적혀 있지 않아 연결이 없다", async () => {
    expect(await recipesUsing("소금·후추")).toEqual([]);
  });

  it("8번: 두 번 실행해도 레시피와 재료 연결이 중복으로 생기지 않는다", async () => {
    expect(firstRun.recipesAdded).toBe(19);
    expect(secondRun.recipesAdded).toBe(0);
    expect(await test.db.select().from(recipes)).toHaveLength(19);
    // 연결 수: 점심 4+4+6+7+5+6+4+6 = 42, 저녁 5+7+5+5+5+5+5 = 37, 간식 2×4 = 8
    expect(await test.db.select().from(recipeIngredients)).toHaveLength(87);
  });
});

describe("v3 공용 시드 단계 (배포 자동화·운영 setup·pnpm db:seed, 리더십 A안)", () => {
  it("주인 없는 줄을 넣지 않고 건너뜀을 돌려준다. DB는 그대로다", async () => {
    const count = async () => ({
      ingredients: (await test.db.select().from(ingredients)).length,
      recipes: (await test.db.select().from(recipes)).length,
    });
    const before = await count();
    expect(await seedDatabase(test.db)).toEqual({
      ingredientsAdded: 0,
      recipesAdded: 0,
      settingsAdded: false,
      skipped: true,
    });
    expect(await count()).toEqual(before);
  });
});

describe("싫어하는 재료 문장: 새 사용자는 빈 칸 (승인 때 복사, B3-12)", () => {
  async function dislikedOf(userId: UserId): Promise<string | undefined> {
    const [row] = await test.db
      .select({ text: settings.dislikedIngredients })
      .from(settings)
      .where(eq(settings.userId, userId));
    return row?.text;
  }

  it("options 없이 넣으면 빈 문장이다. 심바의 문장(SPEC 3장)은 들어가지 않는다", async () => {
    const fresh = "seed-fresh-user" as UserId;
    await insertApprovedUser(test.db, fresh);
    await seedUserDefaults(test.db, fresh);

    expect(await dislikedOf(fresh)).toBe("");
  });

  it("심바 계정을 흉내 내는 준비물은 문장을 넘겨 넣는다. 이미 줄이 있으면 다시 넣어도 바뀌지 않는다", async () => {
    const simbaLike = "seed-simba-like" as UserId;
    await insertApprovedUser(test.db, simbaLike);
    await seedUserDefaults(test.db, simbaLike, {
      dislikedIngredients: SEED_DISLIKED_INGREDIENTS,
    });
    expect(await dislikedOf(simbaLike)).toBe(SEED_DISLIKED_INGREDIENTS);

    await seedUserDefaults(test.db, simbaLike);
    expect(await dislikedOf(simbaLike)).toBe(SEED_DISLIKED_INGREDIENTS);
  });
});
