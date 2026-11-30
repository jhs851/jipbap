import { describe, expect, it, vi } from "vitest";
import { setUpRouteTestDatabase } from "../../../data/testing/route-test-database.ts";
import type {
  RecipeFormIngredientsSuccess,
  RecipeListSuccess,
} from "../../../domain/api-responses.ts";
import { MEAL_TARGET_RANGES } from "../../../domain/meal-target-range.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../_shared/testing/route-request.ts";

// B2-40 (B-3): 끼니별 목표 범위는 서버가 준다(GET /api/recipes의 view.targetRanges). 저장은 막지 않고 결과에 warnings가 온다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { GET, POST } = await import("./route.ts");
const { PUT } = await import("./[recipeId]/route.ts");
const { GET: GET_INGREDIENTS } = await import("../ingredients/route.ts");

setUpRouteTestDatabase({ today: "2026-12-02" });

async function chickenId(): Promise<number> {
  const body: RecipeFormIngredientsSuccess = await (
    await GET_INGREDIENTS(apiRequest("GET", "/api/ingredients"))
  ).json();
  const found = body.view.find((item) => item.name === "닭가슴살");
  if (found === undefined) throw new Error("닭가슴살");
  return found.id;
}

async function lunch(kcal: number, proteinG: number, name = "범위 시험") {
  return {
    slot: "lunch",
    name,
    mainProtein: "chicken",
    kcal,
    proteinG,
    ingredients: [
      { kind: "existing", ingredientId: await chickenId(), amount: 200 },
    ],
  };
}

async function add(body: unknown, headers: Record<string, string> = {}) {
  const request = jsonRequest("POST", "/api/recipes", body);
  for (const [name, value] of Object.entries(headers)) {
    request.headers.set(name, value);
  }
  return (await POST(request)).json();
}

describe("B2-40 목표 범위 (B-3)", () => {
  it("4번: GET /api/recipes의 view.targetRanges가 SPEC 2장 값이다 (설정과 상관없는 고정값)", async () => {
    const body: RecipeListSuccess = await (
      await GET(apiRequest("GET", "/api/recipes"))
    ).json();
    expect(body.view.targetRanges).toEqual(MEAL_TARGET_RANGES);
  });

  it("1번: 점심 700 kcal·50 g은 경고 없이 저장된다", async () => {
    expect(await add(await lunch(700, 50))).toEqual({
      ok: true,
      recipeId: expect.any(Number),
      warnings: [],
    });
  });

  it("2·3번: 점심 781 kcal·44 g은 저장되고 칼로리 높음·단백질 낮음 경고가 함께 온다. 목록에도 있다", async () => {
    const result = await add(await lunch(781, 44, "범위 밖 점심"));
    expect(result).toEqual({
      ok: true,
      recipeId: expect.any(Number),
      warnings: [
        { field: "kcal", direction: "high", slot: "lunch", min: 620, max: 780 },
        {
          field: "proteinG",
          direction: "low",
          slot: "lunch",
          min: 45,
          max: 65,
        },
      ],
    });
    const list: RecipeListSuccess = await (
      await GET(apiRequest("GET", "/api/recipes"))
    ).json();
    expect(
      list.view.groups[0]?.recipes.some((r) => r.name === "범위 밖 점심"),
    ).toBe(true);
  });

  it("수정도 같다: 619 kcal로 고치면 저장되고 칼로리 낮음, 620으로 고치면 경고 없음", async () => {
    const created = await add(await lunch(700, 50, "수정 범위 시험"));
    const put = async (kcal: number) =>
      (
        await PUT(
          jsonRequest(
            "PUT",
            `/api/recipes/${created.recipeId}`,
            await lunch(kcal, 50, "수정 범위 시험"),
          ),
          routeParams({ recipeId: String(created.recipeId) }),
        )
      ).json();
    expect(await put(619)).toEqual({
      ok: true,
      recipeId: created.recipeId,
      warnings: [
        { field: "kcal", direction: "low", slot: "lunch", min: 620, max: 780 },
      ],
    });
    expect(await put(620)).toEqual({
      ok: true,
      recipeId: created.recipeId,
      warnings: [],
    });
  });

  it("같은 Idempotency-Key로 다시 보내면 처음 결과(경고 포함)와 같다", async () => {
    const headers = { "Idempotency-Key": "target-range-key-0001" };
    const first = await add(await lunch(800, 50, "다시 보내기 범위"), headers);
    expect(first.warnings).toHaveLength(1);
    expect(
      await add(await lunch(800, 50, "다시 보내기 범위"), headers),
    ).toEqual(first);
  });
});
