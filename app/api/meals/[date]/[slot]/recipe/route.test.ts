import { describe, expect, it, vi } from "vitest";
import {
  getRecipeListView,
  setRecipeActive,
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
  withTestSession,
} from "../../../../_shared/testing/route-request.ts";

// B2-04 앱용 API: 끼니 교체. 실제 route.ts의 PUT을 부르고, 후보와 결과는 B2-02의 실제 route.ts(GET)로 읽는다.
// 앱의 DB만 메모리 DB로 바꿔 끼운다 (docs/api-v2.md 7.1). 오늘은 2026-12-02(수)다.

vi.mock(
  "../../../../../../db/client.ts",
  async () =>
    (await import("../../../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { PUT } = await import("./route.ts");
const { GET } = await import("../../../../weeks/[weekStart]/plan/route.ts");

const TODAY = "2026-12-02";
const LAST_WEEK = "2026-11-23";
const THIS_WEEK = "2026-11-30";
const MON = "2026-11-30";
const TUE = "2026-12-01";
const SUN = "2026-12-06";

const JEYUK = "제육볶음 + 밥";
const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";
const EGG_1 = "셰이크 1스쿱 + 삶은 계란";

/** 월요일 점심이 제육볶음이다 (1번). */
const DAYS: WeekDays = {
  mon: [JEYUK, BANANA_2, "연어 구이 + 밥"],
  tue: ["두부 김치찌개 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
  wed: ["소고기 안심 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["오징어볶음 + 밥", APPLE_2, "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
};

/**
 * 화요일: 돼지 목살 구이(720/55) + 1스쿱 계란(190/31) + 소고기 등심(755/65) = 1,665 kcal / 151 g (기준 충족).
 * 점심을 두부 김치찌개(650/50)로 바꾸면 지금 간식으로는 칼로리가 모자라 간식이 2스쿱 바나나로 함께 바뀐다
 * (data/meal-change.b14.test.ts의 같은 식단).
 */
const SNACK_DAYS: WeekDays = {
  ...DAYS,
  mon: ["소고기 안심 + 밥", BANANA_2, "연어 구이 + 밥"],
  tue: ["돼지 목살 구이 + 밥", EGG_1, "소고기 등심 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
};

const test = setUpRouteTestDatabase({ today: TODAY });

function swap(date: string, slot: string, body: unknown) {
  return PUT(
    jsonRequest("PUT", `/api/meals/${date}/${slot}/recipe`, body),
    routeParams({ date, slot }),
  );
}

async function readWeek(weekStart = THIS_WEEK): Promise<WeekPlanSuccess> {
  const response = await GET(
    apiRequest("GET", `/api/weeks/${weekStart}/plan`),
    routeParams({ weekStart }),
  );
  return response.json();
}

function mealOf(body: WeekPlanSuccess, date: string, slot: string): MealView {
  const meal = body.view.plan?.days
    .flatMap((day) => day.meals)
    .find((other) => other.date === date && other.slot === slot);
  if (meal === undefined) throw new Error(`없는 칸: ${date} ${slot}`);
  return meal;
}

function candidatesOf(body: WeekPlanSuccess, date: string, slot: string) {
  const meal = mealOf(body, date, slot);
  if (meal.kind !== "recipe") throw new Error("레시피 칸이어야 한다");
  return meal.swapCandidates;
}

describe("B2-04 1번: 교체 후보 (SPEC 규칙 2)", () => {
  it('월요일 점심이 "제육볶음 + 밥"이면 화요일 점심의 후보에 "제육볶음 + 밥"이 없다', async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const names = candidatesOf(await readWeek(), TUE, "lunch").map(
      (candidate) => candidate.recipe.name,
    );

    expect(names.length).toBeGreaterThan(0);
    expect(names).not.toContain(JEYUK);
  });
});

describe("B2-04 2번: 후보 하나로 교체한다", () => {
  it("저장되고, 간식이 바뀌지 않으면 결과의 snackChange가 null이다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    const candidate = candidatesOf(await readWeek(), TUE, "lunch").find(
      (other) => other.snackChange === null,
    );
    if (candidate === undefined)
      throw new Error("간식이 그대로인 후보가 있어야 한다");

    const response = await swap(TUE, "lunch", {
      recipeId: candidate.recipe.id,
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: true, snackChange: null });
    const after = await readWeek();
    expect(mealOf(after, TUE, "lunch").recipe).toEqual(candidate.recipe);
    expect(mealOf(after, TUE, "snack").recipe?.name).toBe(APPLE_2);
  });

  it("간식이 함께 바뀌는 후보면 결과에 무엇에서 무엇으로 바뀌었는지가 들어 있고 간식도 저장된다 (v1 Q5)", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: SNACK_DAYS });
    const tofu = await test.recipeId("lunch", "두부 김치찌개 + 밥");
    const offered = candidatesOf(await readWeek(), TUE, "lunch").find(
      (candidate) => candidate.recipe.id === tofu,
    );
    expect(offered?.snackChange).toMatchObject({
      from: { name: EGG_1 },
      to: { name: BANANA_2 },
    });

    const response = await swap(TUE, "lunch", { recipeId: tofu });

    expect(await response.json()).toEqual({
      ok: true,
      snackChange: {
        from: {
          id: await test.recipeId("snack", EGG_1),
          name: EGG_1,
          kcal: 190,
          proteinG: 31,
          mainProtein: null,
          inTrash: false,
          twoMeals: false,
        },
        to: {
          id: await test.recipeId("snack", BANANA_2),
          name: BANANA_2,
          kcal: 340,
          proteinG: 50,
          mainProtein: null,
          inTrash: false,
          twoMeals: false,
        },
      },
    });
    const after = await readWeek();
    expect(mealOf(after, TUE, "lunch").recipe?.name).toBe("두부 김치찌개 + 밥");
    expect(mealOf(after, TUE, "snack").recipe?.name).toBe(BANANA_2);
  });

  it("후보가 아닌 레시피는 not_a_candidate로 거절되고 식단은 그대로다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    const before = await readWeek();

    const response = await swap(TUE, "lunch", {
      recipeId: await test.recipeId("lunch", JEYUK),
    });

    expect(await response.json()).toEqual({
      ok: false,
      reason: "not_a_candidate",
    });
    expect(await readWeek()).toEqual(before);
  });
});

