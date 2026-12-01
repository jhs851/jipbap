import { describe, expect, it, vi } from "vitest";
import {
  getRecipeFormIngredients,
  getRecipeListView,
} from "../../../data/recipes.ts";
import { setUpRouteTestDatabase } from "../../../data/testing/route-test-database.ts";
import { jsonRequest } from "../_shared/testing/route-request.ts";

// 레시피 추가의 Idempotency-Key (api-v2 5.3): 앱이 시간 초과 뒤 같은 폼을 다시 보내도 레시피가 하나만 생긴다.
// 실제 route.ts의 POST를 부른다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { POST } = await import("./route.ts");

const test = setUpRouteTestDatabase({ today: "2026-12-02" });

async function input(name = "테스트 닭다리", kcal: unknown = 700) {
  const chicken = (await getRecipeFormIngredients(test.userId, test.db)).find(
    (ingredient) => ingredient.name === "닭가슴살",
  );
  if (chicken === undefined) throw new Error("닭가슴살이 없다");
  return {
    slot: "dinner",
    name,
    mainProtein: "chicken",
    kcal,
    proteinG: 60,
    ingredients: [{ kind: "existing", ingredientId: chicken.id, amount: 200 }],
  };
}

async function add(body: unknown, key?: string) {
  const response = await POST(
    jsonRequest(
      "POST",
      "/api/recipes",
      body,
      key === undefined ? {} : { "Idempotency-Key": key },
    ),
  );
  return { status: response.status, body: await response.json() };
}

async function countNamed(name: string) {
  const { groups } = await getRecipeListView(test.userId, test.db);
  return groups
    .flatMap((group) => group.recipes)
    .filter((recipe) => recipe.name === name).length;
}

const KEY = "form-2b1f6c1e-8a4d-4d1e-9a51-0f2c3e4d5a6b";

describe("Idempotency-Key", () => {
  it("같은 키로 두 번 보내면 레시피는 하나이고 두 번째도 처음과 같은 결과(recipeId)가 온다", async () => {
    const body = await input();
    const first = await add(body, KEY);
    const second = await add(body, KEY);
    expect(first).toEqual({
      status: 200,
      body: {
        ok: true,
        recipeId: expect.any(Number),
        warnings: expect.any(Array),
      },
    });
    expect(second).toEqual(first);
    expect(await countNamed("테스트 닭다리")).toBe(1);
  });

  it("같은 키면 본문이 달라도 처음 결과를 돌려준다 (키 하나 = 폼 하나의 저장)", async () => {
    const first = await add(await input(), KEY);
    const changed = await add(await input("다른 이름"), KEY);
    expect(changed.body).toEqual(first.body);
    expect(await countNamed("다른 이름")).toBe(0);
  });

  it("다른 키나 키 없음은 지금처럼 새로 만든다", async () => {
    const body = await input();
    await add(body, KEY);
    await add(body, `${KEY}-2`);
    await add(body);
    await add(body);
    expect(await countNamed("테스트 닭다리")).toBe(4);
  });

  it("거절된 저장은 키를 기억하지 않는다: 고쳐서 같은 키로 다시 보내면 만들어진다", async () => {
    const rejected = await add(await input("테스트 닭다리", 0), KEY);
    expect(rejected.body).toMatchObject({ ok: false, reason: "invalid_input" });
    const fixed = await add(await input(), KEY);
    expect(fixed.body).toEqual({
      ok: true,
      recipeId: expect.any(Number),
      warnings: expect.any(Array),
    });
    expect(await countNamed("테스트 닭다리")).toBe(1);
  });

  it.each([
    ["너무 짧음", "abc"],
    ["허용하지 않는 글자(공백·느낌표)", "bad key with space!"],
    ["201자", "a".repeat(201)],
  ])(
    "모양이 틀린 키(%s)는 400 invalid_input이고 저장하지 않는다",
    async (_label, key) => {
      expect(await add(await input(), key)).toEqual({
        status: 400,
        body: { ok: false, reason: "invalid_input" },
      });
      expect(await countNamed("테스트 닭다리")).toBe(0);
    },
  );

  it("8자와 200자 키는 받는다 (앞뒤 공백은 뗀다)", async () => {
    expect((await add(await input("짧은 키"), "abcd1234")).status).toBe(200);
    expect(
      (await add(await input("긴 키"), ` ${"b".repeat(200)} `)).status,
    ).toBe(200);
  });
});
