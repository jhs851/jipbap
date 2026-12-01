import { describe, expect, it, vi } from "vitest";
import { saveMealSwap } from "../../../../../../data/meal-change.ts";
import { getMenuRatingHistory } from "../../../../../../data/meal-rating.ts";
import {
  getRecipeEditView,
  setRecipeActive,
  updateRecipe,
} from "../../../../../../data/recipes.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../../../data/testing/route-test-database.ts";
import type { WeekPlanSuccess } from "../../../../../../domain/api-responses.ts";
import type { MealView } from "../../../../../../domain/week-plan-view.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../../../../_shared/testing/route-request.ts";

// B2-13 v2 A3 먹은 뒤 평가 저장. 실제 route.ts의 PUT·DELETE를 부르고, 칸의 평가는 B2-02의 실제 route.ts(GET)로 읽는다.
// 오늘은 2026-12-02(수)다 (티켓 1번). 앱의 DB만 메모리 DB로 바꿔 끼운다 (docs/api-v2.md 7.1).

vi.mock(
  "../../../../../../db/client.ts",
  async () =>
    (await import("../../../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { PUT, DELETE } = await import("./route.ts");
const { GET } = await import("../../../../weeks/[weekStart]/plan/route.ts");

const TODAY = "2026-12-02";
const LAST_WEEK = "2026-11-23";
const THIS_WEEK = "2026-11-30";
const MON = "2026-11-30";
const TUE = "2026-12-01";
const WED = "2026-12-02";
const THU = "2026-12-03";
const SUN = "2026-12-06";

const SALMON = "연어 구이 + 밥";
const MOKSAL = "돼지 목살 구이 + 밥";
const BANANA_2 = "셰이크 2스쿱 + 바나나";

/** 월·화 저녁 연어, 월 점심 목살(점심), 수 저녁 목살(저녁). 화 점심 외식, 수 점심 스킵, 일 점심 치팅. */
const DAYS: WeekDays = {
  mon: [MOKSAL, BANANA_2, SALMON],
  tue: ["eat_out", "셰이크 2스쿱 + 사과", SALMON],
  wed: ["skip", BANANA_2, MOKSAL],
  thu: ["제육볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["두부 김치찌개 + 밥", BANANA_2, "소고기 등심 + 밥"],
  sat: ["오징어볶음 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
};

const test = setUpRouteTestDatabase({ today: TODAY });

function rate(
  date: string,
  slot: string,
  rating: unknown,
  headers: Record<string, string> = {},
) {
  return PUT(
    jsonRequest(
      "PUT",
      `/api/meals/${date}/${slot}/rating`,
      { rating },
      headers,
    ),
    routeParams({ date, slot }),
  );
}

function clear(date: string, slot: string) {
  return DELETE(
    apiRequest("DELETE", `/api/meals/${date}/${slot}/rating`),
    routeParams({ date, slot }),
  );
}

async function mealOf(
  date: string,
  slot: string,
  weekStart = THIS_WEEK,
): Promise<MealView> {
  const body: WeekPlanSuccess = await (
    await GET(
      apiRequest("GET", `/api/weeks/${weekStart}/plan`),
      routeParams({ weekStart }),
    )
  ).json();
  const meal = body.view.plan?.days
    .flatMap((day) => day.meals)
    .find((other) => other.date === date && other.slot === slot);
  if (meal === undefined) throw new Error(`없는 칸: ${date} ${slot}`);
  return meal;
}

describe('B2-13 1번: 화요일 저녁 "연어 구이 + 밥"에 "별로"', () => {
  it('저장하고 그 주를 읽으면 화요일 저녁에 "별로"(meh)가 온다', async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    expect(await mealOf(TUE, "dinner")).toMatchObject({
      rating: null,
      ratingLock: null,
    });

    const response = await rate(TUE, "dinner", "meh");

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: true, rating: "meh" });
    expect(await mealOf(TUE, "dinner")).toMatchObject({
      kind: "recipe",
      recipe: { name: SALMON },
      rating: "meh",
    });
  });

  it("오늘(수요일) 저녁도 평가할 수 있다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    expect(await (await rate(WED, "dinner", "again")).json()).toEqual({
      ok: true,
      rating: "again",
    });
  });
});

