import { describe, expect, it, vi } from "vitest";
import {
  getRecipeEditView,
  getRecipeFormIngredients,
  updateRecipe,
} from "../../../../../data/recipes.ts";
import {
  getShoppingListView,
  getShoppingListViewForApp,
} from "../../../../../data/shopping-list.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../../data/testing/route-test-database.ts";
import type { ShoppingListSuccess } from "../../../../../domain/api-responses.ts";
import type { ShoppingItemView } from "../../../../../domain/shopping-list-view.ts";
import {
  apiRequest,
  routeParams,
} from "../../../_shared/testing/route-request.ts";

// B2-06 앱용 API: 장보기 읽기. 실제 route.ts의 GET을 부른다. 앱의 DB만 메모리 DB로 바꿔 끼운다 (docs/api-v2.md 7.1).
// 식단과 기대값은 v1 B-15 1번·B-16(data/shopping-list.b16.test.ts)에서 옮겨 적었다. 오늘은 2026-12-02(수)다.

vi.mock(
  "../../../../../db/client.ts",
  async () =>
    (await import("../../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { GET } = await import("./route.ts");

const TODAY = "2026-12-02";
const LAST_WEEK = "2026-11-23";
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";

const SNACK = "셰이크 2스쿱 + 바나나";
const DAY = ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"] as const;

/** v1 B-15 1번: 월 점심 제육볶음, 화 점심 돼지 목살 구이, 수 점심 두부 김치찌개. 목살 180 + 200 + 130 = 510 g. */
const B15_DAYS: WeekDays = {
  mon: ["제육볶음 + 밥", SNACK, "연어 구이 + 밥"],
  tue: ["돼지 목살 구이 + 밥", SNACK, "연어 구이 + 밥"],
  wed: ["두부 김치찌개 + 밥", SNACK, "연어 구이 + 밥"],
  thu: DAY,
  fri: DAY,
  sat: DAY,
  sun: ["cheat", SNACK, "연어 구이 + 밥"],
};

const EGG_SNACK = "셰이크 1스쿱 + 삶은 계란";

/**
 * 두부 1.5모: 반 모가 드는 연어 구이 저녁 3끼뿐이다 (나머지 저녁 소고기 등심, 점심 안심·오징어볶음은 두부가 없다).
 * 계란 18개: 점심 6끼(안심·오징어볶음 각 1개) + 저녁 7끼(연어·등심 각 1개) + 1스쿱 삶은 계란 간식 5끼.
 */
const TOFU_EGG_DAYS: WeekDays = {
  mon: ["소고기 안심 + 밥", EGG_SNACK, "연어 구이 + 밥"],
  tue: ["오징어볶음 + 밥", EGG_SNACK, "연어 구이 + 밥"],
  wed: ["소고기 안심 + 밥", EGG_SNACK, "연어 구이 + 밥"],
  thu: ["오징어볶음 + 밥", EGG_SNACK, "소고기 등심 + 밥"],
  fri: ["소고기 안심 + 밥", EGG_SNACK, "소고기 등심 + 밥"],
  sat: ["오징어볶음 + 밥", SNACK, "소고기 등심 + 밥"],
  sun: ["cheat", SNACK, "소고기 등심 + 밥"],
};

const test = setUpRouteTestDatabase({ today: TODAY });

async function read(
  weekStart: string,
  headers: Record<string, string> = {},
): Promise<ShoppingListSuccess> {
  const response = await GET(
    apiRequest("GET", `/api/weeks/${weekStart}/shopping-list`, headers),
    routeParams({ weekStart }),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  return response.json();
}

function itemsOf(body: ShoppingListSuccess): ShoppingItemView[] {
  if (body.view.list === null) throw new Error("목록이 나와야 한다");
  return body.view.list.categories.flatMap((group) => group.items);
}

function itemOf(body: ShoppingListSuccess, name: string): ShoppingItemView {
  const item = itemsOf(body).find((other) => other.name === name);
  if (item === undefined) throw new Error(`품목이 없다: ${name}`);
  return item;
}

describe("B2-06 1번: v1 B-15 1번의 확정 식단", () => {
  it("목살 510 g, 카테고리 3개 묶음, 상시 재고 6개의 재고 확인, 목살 검색어, 합산 내역이 온다", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: B15_DAYS,
    });

    const body = await read(THIS_WEEK);

    expect(body.ok).toBe(true);
    expect(body.view.list?.categories.map((group) => group.category)).toEqual([
      "protein",
      "carb",
      "veg_seasoning",
    ]);
    const pork = itemOf(body, "목살");
    expect(pork).toMatchObject({
      kind: "quantity",
      unit: "g",
      neededAmount: 510,
      purchase: { amount: 510, packs: null },
      haveAtHome: false,
    });
    // B2-25 2번 (Q54·Q55): 앱용 API는 g 단위 품목의 검색어에 판매 단계 무게를 붙인다
    expect(new URL(pork.coupangUrl).searchParams.get("q")).toBe(
      "돼지 목살 구이용 500g",
    );
    expect(
      pork.usages.map((usage) => [
        usage.date,
        usage.slot,
        usage.recipeName,
        usage.amount,
      ]),
    ).toEqual([
      ["2026-11-30", "lunch", "제육볶음 + 밥", 180],
      ["2026-12-01", "lunch", "돼지 목살 구이 + 밥", 200],
      ["2026-12-02", "lunch", "두부 김치찌개 + 밥", 130],
    ]);
    const stockChecks = itemsOf(body).filter(
      (item) => item.kind === "stock_check",
    );
    expect(stockChecks.map((item) => item.name).sort()).toEqual(
      [
        "김치",
        "다진마늘",
        "단백질 파우더",
        "고추장",
        "올리브유",
        "소금·후추",
      ].sort(),
    );
    // 모든 품목에 쿠팡 검색 주소가 있다
    expect(itemsOf(body).every((item) => item.coupangUrl.length > 0)).toBe(
      true,
    );
  });

  it("view 전체가 getShoppingListViewForApp의 결과와 같고, 웹 장보기 화면의 값(getShoppingListView)과는 g 단위 품목의 쿠팡 주소만 다르다 (B2-25)", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: B15_DAYS,
    });

    const body = await read(THIS_WEEK);
    const app = await getShoppingListViewForApp(THIS_WEEK, test.db, {
      today: TODAY,
    });
    const web = await getShoppingListView(THIS_WEEK, test.db, {
      today: TODAY,
    });

    expect(body).toEqual({ ok: true, view: JSON.parse(JSON.stringify(app)) });
    const withoutGramLinks = (view: typeof web) =>
      view.list?.categories.flatMap((group) =>
        group.items.map((item) =>
          item.kind === "quantity" && item.unit === "g"
            ? { ...item, coupangUrl: "(무게가 붙는 주소)" }
            : item,
        ),
      );
    expect(withoutGramLinks(app)).toEqual(withoutGramLinks(web));
  });
});

