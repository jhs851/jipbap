import { describe, expect, it, vi } from "vitest";
import {
  addRecipe,
  getRecipeFormIngredients,
  getRecipeListView,
  updateRecipe,
} from "../../../data/recipes.ts";
import { setUpRouteTestDatabase } from "../../../data/testing/route-test-database.ts";
import type { RecipeFormInput } from "../../../domain/recipe-input.ts";
import { jsonRequest, routeParams } from "../_shared/testing/route-request.ts";

// B2-07 8·9번 (구현 뒤 추가된 조건): v1 B-18의 입력 경계값을 앱용 API로 보내면 웹 레시피 폼(v1)과 같은 결과가 온다.
// 웹 폼의 서버 액션과 앱용 API는 같은 data/ 함수(addRecipe·updateRecipe)를 부른다. 그래서 거절은 API 본문과
// data/ 함수의 결과가 같은지, 저장은 API로 저장한 값이 목록에 그대로 오는지 본다. 실제 route.ts를 부른다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { POST } = await import("./route.ts");
const { PUT } = await import("./[recipeId]/route.ts");
const { PUT: PUT_ACTIVE } = await import("./[recipeId]/active/route.ts");
const { POST: REGENERATE } = await import(
  "../weeks/[weekStart]/plan/regenerate/route.ts"
);

const TODAY = "2026-12-02";
const NEXT_WEEK = "2026-12-07";
const INTEGER_MAX = 2_147_483_647;

const test = setUpRouteTestDatabase({ today: TODAY });

async function ingredientId(name: string): Promise<number> {
  const found = (await getRecipeFormIngredients(test.userId, test.db)).find(
    (ingredient) => ingredient.name === name,
  );
  if (found === undefined) throw new Error(`없는 재료: ${name}`);
  return found.id;
}

async function baseInput(name = "경계 닭다리"): Promise<RecipeFormInput> {
  return {
    slot: "dinner",
    name,
    mainProtein: "chicken",
    kcal: 700,
    proteinG: 60,
    ingredients: [
      {
        kind: "existing",
        ingredientId: await ingredientId("닭가슴살"),
        amount: 200,
      },
    ],
  };
}

async function add(body: unknown) {
  const response = await POST(jsonRequest("POST", "/api/recipes", body));
  return { status: response.status, body: await response.json() };
}

async function update(recipeId: number, body: unknown) {
  const response = await PUT(
    jsonRequest("PUT", `/api/recipes/${recipeId}`, body),
    routeParams({ recipeId: String(recipeId) }),
  );
  return { status: response.status, body: await response.json() };
}

async function dinnerNamed(name: string) {
  const { groups } = await getRecipeListView(test.userId, test.db);
  return (
    groups.find((group) => group.slot === "dinner")?.recipes ?? []
  ).filter((recipe) => recipe.name === name);
}

type Edit = (input: RecipeFormInput) => RecipeFormInput;
const withLineAmount =
  (amount: number): Edit =>
  (input) => ({
    ...input,
    ingredients: input.ingredients.map((line) => ({ ...line, amount })),
  });

/** 거절되는 경계값: [이름, 입력 고치기, 기대하는 오류]. */
const REJECTED: readonly [string, Edit, unknown][] = [
  [
    "이름 41자",
    (input) => ({ ...input, name: "가".repeat(41) }),
    { errors: [{ field: "name", code: "too_long" }] },
  ],
  [
    "이름이 공백뿐",
    (input) => ({ ...input, name: "   " }),
    { errors: [{ field: "name", code: "required" }] },
  ],
  [
    "칼로리 0 (1보다 작음)",
    (input) => ({ ...input, kcal: 0 }),
    { errors: [{ field: "kcal", code: "out_of_range" }] },
  ],
  [
    "칼로리 정수 상한 +1",
    (input) => ({ ...input, kcal: INTEGER_MAX + 1 }),
    { errors: [{ field: "kcal", code: "out_of_range" }] },
  ],
  [
    "칼로리 소수",
    (input) => ({ ...input, kcal: 700.5 }),
    { errors: [{ field: "kcal", code: "not_integer" }] },
  ],
  [
    "단백질 -1",
    (input) => ({ ...input, proteinG: -1 }),
    { errors: [{ field: "proteinG", code: "out_of_range" }] },
  ],
  [
    "단백질 정수 상한 +1",
    (input) => ({ ...input, proteinG: INTEGER_MAX + 1 }),
    { errors: [{ field: "proteinG", code: "out_of_range" }] },
  ],
  [
    "분량 0",
    withLineAmount(0),
    { lineErrors: [{ line: 0, field: "amount", code: "out_of_range" }] },
  ],
  [
    "분량 상한 +0.01 (1,000,000)",
    withLineAmount(1_000_000),
    { lineErrors: [{ line: 0, field: "amount", code: "out_of_range" }] },
  ],
  [
    "분량 소수 세 자리",
    withLineAmount(0.005),
    { lineErrors: [{ line: 0, field: "amount", code: "too_precise" }] },
  ],
];

