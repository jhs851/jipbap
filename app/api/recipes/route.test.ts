import { describe, expect, it, vi } from "vitest";
import { getRecipeListView } from "../../../data/recipes.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../data/testing/route-test-database.ts";
import type {
  RecipeFormIngredientsSuccess,
  RecipeListSuccess,
  ShoppingListSuccess,
} from "../../../domain/api-responses.ts";
import { MEAL_TARGET_RANGES } from "../../../domain/meal-target-range.ts";
import type { RecipeFormInput } from "../../../domain/recipe-input.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
  withTestSession,
} from "../_shared/testing/route-request.ts";

// B2-07 앱용 API: 레시피 목록과 추가. 실제 route.ts의 GET·POST를 부른다. 재료 id는 GET /api/ingredients로,
// 장보기 링크는 B2-06의 실제 route.ts로 읽는다. 앱의 DB만 메모리 DB로 바꿔 끼운다 (docs/api-v2.md 7.1).
// 값은 v1 B-18(data/recipes.b18.test.ts)에서 옮겨 적었다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { GET, POST } = await import("./route.ts");
const { GET: GET_INGREDIENTS } = await import("../ingredients/route.ts");
const { GET: GET_SHOPPING } = await import(
  "../weeks/[weekStart]/shopping-list/route.ts"
);

const TODAY = "2026-12-02";
const THIS_WEEK = "2026-11-30";

const test = setUpRouteTestDatabase({ today: TODAY });

async function readList(): Promise<RecipeListSuccess> {
  const response = await GET(apiRequest("GET", "/api/recipes"));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  return response.json();
}

async function ingredientId(name: string): Promise<number> {
  const body: RecipeFormIngredientsSuccess = await (
    await GET_INGREDIENTS(apiRequest("GET", "/api/ingredients"))
  ).json();
  const found = body.view.find((ingredient) => ingredient.name === name);
  if (found === undefined) throw new Error(`재료가 없다: ${name}`);
  return found.id;
}

/** v1 B-18 1번의 값: 저녁, 닭, 닭가슴살 200 g + 현미밥 1개, 700 kcal, 60 g. */
async function drumstickInput(): Promise<RecipeFormInput> {
  return {
    slot: "dinner",
    name: "테스트 닭다리",
    mainProtein: "chicken",
    kcal: 700,
    proteinG: 60,
    ingredients: [
      {
        kind: "existing",
        ingredientId: await ingredientId("닭가슴살"),
        amount: 200,
      },
      {
        kind: "existing",
        ingredientId: await ingredientId("현미밥"),
        amount: 1,
      },
    ],
  };
}

function add(body: unknown) {
  return POST(jsonRequest("POST", "/api/recipes", body));
}

describe("B2-07 1번: 시드 직후의 레시피 목록", () => {
  it("옛 묶음(groups)은 점심 12, 저녁 12, 간식 4개(B3-23 뒤 둘 다 9개는 두 묶음에 모두), 새 묶음(sections)은 점심·저녁 15, 간식 4개가 이름·끼니·주 단백질·칼로리·단백질·활성 여부와 함께 온다", async () => {
    const { ok, view } = await readList();

    expect(ok).toBe(true);
    expect(
      view.groups.map((group) => [group.slot, group.recipes.length]),
    ).toEqual([
      ["lunch", 12],
      ["dinner", 12],
      ["snack", 4],
    ]);
    expect(
      view.sections?.map((section) => [
        section.section,
        section.recipes.length,
      ]),
    ).toEqual([
      ["main", 15],
      ["snack", 4],
    ]);
    const lunch = view.groups[0].recipes.find(
      (recipe) => recipe.name === "소고기 안심 + 밥",
    );
    expect(lunch).toEqual({
      id: expect.any(Number),
      name: "소고기 안심 + 밥",
      meals: ["lunch", "dinner"],
      slot: "lunch",
      mainProtein: "beef",
      kcal: 650,
      proteinG: 53,
      // 탄수·지방은 PO2-01 추정치(39.4 / 32.6 g의 반올림)이고 추정으로 표시된다 (B2-11)
      carbG: 39,
      fatG: 33,
      carbFatEstimated: true,
      isActive: true,
      // B3-25: 두 끼가 아니라 한 끼 몫이 위 값 그대로
      twoMeals: false,
      perMeal: { kcal: 650, proteinG: 53, carbG: 39, fatG: 33 },
    });
    const snack = view.groups[2].recipes[0];
    expect(snack.mainProtein).toBeNull();
  });

  it("view 전체가 웹 레시피 화면이 받는 값(getRecipeListView)과 같다", async () => {
    // 앱용 API는 끼니별 목표 범위(B2-40)를 더한다
    expect((await readList()).view).toEqual(
      JSON.parse(
        JSON.stringify({
          ...(await getRecipeListView(test.userId, test.db)),
          targetRanges: MEAL_TARGET_RANGES,
        }),
      ),
    );
  });
});

