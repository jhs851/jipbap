import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { SEED_DISLIKED_INGREDIENTS } from "../db/seed/settings.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { generateWeekPlan } from "../domain/generate-week-plan.ts";
import type { Weekday } from "../domain/settings.ts";
import type { DislikedRecipeJudge } from "../domain/sunday-draft.ts";
import { getMenuRatingHistory, saveMealRating } from "./meal-rating.ts";
import { getSettings, saveDislikedIngredients } from "./settings.ts";
import { createSundayDraft } from "./sunday-draft.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";
import { cellsOf, menuOf } from "./testing/week-cells.ts";
import { getWeekPlanView } from "./week-plan.ts";
import { loadRecipePool, loadWeekBoundary } from "./week-store.ts";

// B2-15 일요일 초안 예약 작업의 골격 (v2 P1, Q28·Q29·Q32). 싫어하는 재료 판정(AI)은 가짜 판정으로 끼워 본다.
// 오늘은 2026-12-06(일)이고 초안을 만드는 주는 2026-12-07이다 (티켓 1번).

const SUNDAY = "2026-12-06";
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";
const at = { today: SUNDAY };

const BANANA_2 = "셰이크 2스쿱 + 바나나";
const DAY: DaySpec = ["소고기 안심 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"];

/** 이번 주. 일요일 저녁이 연어 구이다 (규칙 2의 주 경계: 다음 주 월요일에 연어 구이가 오면 안 된다). */
const THIS_WEEK_DAYS: Record<Weekday, DaySpec> = {
  mon: DAY,
  tue: ["제육볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  wed: DAY,
  thu: ["제육볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: DAY,
  sat: ["오징어볶음 + 밥", BANANA_2, "소고기 등심 + 밥"],
  sun: ["cheat", BANANA_2, "연어 구이 + 밥"],
};

const NO_JUDGE = { whenJudgeFails: "proceed_without_exclusion" } as const;

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});

beforeEach(async () => {
  await restoreSeededState(test);
  // restoreSeededState는 v2 칸을 되돌리지 않는다. 싫어하는 재료 문장을 시드 값으로 둔다
  await saveDislikedIngredients({ text: SEED_DISLIKED_INGREDIENTS }, test.db);
  await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: THIS_WEEK_DAYS });
});

afterAll(async () => {
  await test.close();
});

async function nextWeekView() {
  return getWeekPlanView(NEXT_WEEK, test.db, at);
}

async function recipeIdOf(slot: string, name: string): Promise<number> {
  const found = (await loadRecipePool(test.db)).find(
    (recipe) => recipe.slot === slot && recipe.name === name,
  );
  if (found === undefined) throw new Error(`없는 레시피: ${slot} ${name}`);
  return found.id;
}

describe("B2-15 1·2번: 다음 주 식단이 없는 일요일", () => {
  it("1번: 다음 주(2026-12-07)에 초안이 저장되고, 읽으면 7일 세 끼가 채워져 있고 상태는 초안이다", async () => {
    const result = await createSundayDraft(NO_JUDGE, test.db, {
      ...at,
      seed: 3,
    });

    expect(result).toMatchObject({
      ok: true,
      created: true,
      weekStart: NEXT_WEEK,
      judged: false,
      excludedRecipeIds: [],
    });
    const view = await nextWeekView();
    expect(view.plan?.status).toBe("draft");
    expect(cellsOf(view)).toHaveLength(21);
    for (const day of view.plan?.days ?? []) {
      expect(
        day.meals.map((meal) => meal.kind),
        day.date,
      ).toEqual(
        day.weekday === "sun"
          ? ["cheat", "recipe", "recipe"]
          : ["recipe", "recipe", "recipe"],
      );
    }
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])(
    "2번 (시드 %i): 규칙 2의 주 경계를 지킨다 (이번 주 일요일 저녁 연어 구이가 다음 주 월요일에 없다)",
    async (seed) => {
      await createSundayDraft(NO_JUDGE, test.db, { ...at, seed });

      const menu = menuOf(await nextWeekView());
      expect([
        menu[`${NEXT_WEEK} lunch`],
        menu[`${NEXT_WEEK} dinner`],
      ]).not.toContain("연어 구이 + 밥");
    },
  );

  it("2번·6번: 생성은 같은 입력(평가 이력 포함)의 generateWeekPlan과 같다 (규칙 1·2·3, 치팅 고정은 생성이 지킨다)", async () => {
    await saveMealRating(
      { date: "2026-12-01", slot: "dinner", rating: "meh" },
      test.db,
      at,
    );
    const history = await getMenuRatingHistory(test.db);
    expect(history).toEqual([{ name: "대구 구이 + 밥", again: 0, meh: 1 }]);
    const expected = generateWeekPlan({
      weekStart: NEXT_WEEK,
      recipes: await loadRecipePool(test.db),
      settings: await getSettings(test.db),
      fixedMeals: [],
      boundary: await loadWeekBoundary(test.db, NEXT_WEEK),
      seed: 11,
      menuRatings: history,
    });
    if (!expected.ok) throw new Error("생성돼야 한다");

    await createSundayDraft(NO_JUDGE, test.db, { ...at, seed: 11 });

    expect(cellsOf(await nextWeekView())).toEqual(expected.plan.items);
  });
});