describe("B2-13 2번 (Q38): 다시 평가하면 바뀌고, 지울 수 있다", () => {
  it('같은 끼니에 "또 먹을래"를 저장하면 "또 먹을래"만 남는다. 지우기를 부르면 평가가 없어진다', async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    await rate(TUE, "dinner", "meh");

    expect(await (await rate(TUE, "dinner", "again")).json()).toEqual({
      ok: true,
      rating: "again",
    });
    expect((await mealOf(TUE, "dinner")).rating).toBe("again");
    expect(await getMenuRatingHistory(test.userId, test.db)).toEqual([
      { name: SALMON, again: 1, meh: 0 },
    ]);

    const cleared = await clear(TUE, "dinner");

    expect(cleared.status).toBe(200);
    expect(await cleared.json()).toEqual({ ok: true });
    expect((await mealOf(TUE, "dinner")).rating).toBeNull();
    expect(await getMenuRatingHistory(test.userId, test.db)).toEqual([]);
  });

  it("평가가 없는 칸을 지워도 ok다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    expect(await (await clear(MON, "lunch")).json()).toEqual({ ok: true });
  });
});

describe("B2-13 3번: 평가할 수 없는 끼니는 거절 사유 코드가 온다", () => {
  it.each([
    ["미래 끼니(목요일 점심)", THU, "lunch", "future_meal"],
    ["외식 칸(화요일 점심)", TUE, "lunch", "not_recipe_cell"],
    ["스킵 칸(수요일 점심)", WED, "lunch", "not_recipe_cell"],
    ["간식(Q37, 화요일 간식)", TUE, "snack", "snack_not_rated"],
  ])("%s → %s", async (_label, date, slot, reason) => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const response = await rate(date, slot, "meh");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: false, reason });
    expect((await mealOf(date, slot)).rating).toBeNull();
    // 칸에도 같은 이유가 붙어 온다 (앱이 평가 단추를 그리지 않게)
    expect((await mealOf(date, slot)).ratingLock).toBe(reason);
  });

  it("치팅 칸(일요일 점심, 그 날이 오늘일 때)은 cheat_cell이다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const response = await rate(SUN, "lunch", "meh", {
      "X-E2E-Today": SUN,
    });

    expect(await response.json()).toEqual({ ok: false, reason: "cheat_cell" });
  });

  it("과거 주의 끼니(Q38)는 past_week다. 지우기도 같다", async () => {
    await test.insertWeekPlan({ weekStart: LAST_WEEK, days: DAYS });

    expect(await (await rate("2026-11-24", "dinner", "meh")).json()).toEqual({
      ok: false,
      reason: "past_week",
    });
    expect(await (await clear("2026-11-24", "dinner")).json()).toEqual({
      ok: false,
      reason: "past_week",
    });
    expect((await mealOf("2026-11-24", "dinner", LAST_WEEK)).ratingLock).toBe(
      "past_week",
    );
  });

  it("식단이 없는 주는 no_plan이다", async () => {
    expect(await (await rate(TUE, "dinner", "meh")).json()).toEqual({
      ok: false,
      reason: "no_plan",
    });
  });

  it("평가 값이 again·meh가 아니면 data/의 invalid_input이 200으로 온다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const response = await rate(TUE, "dinner", "good");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
    });
  });

  it.each([
    ["abc", "dinner"],
    [TUE, "brunch"],
  ])("주소의 칸 %s %s는 400 invalid_input이다", async (date, slot) => {
    expect((await rate(date, slot, "meh")).status).toBe(400);
    expect((await clear(date, slot)).status).toBe(400);
  });

  it("오늘은 앱용 API의 오늘이다: X-E2E-Today가 2026-12-01이면 수요일 저녁은 미래 끼니다 (B2-01 4번)", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const response = await rate(WED, "dinner", "meh", {
      "X-E2E-Today": TUE,
    });

    expect(await response.json()).toEqual({
      ok: false,
      reason: "future_meal",
    });
  });
});

