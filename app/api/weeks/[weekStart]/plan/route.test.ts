import { describe, expect, it, vi } from "vitest";
import {
  getRecipeEditView,
  updateRecipe,
} from "../../../../../data/recipes.ts";
import { saveSettings } from "../../../../../data/settings.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../../data/testing/route-test-database.ts";
import {
  getWeekPlanView,
  regenerateWeekPlan,
} from "../../../../../data/week-plan.ts";
import type { WeekPlanSuccess } from "../../../../../domain/api-responses.ts";
import {
  apiRequest,
  routeParams,
} from "../../../_shared/testing/route-request.ts";

// B2-02 앱용 API: 한 주 식단 읽기. 실제 route.ts의 GET을 부른다 (서버를 띄우지 않는다, docs/api-v2.md 7.1).
// 앱의 DB(getDb)만 메모리 DB(PGlite, 마이그레이션 + 시드)로 바꿔 끼운다. 오늘은 E2E와 같은 방법(E2E_TODAY)으로 고정한다.
// 날짜와 기대값은 docs/tickets-v2.md B2-02에서 옮겨 적었다. 오늘은 2026-12-02(수)다.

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

const ANSIM = "소고기 안심 + 밥";
const BANANA_2 = "셰이크 2스쿱 + 바나나";
const MOKSAL = "돼지 목살 구이 + 밥";

/**
 * 월요일은 티켓 1번의 세 끼 (저녁 목살은 저녁 레시피라 695 kcal / 58 g).
 * 화요일 점심 외식, 수요일 저녁 스킵, 일요일 점심 치팅(설정 기본값).
 */
const DAYS: WeekDays = {
  mon: [ANSIM, BANANA_2, MOKSAL],
  tue: ["eat_out", "셰이크 2스쿱 + 사과", "닭가슴살 스테이크 + 밥"],
  wed: ["오징어볶음 + 밥", BANANA_2, "skip"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "소고기 등심 + 밥"],
  sat: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
};

const test = setUpRouteTestDatabase({ today: TODAY });

function request(weekStart: string, headers: Record<string, string> = {}) {
  return [
    apiRequest("GET", `/api/weeks/${weekStart}/plan`, headers),
    routeParams({ weekStart }),
  ] as const;
}

/** 200이고 저장 금지인 성공 본문을 읽는다. */
async function read(
  weekStart: string,
  headers: Record<string, string> = {},
): Promise<WeekPlanSuccess> {
  const response = await GET(...request(weekStart, headers));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const body: WeekPlanSuccess = await response.json();
  expect(body.ok).toBe(true);
  return body;
}

function daysOf(body: WeekPlanSuccess) {
  if (body.view.plan === null) throw new Error("식단이 있어야 한다");
  return body.view.plan.days;
}

/** 웹 식단 화면(app/(plan)/week-plan.tsx)이 같은 주에 받는 값. JSON을 거친 모양으로 맞춘다. */
async function webView(weekStart: string, today = TODAY) {
  return JSON.parse(
    JSON.stringify(
      await getWeekPlanView(test.userId, weekStart, test.db, { today }),
    ),
  );
}

describe("B2-02 1번: 월요일 안심·2스쿱 바나나·목살", () => {
  it("월요일 합계 1,685 kcal / 161 g, 상태 기준 충족(met)이 온다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const monday = daysOf(await read(THIS_WEEK))[0];

    expect(monday.date).toBe(THIS_WEEK);
    expect(monday.verdict).toEqual({
      kcal: 1685,
      proteinG: 161,
      status: "met",
      reasons: [],
    });
  });

  it("view 전체가 웹 식단 화면이 같은 주에 받는 값(getWeekPlanView)과 같다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const body = await read(THIS_WEEK);

    expect(body).toEqual({ ok: true, view: await webView(THIS_WEEK) });
  });
});