describe("B2-15 3·4·5번 (Q29): 다음 주 식단이 이미 있으면 건드리지 않는다", () => {
  it("3번: 외식·교체해 둔 초안은 그대로다", async () => {
    await insertWeekPlan(test.db, {
      weekStart: NEXT_WEEK,
      days: {
        ...THIS_WEEK_DAYS,
        wed: ["소고기 안심 + 밥", BANANA_2, "eat_out"],
        thu: ["두부 김치찌개 + 밥", BANANA_2, "대구 구이 + 밥"],
      },
    });
    const before = await nextWeekView();

    const result = await createSundayDraft(NO_JUDGE, test.db, at);

    expect(result).toEqual({
      ok: true,
      created: false,
      weekStart: NEXT_WEEK,
      reason: "already_exists",
    });
    expect(await nextWeekView()).toEqual(before);
  });

  it("4번: 확정된 주는 그대로다", async () => {
    await insertWeekPlan(test.db, {
      weekStart: NEXT_WEEK,
      status: "confirmed",
      days: THIS_WEEK_DAYS,
    });
    const before = await nextWeekView();

    expect(await createSundayDraft(NO_JUDGE, test.db, at)).toMatchObject({
      created: false,
      reason: "already_exists",
    });
    expect(await nextWeekView()).toEqual(before);
  });

  it("5번: 같은 일요일에 두 번 돌아도 초안은 하나이고 두 번째 실행이 첫 초안을 덮지 않는다", async () => {
    await createSundayDraft(NO_JUDGE, test.db, { ...at, seed: 1 });
    const first = await nextWeekView();

    const second = await createSundayDraft(NO_JUDGE, test.db, {
      ...at,
      seed: 2,
    });

    expect(second).toMatchObject({ created: false, reason: "already_exists" });
    expect(await nextWeekView()).toEqual(first);
  });
});