describe("B2-04 3번: 후보가 없는 칸", () => {
  it("빈 후보 목록이 오고 오류가 아니다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    // 점심 풀에 지금 화요일 점심(두부 김치찌개)만 남긴다.
    const { groups } = await getRecipeListView(test.userId, test.db);
    for (const recipe of groups.find((group) => group.slot === "lunch")
      ?.recipes ?? []) {
      if (recipe.name !== "두부 김치찌개 + 밥") {
        await setRecipeActive(
          test.userId,
          { recipeId: recipe.id, isActive: false },
          test.db,
        );
      }
    }

    const response = await GET(
      apiRequest("GET", `/api/weeks/${THIS_WEEK}/plan`),
      routeParams({ weekStart: THIS_WEEK }),
    );

    expect(response.status).toBe(200);
    expect(candidatesOf(await response.json(), TUE, "lunch")).toEqual([]);
  });
});

describe("B2-04 4번: 치팅 칸", () => {
  it("교체를 부르면 거절 사유 cheat_cell이 오고 식단은 그대로다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    const before = await readWeek();

    const response = await swap(SUN, "lunch", {
      recipeId: await test.recipeId("lunch", JEYUK),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: false, reason: "cheat_cell" });
    expect(await readWeek()).toEqual(before);
  });
});

describe("그 밖의 거절", () => {
  it("과거 주의 칸은 past_week다 (v1 N1)", async () => {
    await test.insertWeekPlan({ weekStart: LAST_WEEK, days: DAYS });

    const response = await swap("2026-11-24", "lunch", {
      recipeId: await test.recipeId("lunch", "소고기 안심 + 밥"),
    });

    expect(await response.json()).toEqual({ ok: false, reason: "past_week" });
  });

  it("식단이 없는 주의 칸은 no_plan이다", async () => {
    const response = await swap(MON, "lunch", {
      recipeId: await test.recipeId("lunch", JEYUK),
    });

    expect(await response.json()).toEqual({ ok: false, reason: "no_plan" });
  });

  it("오늘은 앱용 API의 오늘이다: X-E2E-Today가 2026-12-08이면 이번 주 칸도 past_week다 (B2-01 4번)", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    const candidate = candidatesOf(await readWeek(), TUE, "lunch")[0];

    const response = await PUT(
      jsonRequest(
        "PUT",
        `/api/meals/${TUE}/lunch/recipe`,
        { recipeId: candidate.recipe.id },
        { "X-E2E-Today": "2026-12-08" },
      ),
      routeParams({ date: TUE, slot: "lunch" }),
    );

    expect(await response.json()).toEqual({ ok: false, reason: "past_week" });
  });

  it("본문의 recipeId가 정수가 아니면 data/의 invalid_input이 200으로 온다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const response = await swap(TUE, "lunch", { recipeId: "abc" });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
    });
  });

  it("본문의 date·slot은 쓰지 않는다: 칸은 주소의 값이다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const response = await swap(SUN, "lunch", {
      date: TUE,
      slot: "lunch",
      recipeId: await test.recipeId("lunch", "소고기 안심 + 밥"),
    });

    expect(await response.json()).toEqual({ ok: false, reason: "cheat_cell" });
  });

  it.each([
    ["abc", "lunch"],
    ["2026-02-30", "lunch"],
    [TUE, "brunch"],
  ])("주소의 칸 %s %s는 400 invalid_input이다", async (date, slot) => {
    const response = await swap(date, slot, { recipeId: 1 });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
    });
  });

  it("Content-Type이 JSON이 아니면 415다", async () => {
    const response = await PUT(
      new Request(`http://localhost/api/meals/${TUE}/lunch/recipe`, {
        method: "PUT",
        body: JSON.stringify({ recipeId: 1 }),
        headers: withTestSession({ "Content-Type": "text/plain" }),
      }),
      routeParams({ date: TUE, slot: "lunch" }),
    );

    expect(response.status).toBe(415);
  });
});