describe("B2-02 2번: 21칸의 kind, 레시피 칸의 값, 7일 상태, 주 상태, 과거 주 여부", () => {
  it("21칸 각각의 kind와 레시피 칸의 메뉴 이름·칼로리·단백질이 온다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const days = daysOf(await read(THIS_WEEK));
    const cells = days.flatMap((day) => day.meals);

    expect(cells).toHaveLength(21);
    expect(
      cells.map((meal) =>
        meal.kind === "recipe" ? meal.recipe.name : meal.kind,
      ),
    ).toEqual(Object.values(DAYS).flat());
    expect(days[0].meals.map((meal) => meal.recipe)).toEqual([
      {
        id: expect.any(Number),
        name: ANSIM,
        kcal: 650,
        proteinG: 53,
        mainProtein: "beef",
        inTrash: false,
        twoMeals: false,
      },
      {
        id: expect.any(Number),
        name: BANANA_2,
        kcal: 340,
        proteinG: 50,
        mainProtein: null,
        inTrash: false,
        twoMeals: false,
      },
      {
        id: expect.any(Number),
        name: MOKSAL,
        kcal: 695,
        proteinG: 58,
        mainProtein: "pork",
        inTrash: false,
        twoMeals: false,
      },
    ]);
    // 레시피가 아닌 칸은 recipe가 null이다
    expect(days[1].meals[0]).toMatchObject({ kind: "eat_out", recipe: null });
    expect(days[2].meals[2]).toMatchObject({ kind: "skip", recipe: null });
    expect(days[6].meals[0]).toMatchObject({
      kind: "cheat",
      recipe: null,
      locked: "cheat_cell",
    });
  });

  it("7일의 상태가 온다: 외식·스킵·치팅이 있는 날은 판정 제외(excluded)", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const days = daysOf(await read(THIS_WEEK));

    expect(days.map((day) => [day.weekday, day.verdict.status])).toEqual([
      ["mon", "met"],
      ["tue", "excluded"],
      ["wed", "excluded"],
      ["thu", expect.stringMatching(/^(met|missed)$/)],
      ["fri", expect.stringMatching(/^(met|missed)$/)],
      ["sat", expect.stringMatching(/^(met|missed)$/)],
      ["sun", "excluded"],
    ]);
  });

  it.each([
    ["draft", undefined],
    ["confirmed", "confirmed"],
  ] as const)("주 상태 %s가 온다", async (expected, status) => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, status, days: DAYS });

    expect((await read(THIS_WEEK)).view.plan?.status).toBe(expected);
  });

  it.each([
    [LAST_WEEK, "past", -1],
    [THIS_WEEK, "current", 0],
    [NEXT_WEEK, "future", 1],
  ])(
    "%s 주는 period %s, weeksFromToday %i다",
    async (weekStart, period, weeks) => {
      await test.insertWeekPlan({ weekStart, days: DAYS });

      const { view } = await read(weekStart);

      expect(view.period).toBe(period);
      expect(view.weeksFromToday).toBe(weeks);
    },
  );

  it("과거 주의 칸은 모두 past_week로 잠기고 교체 후보가 없다 (보기 전용)", async () => {
    await test.insertWeekPlan({ weekStart: LAST_WEEK, days: DAYS });

    const cells = daysOf(await read(LAST_WEEK)).flatMap((day) => day.meals);

    expect(cells.every((meal) => meal.locked === "past_week")).toBe(true);
    expect(
      cells.every(
        (meal) => meal.kind !== "recipe" || meal.swapCandidates.length === 0,
      ),
    ).toBe(true);
  });

  it("오늘은 앱용 API의 오늘이다: 머리글 X-E2E-Today로 날짜를 넘기면 이번 주가 과거 주가 된다 (B2-01 4번)", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const { view } = await read(THIS_WEEK, { "X-E2E-Today": "2026-12-08" });

    expect(view.today).toBe("2026-12-08");
    expect(view.period).toBe("past");
    expect(view).toEqual(await webView(THIS_WEEK, "2026-12-08"));
  });
});

describe("B2-02 3번: 식단이 없는 주", () => {
  it("오류가 아니라 200이고 view.plan이 null이다", async () => {
    const { view } = await read(NEXT_WEEK);

    expect(view).toEqual({
      weekStart: NEXT_WEEK,
      today: TODAY,
      period: "future",
      weeksFromToday: 1,
      standard: { dailyKcal: 1800, dailyProteinG: 165 },
      carbFatStandard: { dailyCarbG: 150, dailyFatG: 50 },
      plan: null,
    });
  });
});