describe("B2-13 6번 (구현 뒤 추가된 조건, 경계): 주의 첫날·마지막 날과 주가 바뀐 다음 날", () => {
  it("오늘이 2026-12-06(일)이면 그날 저녁(오늘)과 같은 주 첫날 2026-11-30(월) 점심이 둘 다 저장된다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    const onSunday = { "X-E2E-Today": SUN };

    expect(await (await rate(SUN, "dinner", "again", onSunday)).json()).toEqual(
      { ok: true, rating: "again" },
    );
    expect(await (await rate(MON, "lunch", "meh", onSunday)).json()).toEqual({
      ok: true,
      rating: "meh",
    });
    expect((await mealOf(SUN, "dinner")).rating).toBe("again");
    expect((await mealOf(MON, "lunch")).rating).toBe("meh");
  });

  it("오늘이 2026-12-07(월)이면 전날 2026-12-06(일) 저녁은 과거 주라 past_week이고 저장되지 않는다. 지우기도 같다 (예외 없음, 심바 결정)", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    const nextMonday = { "X-E2E-Today": "2026-12-07" };

    expect(
      await (await rate(SUN, "dinner", "again", nextMonday)).json(),
    ).toEqual({ ok: false, reason: "past_week" });
    const cleared = await DELETE(
      apiRequest("DELETE", `/api/meals/${SUN}/dinner/rating`, nextMonday),
      routeParams({ date: SUN, slot: "dinner" }),
    );
    expect(await cleared.json()).toEqual({ ok: false, reason: "past_week" });
    // 경계는 주가 바뀌는 자정이다 (일요일이 오늘이면 저장된다: 위 테스트)
    expect((await mealOf(SUN, "dinner")).rating).toBeNull();
  });
});

describe("B2-13 4번: 메뉴별 평가 이력 (getMenuRatingHistory)", () => {
  it('"연어 구이 + 밥"의 "별로" 횟수와 "또 먹을래" 횟수가 온다', async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    await rate(MON, "dinner", "again");
    await rate(TUE, "dinner", "meh");

    expect(await getMenuRatingHistory(test.userId, test.db)).toEqual([
      { name: SALMON, again: 1, meh: 1 },
    ]);
  });

  it('점심 "돼지 목살 구이 + 밥"과 저녁 "돼지 목살 구이 + 밥"은 같은 메뉴로 묶는다 (메뉴 이름 기준, SPEC 3장 규칙 2·9)', async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    await rate(MON, "lunch", "again");
    await rate(WED, "dinner", "meh");

    expect(await getMenuRatingHistory(test.userId, test.db)).toEqual([
      { name: MOKSAL, again: 1, meh: 1 },
    ]);
  });

  it("평가 뒤에 칸의 레시피를 교체하면 그 평가는 칸에 보이지 않고 이력에도 세지 않는다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    await rate(TUE, "dinner", "meh");
    const candidate = await mealOf(TUE, "dinner");
    if (candidate.kind !== "recipe" || candidate.swapCandidates.length === 0) {
      throw new Error("교체 후보가 있어야 한다");
    }

    const swapped = await saveMealSwap(
      test.userId,
      {
        date: TUE,
        slot: "dinner",
        recipeId: candidate.swapCandidates[0].recipe.id,
      },
      test.db,
      { today: TODAY },
    );

    expect(swapped.ok).toBe(true);
    expect((await mealOf(TUE, "dinner")).rating).toBeNull();
    expect(await getMenuRatingHistory(test.userId, test.db)).toEqual([]);
  });
});

describe("B2-13 5번: 레시피를 비활성화하거나 이름을 고쳐도 평가가 사라지지 않는다", () => {
  it("비활성화해도 이력과 칸의 평가가 남는다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    await rate(TUE, "dinner", "meh");
    const id = await test.recipeId("dinner", SALMON);

    await setRecipeActive(
      test.userId,
      { recipeId: id, isActive: false },
      test.db,
    );

    expect(await getMenuRatingHistory(test.userId, test.db)).toEqual([
      { name: SALMON, again: 0, meh: 1 },
    ]);
    expect((await mealOf(TUE, "dinner")).rating).toBe("meh");
  });

  it("이름을 고치면 새 이름으로 같은 횟수가 온다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    await rate(MON, "dinner", "meh");
    await rate(TUE, "dinner", "meh");
    const id = await test.recipeId("dinner", SALMON);
    const edit = await getRecipeEditView(test.userId, id, test.db);
    if (edit === null) throw new Error("레시피가 있어야 한다");

    const renamed = await updateRecipe(
      test.userId,
      {
        recipeId: id,
        name: "연어 스테이크 + 밥",
        mainProtein: edit.recipe.mainProtein,
        kcal: edit.recipe.kcal,
        proteinG: edit.recipe.proteinG,
        ingredients: edit.recipe.lines.map((line) => ({
          kind: "existing" as const,
          ingredientId: line.ingredientId,
          amount: line.amount,
        })),
      },
      test.db,
    );

    expect(renamed.ok).toBe(true);
    expect(await getMenuRatingHistory(test.userId, test.db)).toEqual([
      { name: "연어 스테이크 + 밥", again: 0, meh: 2 },
    ]);
    expect((await mealOf(TUE, "dinner")).rating).toBe("meh");
  });
});