describe("B2-07 2번: 레시피 추가 (v1 B-18 1번의 값)", () => {
  it('저장되고, 목록 저녁 묶음에 "테스트 닭다리"가 온다', async () => {
    const response = await add(await drumstickInput());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      recipeId: expect.any(Number),
      warnings: expect.any(Array),
    });
    const dinner = (await readList()).view.groups.find(
      (group) => group.slot === "dinner",
    );
    expect(dinner?.recipes.at(-1)).toMatchObject({
      name: "테스트 닭다리",
      mainProtein: "chicken",
      kcal: 700,
      proteinG: 60,
      isActive: true,
    });
  });

  it('숫자 칸은 폼 글자("700")로 보내도 된다 (v1과 같다)', async () => {
    const input = await drumstickInput();

    const response = await add({ ...input, kcal: "700", proteinG: "60" });

    expect(await response.json()).toMatchObject({ ok: true });
  });
});

describe("B2-07 4번: 칼로리를 비운 입력", () => {
  it.each([[""], [null]])(
    "칼로리 %j면 저장되지 않고 칼로리 항목을 가리키는 거절 사유가 온다",
    async (kcal) => {
      const before = await readList();

      const response = await add({ ...(await drumstickInput()), kcal });

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body).toMatchObject({ ok: false, reason: "invalid_input" });
      expect(body.errors).toContainEqual({ field: "kcal", code: "required" });
      expect(await readList()).toEqual(before);
    },
  );
});

describe("B2-07 6번: 새 재료와 함께 저장하면 장보기 링크가 그 검색어로 만들어진다 (v1 Q10)", () => {
  it("새 재료 '부채살'(단백질, g, 검색어 '소고기 부채살 구이용')을 쓰는 확정 식단의 링크 q 값이 그 검색어다", async () => {
    const input = await drumstickInput();
    const response = await add({
      ...input,
      name: "부채살 구이 + 밥",
      mainProtein: "beef",
      ingredients: [
        {
          kind: "new",
          name: "부채살",
          category: "protein",
          unit: "g",
          coupangQuery: "소고기 부채살 구이용",
          amount: 200,
        },
        input.ingredients[1],
      ],
    });
    expect(await response.json()).toMatchObject({ ok: true });

    const day = [
      "소고기 안심 + 밥",
      "셰이크 2스쿱 + 바나나",
      "부채살 구이 + 밥",
    ] as const;
    const days: WeekDays = {
      mon: day,
      tue: day,
      wed: day,
      thu: day,
      fri: day,
      sat: day,
      sun: ["cheat", "셰이크 2스쿱 + 바나나", "부채살 구이 + 밥"],
    };
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days,
    });

    const shopping: ShoppingListSuccess = await (
      await GET_SHOPPING(
        apiRequest("GET", `/api/weeks/${THIS_WEEK}/shopping-list`),
        routeParams({ weekStart: THIS_WEEK }),
      )
    ).json();
    const flank = shopping.view.list?.categories
      .flatMap((group) => group.items)
      .find((item) => item.name === "부채살");
    expect(flank).toMatchObject({ kind: "quantity", neededAmount: 1400 });
    // 앱용 API의 링크라 판매 단계 무게가 붙는다 (B2-25: 1,400 g → 1kg)
    expect(new URL(flank?.coupangUrl ?? "").searchParams.get("q")).toBe(
      "소고기 부채살 구이용 1kg",
    );
    // 다음 폼부터 선택 칸에 나온다
    expect(await ingredientId("부채살")).toEqual(expect.any(Number));
  });
});

describe("요청 모양이 틀림 (docs/api-v2.md 2.4)", () => {
  it("Content-Type이 JSON이 아니면 415이고 저장하지 않는다", async () => {
    const before = await readList();

    const response = await POST(
      new Request("http://localhost/api/recipes", {
        method: "POST",
        body: JSON.stringify(await drumstickInput()),
        headers: withTestSession({ "Content-Type": "text/plain" }),
      }),
    );

    expect(response.status).toBe(415);
    expect(await readList()).toEqual(before);
  });

  it("본문이 배열이면 400 invalid_input이다", async () => {
    const response = await add([]);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
    });
  });

  it("DB에 닿지 못하면 목록 읽기는 500 unexpected다", async () => {
    test.disconnect();
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await GET(apiRequest("GET", "/api/recipes"));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ ok: false, reason: "unexpected" });
  });
});