describe("B2-02 4번: 기준을 못 맞춘 날", () => {
  it("기준 단백질 210 g으로 새로 짠 주는 월~토가 기준 벗어남(missed)이고 사유에 단백질 부족(protein_low)이 온다", async () => {
    // B3-23 뒤 시드 풀의 하루 단백질은 최대 180 g(닭가슴살 스테이크 점심 + 소고기 등심 저녁 + 셰이크 2스쿱 바나나)이라
    // 210 g의 하한 189 g(90%)에 닿지 못한다. 옮기기 전 풀(최대 175 g)에서는 200 g이었다.
    await saveSettings(
      test.userId,
      {
        dailyKcal: 1800,
        dailyProteinG: 210,
        cheatWeekday: "sun",
        cheatSlot: "lunch",
      },
      test.db,
    );
    expect(
      await regenerateWeekPlan(test.userId, THIS_WEEK, test.db, {
        today: TODAY,
        seed: 1,
      }),
    ).toEqual({ ok: true, missedDayCount: 6 });

    const body = await read(THIS_WEEK);
    const days = daysOf(body);

    expect(body.view.standard).toEqual({ dailyKcal: 1800, dailyProteinG: 210 });
    for (const day of days.slice(0, 6)) {
      expect(day.verdict.status, day.date).toBe("missed");
      expect(day.verdict.reasons, day.date).toContain("protein_low");
    }
    expect(days[6].verdict).toMatchObject({ status: "excluded", reasons: [] });
    expect(body.view).toEqual(await webView(THIS_WEEK));
  });
});

describe("주 값의 모양이 틀림 (B2-01 3번, docs/api-v2.md 2.3)", () => {
  it.each([
    ["abc"],
    ["2026-12-01"], // 화요일
    ["2026-02-30"], // 없는 날짜
    ["2026-11-30T00:00"],
  ])("%s는 서버 오류가 아니라 400 invalid_input이다", async (weekStart) => {
    const response = await GET(...request(weekStart));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});

describe("예상 못 한 오류 (docs/api-v2.md 2.2)", () => {
  it("DB에 닿지 못하면 500 unexpected다", async () => {
    test.disconnect();
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await GET(...request(THIS_WEEK));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ ok: false, reason: "unexpected" });
  });
});

describe("B2-11 하루 탄수·지방 합계 (v2 A4, Q10·Q41)", () => {
  it("2번: 월요일 안심·2스쿱 바나나·목살이면 월요일 탄수·지방 합계가 세 레시피 값의 합과 같고 추정으로 표시된다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const monday = daysOf(await read(THIS_WEEK))[0];
    const recipes = monday.meals.flatMap((meal) =>
      meal.kind === "recipe" ? [meal.carbFat] : [],
    );

    // 세 레시피의 PO2-01 값(반올림한 정수): 안심 39 / 33, 2스쿱 바나나 31 / 1, 저녁 목살 52 / 33
    expect(recipes).toEqual([
      { carbG: 39, fatG: 33, estimated: true },
      { carbG: 31, fatG: 1, estimated: true },
      { carbG: 52, fatG: 33, estimated: true },
    ]);
    expect(monday.carbFat).toEqual({ carbG: 122, fatG: 67, estimated: true });
    // 판정은 칼로리·단백질만 본다 (Q10)
    expect(monday.verdict).toEqual({
      kcal: 1685,
      proteinG: 161,
      status: "met",
      reasons: [],
    });
  });

  it("3번 (Q41): 그 날 레시피 하나의 탄수 값이 비어 있으면 그 날 탄수 합계는 null(값 없음)이고, 지방은 더한다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    const id = await test.recipeId("snack", BANANA_2);
    const edit = await getRecipeEditView(test.userId, id, test.db);
    if (edit === null) throw new Error("레시피가 있어야 한다");
    await updateRecipe(
      test.userId,
      {
        recipeId: id,
        name: edit.recipe.name,
        mainProtein: edit.recipe.mainProtein,
        kcal: edit.recipe.kcal,
        proteinG: edit.recipe.proteinG,
        carbG: null,
        ingredients: edit.recipe.lines.map((line) => ({
          kind: "existing" as const,
          ingredientId: line.ingredientId,
          amount: line.amount,
        })),
      },
      test.db,
    );

    const monday = daysOf(await read(THIS_WEEK))[0];

    expect(monday.carbFat).toEqual({ carbG: null, fatG: 67, estimated: true });
  });

  it("4번: 치팅·외식·스킵 칸은 합계에 더하지 않는다 (화 점심 외식, 수 저녁 스킵, 일 점심 치팅)", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });

    const days = daysOf(await read(THIS_WEEK));
    const sumOfRecipeCells = (index: number) =>
      days[index].meals.reduce(
        (total, meal) =>
          meal.kind === "recipe"
            ? {
                carbG: total.carbG + (meal.carbFat.carbG ?? 0),
                fatG: total.fatG + (meal.carbFat.fatG ?? 0),
              }
            : total,
        { carbG: 0, fatG: 0 },
      );

    for (const index of [1, 2, 6]) {
      expect(days[index].meals.some((meal) => meal.kind !== "recipe")).toBe(
        true,
      );
      expect(days[index].carbFat).toMatchObject(sumOfRecipeCells(index));
    }
    // 화요일: 외식 점심을 빼고 2스쿱 사과 29 / 1 + 닭가슴살 42 / 18
    expect(days[1].carbFat).toEqual({ carbG: 71, fatG: 19, estimated: true });
  });

  it("7번 (구현 뒤 추가된 조건, 경계): 레시피 칸이 하나도 없는 날(치팅·외식·스킵)의 합계는 값 없음이 아니라 0이고 추정이 아니다", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      days: { ...DAYS, sun: ["cheat", "eat_out", "skip"] },
    });

    const sunday = daysOf(await read(THIS_WEEK))[6];

    expect(sunday.meals.map((meal) => meal.kind)).toEqual([
      "cheat",
      "eat_out",
      "skip",
    ]);
    expect(sunday.carbFat).toEqual({ carbG: 0, fatG: 0, estimated: false });
    // 하루 칼로리 합계와 같은 규칙 (판정 제외인 날도 0)
    expect(sunday.verdict).toMatchObject({ kcal: 0, proteinG: 0 });
  });

  it("7번 (구현 뒤 추가된 조건, 경계): 지방 값만 빈 레시피가 든 날은 지방만 값 없음이고 탄수는 더한다 (3번의 반대)", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    const id = await test.recipeId("snack", BANANA_2);
    const edit = await getRecipeEditView(test.userId, id, test.db);
    if (edit === null) throw new Error("레시피가 있어야 한다");
    await updateRecipe(
      test.userId,
      {
        recipeId: id,
        name: edit.recipe.name,
        mainProtein: edit.recipe.mainProtein,
        kcal: edit.recipe.kcal,
        proteinG: edit.recipe.proteinG,
        fatG: null,
        ingredients: edit.recipe.lines.map((line) => ({
          kind: "existing" as const,
          ingredientId: line.ingredientId,
          amount: line.amount,
        })),
      },
      test.db,
    );

    const monday = daysOf(await read(THIS_WEEK))[0];

    expect(monday.carbFat).toEqual({ carbG: 122, fatG: null, estimated: true });
  });

  it("설정의 하루 탄수·지방 기준이 view에 온다 (기본 150 / 50)", async () => {
    expect((await read(NEXT_WEEK)).view.carbFatStandard).toEqual({
      dailyCarbG: 150,
      dailyFatG: 50,
    });
  });
});