describe("B2-06 2번: 두부 1.5모·계란 18개 (SPEC 5장 4)", () => {
  it("두부는 2모, 계란은 10구 2판을 산다", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: TOFU_EGG_DAYS,
    });

    const body = await read(THIS_WEEK);

    expect(itemOf(body, "두부")).toMatchObject({
      kind: "quantity",
      neededAmount: 1.5,
      purchase: { amount: 2, packs: null },
    });
    expect(itemOf(body, "계란")).toMatchObject({
      kind: "quantity",
      neededAmount: 18,
      purchase: { amount: 20, packs: [{ size: 10, count: 2 }] },
    });
  });
});

describe('B2-06 5번: 확정된 식단이 없는 주는 오류가 아니라 "확정된 식단 없음"(list: null)이다', () => {
  it("식단이 없는 주", async () => {
    expect((await read(NEXT_WEEK)).view).toEqual({
      weekStart: NEXT_WEEK,
      today: TODAY,
      period: "future",
      weeksFromToday: 1,
      list: null,
    });
  });

  it("초안뿐인 주", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: B15_DAYS });

    expect((await read(NEXT_WEEK)).view.list).toBeNull();
  });
});

describe("과거 주와 오늘", () => {
  it("과거 주도 읽힌다(보기 전용). period가 past다", async () => {
    await test.insertWeekPlan({
      weekStart: LAST_WEEK,
      status: "confirmed",
      days: B15_DAYS,
    });

    const body = await read(LAST_WEEK);

    expect(body.view.period).toBe("past");
    expect(itemOf(body, "목살")).toMatchObject({ neededAmount: 510 });
  });

  it("오늘은 앱용 API의 오늘이다: X-E2E-Today가 2026-12-08이면 2026-11-30 주가 과거 주다 (B2-01 4번)", async () => {
    const body = await read(THIS_WEEK, { "X-E2E-Today": "2026-12-08" });

    expect(body.view).toMatchObject({ today: "2026-12-08", period: "past" });
  });
});