/** 저장되는 경계값: [이름, 입력 고치기, 목록에서 확인할 값]. */
const SAVED: readonly [string, Edit, { kcal: number; proteinG: number }][] = [
  [
    "칼로리 1 (하한)",
    (input) => ({ ...input, kcal: 1 }),
    { kcal: 1, proteinG: 60 },
  ],
  [
    "칼로리 정수 상한",
    (input) => ({ ...input, kcal: INTEGER_MAX }),
    { kcal: INTEGER_MAX, proteinG: 60 },
  ],
  [
    "단백질 0 (하한)",
    (input) => ({ ...input, proteinG: 0 }),
    { kcal: 700, proteinG: 0 },
  ],
  [
    "단백질 정수 상한",
    (input) => ({ ...input, proteinG: INTEGER_MAX }),
    { kcal: 700, proteinG: INTEGER_MAX },
  ],
  ["분량 0.01 (하한)", withLineAmount(0.01), { kcal: 700, proteinG: 60 }],
  [
    "분량 999,999.99 (상한)",
    withLineAmount(999_999.99),
    { kcal: 700, proteinG: 60 },
  ],
];

describe("B2-07 8번: 추가 — 거절되는 경계값은 웹 폼(v1 addRecipe)과 같은 거절이 오고 저장되지 않는다", () => {
  it.each(REJECTED)("%s", async (_label, edit, expected) => {
    const input = edit(await baseInput());
    const api = await add(input);
    expect(api.status).toBe(200);
    expect(api.body).toMatchObject({
      ok: false,
      reason: "invalid_input",
      ...(expected as object),
    });
    expect(api.body).toEqual(await addRecipe(test.userId, input, test.db));
    expect(await dinnerNamed(input.name)).toEqual([]);
  });
});

describe("B2-07 8번: 추가 — 저장되는 경계값은 저장되고 그 값이 목록에 온다", () => {
  it.each(SAVED)("%s", async (_label, edit, expected) => {
    const input = edit(await baseInput());
    const api = await add(input);
    expect(api.body).toEqual({
      ok: true,
      recipeId: expect.any(Number),
      warnings: expect.any(Array),
    });
    const [saved] = await dinnerNamed(input.name);
    expect(saved).toMatchObject(expected);
  });

  it("이름 40자(상한)와 이모지 40개(글자 수로 센다)는 저장된다", async () => {
    for (const name of ["가".repeat(40), "🍗".repeat(40)]) {
      const api = await add(await baseInput(name));
      expect(api.body.ok, name).toBe(true);
    }
  });

  it("같은 슬롯에 같은 이름의 레시피도 저장된다 (v1에는 이름이 겹치면 막는 규칙이 없다)", async () => {
    const input = await baseInput("겹치는 이름");
    expect((await add(input)).body.ok).toBe(true);
    expect((await add(input)).body.ok).toBe(true);
    expect(await dinnerNamed("겹치는 이름")).toHaveLength(2);
  });
});

describe("B2-07 8번: 수정 — 웹 폼(v1 updateRecipe)과 같은 결과", () => {
  it("이름 41자·칼로리 0·분량 0은 같은 거절이 오고 레시피는 그대로다", async () => {
    const created = await addRecipe(
      test.userId,
      await baseInput("고칠 레시피"),
      test.db,
    );
    if (!created.ok) throw new Error("추가하지 못했다");
    const recipeId = created.recipeId;
    for (const edit of [REJECTED[0][1], REJECTED[2][1], REJECTED[7][1]]) {
      const input = { ...edit(await baseInput("고칠 레시피")), recipeId };
      const api = await update(recipeId, input);
      expect(api.status).toBe(200);
      expect(api.body.ok).toBe(false);
      expect(api.body).toEqual(await updateRecipe(test.userId, input, test.db));
    }
    const [unchanged] = await dinnerNamed("고칠 레시피");
    expect(unchanged).toMatchObject({ kcal: 700, proteinG: 60 });
  });

  it("칼로리 정수 상한으로 고치면 저장된다", async () => {
    const created = await addRecipe(
      test.userId,
      await baseInput("고칠 레시피"),
      test.db,
    );
    if (!created.ok) throw new Error("추가하지 못했다");
    const input = {
      ...(await baseInput("고칠 레시피")),
      kcal: INTEGER_MAX,
      recipeId: created.recipeId,
    };
    expect((await update(created.recipeId, input)).body).toEqual({
      ok: true,
      recipeId: created.recipeId,
      warnings: expect.any(Array),
    });
    const [saved] = await dinnerNamed("고칠 레시피");
    expect(saved.kcal).toBe(INTEGER_MAX);
  });
});

describe("B2-07 9번: 활성 점심 2개 중 하나를 비활성화", () => {
  it("비활성화는 저장되고(막지 않는다), 이어서 새로 짜기를 부르면 lunch_recipes_too_few다", async () => {
    const { groups } = await getRecipeListView(test.userId, test.db);
    const lunches =
      groups.find((group) => group.slot === "lunch")?.recipes ?? [];
    for (const recipe of lunches.slice(2)) {
      const response = await PUT_ACTIVE(
        jsonRequest("PUT", `/api/recipes/${recipe.id}/active`, {
          isActive: false,
        }),
        routeParams({ recipeId: String(recipe.id) }),
      );
      expect(await response.json()).toEqual({ ok: true, isActive: false });
    }

    const last = lunches[1];
    const response = await PUT_ACTIVE(
      jsonRequest("PUT", `/api/recipes/${last.id}/active`, { isActive: false }),
      routeParams({ recipeId: String(last.id) }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, isActive: false });

    const regenerated = await REGENERATE(
      jsonRequest("POST", `/api/weeks/${NEXT_WEEK}/plan/regenerate`, {}),
      routeParams({ weekStart: NEXT_WEEK }),
    );
    expect(await regenerated.json()).toEqual({
      ok: false,
      reason: "lunch_recipes_too_few",
    });
  });
});