describe("B2-15 9·10번 (구현 뒤 추가·바뀐 조건): 일요일 초안이 싫어하는 재료를 빼지 못했으면 앱용 API로 읽을 때 그 사실이 온다", () => {
  it("판정 실패로 만든 초안은 plan.dislikedNotExcluded가 judge_failed다", async () => {
    const { createSundayDraft } = await import(
      "../../../../../data/sunday-draft.ts"
    );
    const result = await createSundayDraft(
      test.userId,
      { judgeDisliked: async () => ({ ok: false }) },
      test.db,
      { today: "2026-12-06", seed: 2 },
    );
    expect(result).toMatchObject({ ok: true, created: true });

    const body = await read(NEXT_WEEK);
    expect(body.view.plan?.status).toBe("draft");
    expect(body.view.plan?.dislikedNotExcluded).toBe("judge_failed");
  });

  it("빼고 나니 레시피가 모자라 빼지 않고 만든 초안은 too_few_recipes다", async () => {
    const { createSundayDraft } = await import(
      "../../../../../data/sunday-draft.ts"
    );
    const { groups } = await (
      await import("../../../../../data/recipes.ts")
    ).getRecipeListView(test.userId, test.db);
    const lunchIds = (
      groups.find((group) => group.slot === "lunch")?.recipes ?? []
    ).map((recipe) => recipe.id);
    await createSundayDraft(
      test.userId,
      {
        judgeDisliked: async () => ({
          ok: true,
          excludedRecipeIds: lunchIds.slice(1),
        }),
      },
      test.db,
      { today: "2026-12-06", seed: 2 },
    );

    expect((await read(NEXT_WEEK)).view.plan?.dislikedNotExcluded).toBe(
      "too_few_recipes",
    );
  });

  it("그 밖의 식단(손으로 짠 식단, 넣어 둔 식단)은 null이다", async () => {
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days: DAYS });
    expect((await read(THIS_WEEK)).view.plan?.dislikedNotExcluded).toBeNull();
  });
});