describe("요청 모양이 틀림", () => {
  it.each([["abc"], ["2026-12-02"]])(
    "주 값 %s는 400 invalid_input이다",
    async (weekStart) => {
      const response = await GET(
        apiRequest("GET", `/api/weeks/${weekStart}/shopping-list`),
        routeParams({ weekStart }),
      );

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        ok: false,
        reason: "invalid_input",
      });
    },
  );

  it("DB에 닿지 못하면 500 unexpected다", async () => {
    test.disconnect();
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await GET(
      apiRequest("GET", `/api/weeks/${THIS_WEEK}/shopping-list`),
      routeParams({ weekStart: THIS_WEEK }),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ ok: false, reason: "unexpected" });
  });
});

/** 장보기 품목의 쿠팡 검색어(q 값). */
function queryOf(item: ShoppingItemView): string | null {
  return new URL(item.coupangUrl).searchParams.get("q");
}

describe("B2-25 쿠팡 검색어에 그람 수 넣기 (be 몫 2~6번, v2 Q54~Q57)", () => {
  it("2번: 목살 510 g이 필요한 확정 식단(v1 B-15 1번)이면 목살 검색어가 '돼지 목살 구이용 500g'이다", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: B15_DAYS,
    });

    const pork = itemOf(await read(THIS_WEEK), "목살");

    expect(pork).toMatchObject({ neededAmount: 510 });
    expect(queryOf(pork)).toBe("돼지 목살 구이용 500g");
  });

  it("2·3번: g 단위 일반 품목은 모두 필요량에 맞는 단계가 붙는다 (연어 7끼 1,260 g → 1kg 등)", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: B15_DAYS,
    });

    const body = await read(THIS_WEEK);

    expect(queryOf(itemOf(body, "연어"))).toBe("연어 1kg");
    for (const item of itemsOf(body)) {
      if (item.kind === "quantity" && item.unit === "g") {
        expect(queryOf(item), item.name).toMatch(/ (300g|500g|1kg)$/);
      }
    }
  });

  it("4번 (Q56): 개·모·봉·쪽·스쿱 품목과 상시 재고 6개의 검색어는 저장된 검색어 그대로다", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: TOFU_EGG_DAYS,
    });
    const stored = new Map(
      (await getRecipeFormIngredients(test.db)).map((ingredient) => [
        ingredient.name,
        ingredient.coupangQuery,
      ]),
    );

    const items = itemsOf(await read(THIS_WEEK));
    const unchanged = items.filter(
      (item) => item.kind === "stock_check" || item.unit !== "g",
    );

    expect(unchanged.map((item) => item.name)).toEqual(
      expect.arrayContaining([
        "계란",
        "두부",
        "현미밥",
        "김치",
        "단백질 파우더",
      ]),
    );
    expect(
      unchanged.filter((item) => item.kind === "stock_check"),
    ).toHaveLength(6);
    for (const item of unchanged) {
      expect(queryOf(item), item.name).toBe(stored.get(item.name));
    }
  });

  it("5번 (Q56): 닭가슴살 검색어를 '닭가슴살 1kg'으로 고쳐 두면 540 g이 필요한 주에도 무게가 두 번 붙지 않는다", async () => {
    const chicken = "닭가슴살 스테이크 + 밥";
    const id = await test.recipeId("dinner", chicken);
    const edit = await getRecipeEditView(id, test.db);
    if (edit === null) throw new Error("레시피가 있어야 한다");
    const chickenId = edit.ingredients.find(
      (ingredient) => ingredient.name === "닭가슴살",
    )?.id;
    const saved = await updateRecipe(
      {
        recipeId: id,
        name: edit.recipe.name,
        mainProtein: edit.recipe.mainProtein,
        kcal: edit.recipe.kcal,
        proteinG: edit.recipe.proteinG,
        ingredients: edit.recipe.lines.map((line) => ({
          kind: "existing" as const,
          ingredientId: line.ingredientId,
          amount: line.amount,
          ...(line.ingredientId === chickenId
            ? { coupangQuery: "닭가슴살 1kg" }
            : {}),
        })),
      },
      test.db,
    );
    expect(saved.ok).toBe(true);
    const day = ["소고기 안심 + 밥", SNACK, chicken] as const;
    const other = ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"] as const;
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: {
        mon: day,
        tue: day,
        wed: day,
        thu: other,
        fri: other,
        sat: other,
        sun: ["cheat", SNACK, "연어 구이 + 밥"],
      },
    });

    const breast = itemOf(await read(THIS_WEEK), "닭가슴살");

    expect(breast).toMatchObject({ kind: "quantity", neededAmount: 540 });
    expect(queryOf(breast)).toBe("닭가슴살 1kg");
  });

  it("6번 (Q57): 웹 장보기 화면의 값(getShoppingListView)은 v1 그대로 '돼지 목살 구이용'이다", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: B15_DAYS,
    });

    const web = await getShoppingListView(THIS_WEEK, test.db, {
      today: TODAY,
    });
    const pork = web.list?.categories
      .flatMap((group) => group.items)
      .find((item) => item.name === "목살");

    expect(new URL(pork?.coupangUrl ?? "").searchParams.get("q")).toBe(
      "돼지 목살 구이용",
    );
  });
});

