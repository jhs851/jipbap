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
import type { RecipeFormInput } from "../../../domain/recipe-input.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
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
  it("점심 8, 저녁 7, 간식 4개가 슬롯별로 이름·주 단백질·칼로리·단백질·활성 여부와 함께 온다", async () => {
    const { ok, view } = await readList();

    expect(ok).toBe(true);
    expect(
      view.groups.map((group) => [group.slot, group.recipes.length]),
    ).toEqual([
      ["lunch", 8],
      ["dinner", 7],
      ["snack", 4],
    ]);
    const lunch = view.groups[0].recipes.find(
      (recipe) => recipe.name === "소고기 안심 + 밥",
    );
    expect(lunch).toEqual({
      id: expect.any(Number),
      name: "소고기 안심 + 밥",
      slot: "lunch",
      mainProtein: "beef",
      kcal: 650,
      proteinG: 53,
      isActive: true,
    });
    const snack = view.groups[2].recipes[0];
    expect(snack.mainProtein).toBeNull();
  });

  it("view 전체가 웹 레시피 화면이 받는 값(getRecipeListView)과 같다", async () => {
    expect((await readList()).view).toEqual(
      JSON.parse(JSON.stringify(await getRecipeListView(test.db))),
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
        headers: { "Content-Type": "text/plain" },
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