describe("B2-10 1번: 탄수화물·지방을 넣어 추가한다 (v2 A4)", () => {
  async function addedItem(extra: Record<string, unknown>) {
    const response = await add({ ...(await drumstickInput()), ...extra });
    const body = await response.json();
    expect(body).toMatchObject({ ok: true });
    const dinner = (await readList()).view.groups.find(
      (group) => group.slot === "dinner",
    );
    return dinner?.recipes.find((recipe) => recipe.id === body.recipeId);
  }

  it("탄수화물 40 g, 지방 20 g을 넣어 저장하고 읽으면 40과 20이 온다", async () => {
    expect(await addedItem({ carbG: 40, fatG: 20 })).toMatchObject({
      carbG: 40,
      fatG: 20,
    });
  });

  it.each([
    ["비움(null)", { carbG: null, fatG: null }],
    ["빈 글자", { carbG: "", fatG: " " }],
    ["보내지 않음", {}],
  ])('%s이면 "값 없음"(null)이 온다. 0이 아니다', async (_label, extra) => {
    expect(await addedItem(extra)).toMatchObject({ carbG: null, fatG: null });
  });

  it("0은 0으로 저장된다 (값 없음과 다르다)", async () => {
    expect(await addedItem({ carbG: 0, fatG: "0" })).toMatchObject({
      carbG: 0,
      fatG: 0,
    });
  });

  it.each([
    [-1, "out_of_range"],
    [1.5, "not_integer"],
    ["abc", "not_integer"],
  ] as const)(
    "탄수화물 %j는 저장되지 않고 carbFatErrors에 %s가 온다",
    async (carbG, code) => {
      const before = await readList();

      const response = await add({
        ...(await drumstickInput()),
        carbG,
        fatG: 20,
      });

      expect(await response.json()).toEqual({
        ok: false,
        reason: "invalid_input",
        errors: [],
        lineErrors: [],
        carbFatErrors: [{ field: "carbG", code }],
        lineNutritionErrors: [],
        stepsErrors: [],
        mealsErrors: [],
      });
      expect(await readList()).toEqual(before);
    },
  );
});

describe("B2-10 6번 (구현 뒤 추가된 조건, 경계): 탄수·지방의 양 끝과 바로 바깥", () => {
  /** 상한은 DB 정수 칸의 최댓값이다 (칼로리·단백질과 같은 v1 규칙, API 문서(v2) 5.3). */
  const UPPER = 2_147_483_647;

  async function addWith(extra: Record<string, unknown>) {
    return (await add({ ...(await drumstickInput()), ...extra })).json();
  }

  it.each([
    ["하한 0", 0],
    ["상한", UPPER],
  ])(
    "%s(%d)은 탄수·지방 모두 저장되고 그대로 읽힌다",
    async (_label, value) => {
      const body = await addWith({ carbG: value, fatG: value });
      expect(body).toMatchObject({ ok: true });
      const dinner = (await readList()).view.groups.find(
        (group) => group.slot === "dinner",
      );
      expect(
        dinner?.recipes.find((recipe) => recipe.id === body.recipeId),
      ).toMatchObject({ carbG: value, fatG: value, carbFatEstimated: false });
    },
  );

  it.each([
    ["carbG", -1, "out_of_range"],
    ["carbG", UPPER + 1, "out_of_range"],
    ["carbG", 40.5, "not_integer"],
    ["carbG", "40.5", "not_integer"],
    ["fatG", -1, "out_of_range"],
    ["fatG", UPPER + 1, "out_of_range"],
    ["fatG", 40.5, "not_integer"],
  ] as const)(
    "%s %j는 저장되지 않고 그 항목에 %s가 온다",
    async (field, value, code) => {
      const before = await readList();
      const other = field === "carbG" ? "fatG" : "carbG";
      expect(await addWith({ [field]: value, [other]: 20 })).toEqual({
        ok: false,
        reason: "invalid_input",
        errors: [],
        lineErrors: [],
        carbFatErrors: [{ field, code }],
        lineNutritionErrors: [],
        stepsErrors: [],
        mealsErrors: [],
      });
      expect(await readList()).toEqual(before);
    },
  );
});