describe("B2-06 6번 (구현 뒤 추가된 조건): 모든 끼니가 외식·스킵인 확정 주", () => {
  it("장보기에는 상시 재고 6개만 오고, 모두 재고 확인(stock_check)이며 합산 내역이 비어 있다", async () => {
    const OUT = ["eat_out", "skip", "eat_out"] as const;
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: {
        mon: OUT,
        tue: OUT,
        wed: OUT,
        thu: OUT,
        fri: OUT,
        sat: OUT,
        // 일요일 점심은 치팅 칸이라 외식·스킵으로 표시할 수 없다 (치팅은 재료가 없다)
        sun: ["cheat", "skip", "eat_out"],
      },
    });

    const { list } = (await read(THIS_WEEK)).view;
    if (list === null) throw new Error("확정된 식단이 있어야 한다");
    const items = list.categories.flatMap((group) => [...group.items]);
    expect(items.map((item) => item.name).sort()).toEqual(
      [
        "고추장",
        "김치",
        "다진마늘",
        "단백질 파우더",
        "소금·후추",
        "올리브유",
      ].sort(),
    );
    for (const item of items) {
      expect(item.kind, item.name).toBe("stock_check");
      expect(item.usages, item.name).toEqual([]);
    }
    expect(list.categories.map((group) => group.category)).toEqual([
      "protein",
      "carb",
      "veg_seasoning",
    ]);
  });
});

describe("B2-25 9번 (구현 뒤 추가된 조건): 필요량 0 g인 g 품목", () => {
  it("목살이 드는 끼니를 모두 외식으로 두면 목살은 목록에 없다 (0 g 품목에 무게를 붙이는 일이 없다)", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: {
        ...B15_DAYS,
        mon: ["eat_out", SNACK, "연어 구이 + 밥"],
        tue: ["eat_out", SNACK, "연어 구이 + 밥"],
        wed: ["eat_out", SNACK, "연어 구이 + 밥"],
      },
    });

    const { list } = (await read(THIS_WEEK)).view;
    if (list === null) throw new Error("확정된 식단이 있어야 한다");
    const items = list.categories.flatMap((group) => [...group.items]);
    expect(items.map((item) => item.name)).not.toContain("목살");
    for (const item of items) {
      if (item.kind === "quantity") {
        expect(item.neededAmount, item.name).toBeGreaterThan(0);
      }
    }
  });
});