describe("B2-15 6번 (Q32): 싫어하는 재료가 든 레시피는 이 초안에서 뺀다 (판정은 AI, B2-17 뒤에 연결)", () => {
  it("판정이 돌려준 레시피는 초안에 나오지 않고, 판정은 문장과 활성 레시피(재료 이름 포함)를 받는다", async () => {
    const salmon = await recipeIdOf("dinner", "연어 구이 + 밥");
    const judge = vi.fn<DislikedRecipeJudge>(async () => ({
      ok: true,
      excludedRecipeIds: [salmon],
    }));

    for (const seed of [1, 2, 3, 4, 5]) {
      await restoreSeededState(test);
      const result = await createSundayDraft(
        { judgeDisliked: judge, whenJudgeFails: "skip_draft" },
        test.db,
        { ...at, seed },
      );
      expect(result).toMatchObject({
        created: true,
        judged: true,
        excludedRecipeIds: [salmon],
      });
      expect(Object.values(menuOf(await nextWeekView()))).not.toContain(
        "연어 구이 + 밥",
      );
    }
    const input = judge.mock.calls[0]?.[0];
    expect(input?.dislikedText).toBe(
      "김치·양파·마늘·김을 제외한 대부분의 채소. (숙주는 기존 플랜에서 차돌박이 볶음용으로 써 왔으므로 예외)",
    );
    expect(input?.recipes).toHaveLength(19);
    expect(
      input?.recipes.find((recipe) => recipe.name === "차돌박이 숙주볶음 + 밥"),
    ).toMatchObject({ ingredientNames: expect.arrayContaining(["숙주"]) });
  });

  it("문장이 비어 있으면 판정을 부르지 않는다", async () => {
    await saveDislikedIngredients({ text: "" }, test.db);
    const judge = vi.fn<DislikedRecipeJudge>();

    await createSundayDraft(
      { judgeDisliked: judge, whenJudgeFails: "skip_draft" },
      test.db,
      at,
    );

    expect(judge).not.toHaveBeenCalled();
  });

  it.each([
    ["ok: false", async () => ({ ok: false as const })],
    [
      "예외",
      async () => {
        throw new Error("AI 서비스 실패");
      },
    ],
  ])(
    "판정이 실패(%s)하면 whenJudgeFails대로: skip_draft는 만들지 않고, proceed_without_exclusion은 빼지 않고 만든다",
    async (_label, failing) => {
      vi.spyOn(console, "error").mockImplementation(() => {});

      expect(
        await createSundayDraft(
          { judgeDisliked: failing, whenJudgeFails: "skip_draft" },
          test.db,
          at,
        ),
      ).toEqual({
        ok: true,
        created: false,
        weekStart: NEXT_WEEK,
        reason: "judge_failed",
      });
      expect((await nextWeekView()).plan).toBeNull();

      expect(
        await createSundayDraft(
          {
            judgeDisliked: failing,
            whenJudgeFails: "proceed_without_exclusion",
          },
          test.db,
          at,
        ),
      ).toMatchObject({ created: true, judged: false, excludedRecipeIds: [] });
      vi.restoreAllMocks();
    },
  );

  it("빼고 나서 점심이 1개만 남으면 만들지 못하고(lunch_recipes_too_few) 다음 주는 식단 없음으로 남는다 (8번과 같은 상태)", async () => {
    const lunches = (await loadRecipePool(test.db))
      .filter((recipe) => recipe.slot === "lunch")
      .map((recipe) => recipe.id);

    const result = await createSundayDraft(
      {
        judgeDisliked: async () => ({
          ok: true,
          excludedRecipeIds: lunches.slice(1),
        }),
        whenJudgeFails: "skip_draft",
      },
      test.db,
      at,
    );

    expect(result).toEqual({
      ok: false,
      weekStart: NEXT_WEEK,
      reason: "lunch_recipes_too_few",
    });
    expect((await nextWeekView()).plan).toBeNull();
  });

  it("빼고 나서 점심이 2개 남으면 초안은 만들어지지만 기준을 못 맞추는 날이 생길 수 있다 (missedDayCount)", async () => {
    const keep = new Set(["소고기 안심 + 밥", "제육볶음 + 밥"]);
    const excluded = (await loadRecipePool(test.db))
      .filter((recipe) => recipe.slot === "lunch" && !keep.has(recipe.name))
      .map((recipe) => recipe.id);

    const result = await createSundayDraft(
      {
        judgeDisliked: async () => ({ ok: true, excludedRecipeIds: excluded }),
        whenJudgeFails: "skip_draft",
      },
      test.db,
      { ...at, seed: 1 },
    );

    expect(result).toMatchObject({ ok: true, created: true });
    if (!result.ok || !result.created) throw new Error("만들어져야 한다");
    expect(result.missedDayCount).toBeGreaterThanOrEqual(0);
    const lunchNames = new Set(
      (await nextWeekView()).plan?.days
        .flatMap((day) => day.meals)
        .filter((meal) => meal.slot === "lunch" && meal.kind === "recipe")
        .map((meal) => meal.recipe?.name),
    );
    expect([...lunchNames].every((name) => keep.has(name ?? ""))).toBe(true);
  });
});