describe("B2-26: 새 재료를 만들 때 영양 값과 출처를 함께 저장한다", () => {
  async function addWithNewIngredient(newLine: Record<string, unknown>) {
    const input = await drumstickInput();
    return add({
      ...input,
      name: "테스트 닭다리 구이 + 밥",
      ingredients: [
        {
          kind: "new",
          name: "테스트 닭다리",
          category: "protein",
          unit: "g",
          coupangQuery: null,
          amount: 150,
          ...newLine,
        },
        input.ingredients[1],
      ],
    });
  }

  async function formIngredient(name: string) {
    const body: RecipeFormIngredientsSuccess = await (
      await GET_INGREDIENTS(apiRequest("GET", "/api/ingredients"))
    ).json();
    return body.view.find((ingredient) => ingredient.name === name);
  }

  it("2번: 100 g당 180·18·0·12와 출처 '직접 입력'을 보내면 재료 목록에 그 값과 출처가 온다", async () => {
    const response = await addWithNewIngredient({
      nutrition: { kcal: 180, proteinG: 18, carbG: 0, fatG: 12 },
      nutritionSource: "직접 입력",
    });

    expect(await response.json()).toMatchObject({ ok: true });
    expect(await formIngredient("테스트 닭다리")).toMatchObject({
      nutrition: {
        kcal: 180,
        proteinG: 18,
        carbG: 0,
        fatG: 12,
        basis: { amount: 100, unit: "g" },
      },
      nutritionSource: "직접 입력",
    });
  });

  it("2번: 영양 칸을 비워 보내도 재료와 레시피는 저장되고 값 없음(null)이다", async () => {
    const response = await addWithNewIngredient({
      nutrition: { kcal: "", proteinG: null, carbG: "", fatG: null },
      nutritionSource: "직접 입력",
    });

    expect(await response.json()).toMatchObject({ ok: true });
    expect(await formIngredient("테스트 닭다리")).toMatchObject({
      nutrition: null,
      nutritionSource: null,
    });
  });

  it("개 단위 새 재료의 기준 분량은 1개다", async () => {
    await addWithNewIngredient({
      unit: "개",
      amount: 2,
      nutrition: { kcal: 90.5, proteinG: 7.25, carbG: 1, fatG: 6 },
    });

    expect((await formIngredient("테스트 닭다리"))?.nutrition).toEqual({
      kcal: 90.5,
      proteinG: 7.25,
      carbG: 1,
      fatG: 6,
      basis: { amount: 1, unit: "개" },
    });
  });

  it.each([
    [
      { kcal: -1, proteinG: 18, carbG: 0, fatG: 12 },
      [{ field: "kcal", code: "out_of_range" }],
    ],
    [
      { kcal: 10001, proteinG: 18, carbG: 0, fatG: 12 },
      [{ field: "kcal", code: "out_of_range" }],
    ],
    [
      { kcal: 180, proteinG: 1001, carbG: 0, fatG: 12 },
      [{ field: "proteinG", code: "out_of_range" }],
    ],
    [
      { kcal: 180, proteinG: 18.125, carbG: 0, fatG: 12 },
      [{ field: "proteinG", code: "too_precise" }],
    ],
    [
      { kcal: 180, proteinG: 18, carbG: "", fatG: 12 },
      [{ field: "carbG", code: "required" }],
    ],
  ])(
    "4번: 영양 값 %j는 저장되지 않고 그 칸의 거절 사유가 온다",
    async (nutrition, errors) => {
      const before = await readList();

      const response = await addWithNewIngredient({ nutrition });

      expect(await response.json()).toEqual({
        ok: false,
        reason: "invalid_input",
        errors: [],
        lineErrors: [],
        carbFatErrors: [],
        lineNutritionErrors: errors.map((error) => ({ line: 0, ...error })),
        stepsErrors: [],
        mealsErrors: [],
      });
      expect(await readList()).toEqual(before);
      expect(await formIngredient("테스트 닭다리")).toBeUndefined();
    },
  );

  it("출처가 500자를 넘으면 too_long이다", async () => {
    const response = await addWithNewIngredient({
      nutrition: { kcal: 180, proteinG: 18, carbG: 0, fatG: 12 },
      nutritionSource: "가".repeat(501),
    });

    expect((await response.json()).lineNutritionErrors).toEqual([
      { line: 0, field: "nutritionSource", code: "too_long" },
    ]);
  });
});
