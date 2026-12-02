import { and, inArray, ne, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { recipes } from "../db/schema.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { TEST_OWNER } from "../db/testing/test-owner.ts";
import type { MealRef } from "../domain/plan.ts";
import { type Slot, servesSlot } from "../domain/recipe.ts";
import type { Weekday } from "../domain/settings.ts";
import { findSwapCandidates } from "../domain/swap-candidates.ts";
import type { MealView, WeekPlanView } from "../domain/week-plan-view.ts";
import { releaseMealOut, saveMealOut, saveMealSwap } from "./meal-change.ts";
import { getSettings, saveSettings } from "./settings.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";
import { cellsOf, menuOf } from "./testing/week-cells.ts";
import { getWeekPlanView } from "./week-plan.ts";
import {
  loadRecipePool,
  loadSavedWeek,
  loadWeekBoundary,
} from "./week-store.ts";

// B-14 끼니 변경 저장: 교체 적용, 외식/스킵 표시·해제. 메모리 DB(PGlite)에서 검사한다.
// 날짜와 기대값은 docs/tickets.md B-14에서 옮겨 적었다. 오늘은 2026-12-02(수)로 둔다.

const TODAY = "2026-12-02";
const LAST_WEEK = "2026-11-23";
const THIS_WEEK = "2026-11-30";
const at = { today: TODAY };

const MON = "2026-11-30";
const TUE = "2026-12-01";
const WED = "2026-12-02";
const SUN = "2026-12-06";

const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";
const BANANA_1 = "셰이크 1스쿱 + 바나나";
const EGG_1 = "셰이크 1스쿱 + 삶은 계란";

/** 규칙을 지키는 한 주. 월~토는 기준 충족, 일요일은 치팅이 있어 판정 제외다. */
const DAYS: Record<Weekday, DaySpec> = {
  mon: ["소고기 안심 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
  tue: ["두부 김치찌개 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["두부 김치찌개 + 밥", APPLE_2, "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", BANANA_1, "닭가슴살 스테이크 + 밥"],
};

const HIGH_PROTEIN = {
  dailyKcal: 1800,
  dailyProteinG: 200,
  cheatWeekday: "sun",
  cheatSlot: "lunch",
};

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});

beforeEach(async () => {
  await restoreSeededState(test);
});

afterAll(async () => {
  await test.close();
});

async function givenWeek(
  days: Partial<Record<Weekday, DaySpec>> = {},
  options: { weekStart?: string; status?: "draft" | "confirmed" } = {},
) {
  await insertWeekPlan(test.db, {
    weekStart: options.weekStart ?? THIS_WEEK,
    status: options.status,
    days: { ...DAYS, ...days },
  });
}

async function view(weekStart = THIS_WEEK): Promise<WeekPlanView> {
  return getWeekPlanView(TEST_OWNER, weekStart, test.db, at);
}

async function recipeId(slot: string, name: string): Promise<number> {
  const pool = await loadRecipePool(test.db, TEST_OWNER);
  const found = pool.find(
    (recipe) => servesSlot(recipe.meal, slot as Slot) && recipe.name === name,
  );
  if (found === undefined) throw new Error(`없는 레시피: ${slot} ${name}`);
  return found.id;
}

function mealOf(loaded: WeekPlanView, target: MealRef): MealView {
  const meal = loaded.plan?.days
    .flatMap((day) => day.meals)
    .find((other) => other.date === target.date && other.slot === target.slot);
  if (meal === undefined) throw new Error("없는 칸");
  return meal;
}

function candidateNames(loaded: WeekPlanView, target: MealRef): string[] {
  const meal = mealOf(loaded, target);
  if (meal.kind !== "recipe") throw new Error("레시피 칸이 아니다");
  return meal.swapCandidates.map((candidate) => candidate.recipe.name);
}

function verdictOn(loaded: WeekPlanView, date: string) {
  const day = loaded.plan?.days.find((other) => other.date === date);
  if (day === undefined) throw new Error("없는 날짜");
  return day.verdict;
}

describe("B-14 1번: 교체를 적용하면 저장되고 다시 불러와도 같다", () => {
  it("화요일 점심 후보 가운데 하나를 고르면 화요일 점심만 그 레시피로 바뀐다. 간식 변경은 없다고 온다", async () => {
    await givenWeek();
    const before = menuOf(await view());
    const target = { date: TUE, slot: "lunch" } as const;
    expect(candidateNames(await view(), target)).toContain("소고기 등심 + 밥");

    const result = await saveMealSwap(
      TEST_OWNER,
      { ...target, recipeId: await recipeId("lunch", "소고기 등심 + 밥") },
      test.db,
      at,
    );

    expect(result).toEqual({ ok: true, snackChange: null });
    expect(menuOf(await view())).toEqual({
      ...before,
      [`${TUE} lunch`]: "소고기 등심 + 밥",
    });
  });

  // 화요일: 돼지 목살 구이(720/55) + 1스쿱 계란(190/31) + 소고기 등심(755/65) = 1,665 kcal / 151 g. 기준 충족이다.
  // 점심을 두부 김치찌개(650/50)로 바꾸면 지금 간식으로는 1,595 kcal라 모자라고, 2스쿱 바나나로 바꾸면 1,745 kcal / 165 g이다.
  const snackDays: Partial<Record<Weekday, DaySpec>> = {
    tue: ["돼지 목살 구이 + 밥", EGG_1, "소고기 등심 + 밥"],
    wed: ["제육볶음 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
    fri: ["오징어볶음 + 밥", APPLE_2, "소고기 등심 + 밥"],
  };

  it("간식이 함께 바뀌는 후보면 화요일 간식도 바뀌어 저장되고, 결과에 무엇에서 무엇으로 바뀌었는지가 들어 있다 (Q5, R7)", async () => {
    await givenWeek(snackDays);
    const before = menuOf(await view());
    const target = { date: TUE, slot: "lunch" } as const;
    const tofu = await recipeId("lunch", "두부 김치찌개 + 밥");

    const offered = mealOf(await view(), target);
    if (offered.kind !== "recipe") throw new Error("레시피 칸이어야 한다");
    expect(
      offered.swapCandidates.find((candidate) => candidate.recipe.id === tofu)
        ?.snackChange,
    ).toMatchObject({ from: { name: EGG_1 }, to: { name: BANANA_2 } });

    const result = await saveMealSwap(
      TEST_OWNER,
      { ...target, recipeId: tofu },
      test.db,
      at,
    );

    expect(result).toEqual({
      ok: true,
      snackChange: {
        from: {
          id: await recipeId("snack", EGG_1),
          name: EGG_1,
          kcal: 190,
          proteinG: 31,
          mainProtein: null,
          inTrash: false,
          twoMeals: false,
        },
        to: {
          id: await recipeId("snack", BANANA_2),
          name: BANANA_2,
          kcal: 340,
          proteinG: 50,
          mainProtein: null,
          inTrash: false,
          twoMeals: false,
        },
      },
    });
    const after = await view();
    expect(menuOf(after)).toEqual({
      ...before,
      [`${TUE} lunch`]: "두부 김치찌개 + 밥",
      [`${TUE} snack`]: BANANA_2,
    });
    expect(verdictOn(after, TUE)).toMatchObject({
      kcal: 1745,
      proteinG: 165,
      status: "met",
    });
  });

  it("B-14 9번: 간식을 저장하다 실패하면 점심도 저장되지 않는다. 한쪽만 바뀐 식단이 남지 않는다 (R7)", async () => {
    await givenWeek(snackDays);
    const before = await view();
    // 간식 칸을 고치는 순간 DB가 오류를 내게 한다. 점심 칸은 그 전에 이미 고쳐진 상태다.
    await test.db.execute(sql`
      create function fail_on_snack() returns trigger as $$
      begin
        if new.slot = 'snack' then raise exception '간식 저장 실패 (테스트)'; end if;
        return new;
      end $$ language plpgsql`);
    await test.db.execute(sql`
      create trigger fail_on_snack before update on plan_items
      for each row execute function fail_on_snack()`);

    try {
      await expect(
        saveMealSwap(
          TEST_OWNER,
          {
            date: TUE,
            slot: "lunch",
            recipeId: await recipeId("lunch", "두부 김치찌개 + 밥"),
          },
          test.db,
          at,
        ),
      ).rejects.toThrow();

      // 점심 칸의 변경까지 함께 취소돼 식단은 교체 전 그대로다.
      expect(menuOf(await view())).toEqual(menuOf(before));
    } finally {
      await test.db.execute(sql`drop trigger fail_on_snack on plan_items`);
      await test.db.execute(sql`drop function fail_on_snack()`);
    }

    // 장치를 걷어낸 뒤에는 같은 교체가 둘 다 저장된다.
    const result = await saveMealSwap(
      TEST_OWNER,
      {
        date: TUE,
        slot: "lunch",
        recipeId: await recipeId("lunch", "두부 김치찌개 + 밥"),
      },
      test.db,
      at,
    );
    expect(result.ok).toBe(true);
    const after = menuOf(await view());
    expect(after[`${TUE} lunch`]).toBe("두부 김치찌개 + 밥");
    expect(after[`${TUE} snack`]).toBe(BANANA_2);
  });
});

describe("B-14 2번: 후보 목록에 없는 레시피는 거절된다", () => {
  it("전날과 같은 메뉴, 다른 끼니의 레시피, 지금 메뉴, 없는 id는 거절되고 식단은 그대로다", async () => {
    await givenWeek();
    const before = await view();
    const target = { date: TUE, slot: "lunch" } as const;

    for (const id of [
      await recipeId("lunch", "소고기 안심 + 밥"), // 월요일 점심과 같다
      await recipeId("dinner", "차돌박이 숙주볶음 + 밥"), // 저녁만인 레시피 (B3-23 뒤 대구 구이는 둘 다)
      await recipeId("lunch", "두부 김치찌개 + 밥"), // 지금 메뉴
      99999,
    ]) {
      expect(
        await saveMealSwap(
          TEST_OWNER,
          { ...target, recipeId: id },
          test.db,
          at,
        ),
      ).toEqual({ ok: false, reason: "not_a_candidate" });
    }
    expect(await view()).toEqual(before);
  });

  it("모양이 틀린 입력은 거절된다", async () => {
    await givenWeek();
    for (const input of [
      null,
      {},
      { date: "abc", slot: "lunch", recipeId: 1 },
      { date: TUE, slot: "breakfast", recipeId: 1 },
      { date: TUE, slot: "lunch", recipeId: "1" },
      { date: TUE, slot: "lunch" },
    ]) {
      expect(await saveMealSwap(TEST_OWNER, input, test.db, at)).toEqual({
        ok: false,
        reason: "invalid_input",
      });
    }
    expect(
      await saveMealOut(
        TEST_OWNER,
        { date: TUE, slot: "lunch", kind: "cheat" },
        test.db,
        at,
      ),
    ).toEqual({ ok: false, reason: "invalid_input" });
    expect(
      await releaseMealOut(
        TEST_OWNER,
        { date: "2026-13-45", slot: "lunch" },
        test.db,
        at,
      ),
    ).toEqual({ ok: false, reason: "invalid_input" });
  });

  it("식단이 없는 주의 칸은 거절된다", async () => {
    expect(
      await saveMealOut(
        TEST_OWNER,
        { date: TUE, slot: "lunch", kind: "skip" },
        test.db,
        at,
      ),
    ).toEqual({ ok: false, reason: "no_plan" });
  });
});

describe("B-14 3번 [규칙 7]: 외식으로 표시하면 그 칸만 비워진다", () => {
  it('수요일 저녁 "연어 구이 + 밥"을 외식으로 표시하면 kind=eat_out, 레시피 없음으로 저장되고 다른 20칸은 그대로다', async () => {
    await givenWeek();
    const before = cellsOf(await view());
    expect(menuOf(await view())[`${WED} dinner`]).toBe("연어 구이 + 밥");

    const result = await saveMealOut(
      TEST_OWNER,
      { date: WED, slot: "dinner", kind: "eat_out" },
      test.db,
      at,
    );

    expect(result).toEqual({ ok: true });
    const after = cellsOf(await view());
    const changed = after.filter(
      (cell, index) => JSON.stringify(cell) !== JSON.stringify(before[index]),
    );
    expect(changed).toEqual([
      { date: WED, slot: "dinner", kind: "eat_out", recipeId: null },
    ]);
    expect(verdictOn(await view(), WED).status).toBe("excluded");
  });

  it("스킵도 같다", async () => {
    await givenWeek();
    await saveMealOut(
      TEST_OWNER,
      { date: WED, slot: "snack", kind: "skip" },
      test.db,
      at,
    );
    expect(mealOf(await view(), { date: WED, slot: "snack" })).toMatchObject({
      kind: "skip",
      recipe: null,
      locked: null,
    });
  });
});

describe("B-14 4번: 해제하면 규칙 2·3·5를 지키는 레시피가 자동으로 들어간다 (Q8)", () => {
  it("외식으로 표시한 수요일 저녁을 해제하면 저녁 레시피가 들어가고, 이웃한 날과 이름이 겹치지 않고, 점심과 주 단백질이 다르고, 그 날이 기준 충족이다", async () => {
    await givenWeek();
    const target = { date: WED, slot: "dinner" } as const;
    await saveMealOut(TEST_OWNER, { ...target, kind: "eat_out" }, test.db, at);

    const result = await releaseMealOut(TEST_OWNER, target, test.db, at);

    if (!result.ok) throw new Error(`해제돼야 한다: ${result.reason}`);
    const pool = await loadRecipePool(test.db, TEST_OWNER);
    const filled = pool.find((recipe) => recipe.id === result.recipe.id);
    const menu = menuOf(await view());
    expect(servesSlot(filled?.meal ?? "snack", "dinner")).toBe(true);
    expect(filled?.isActive).toBe(true);
    expect(menu[`${WED} dinner`]).toBe(result.recipe.name);
    // 규칙 2: 화요일과 목요일의 점심·저녁에 같은 이름이 없다.
    for (const key of [
      `${TUE} lunch`,
      `${TUE} dinner`,
      "2026-12-03 lunch",
      "2026-12-03 dinner",
    ]) {
      expect(menu[key]).not.toBe(result.recipe.name);
    }
    // 규칙 3: 수요일 점심 제육볶음은 돼지다.
    expect(filled?.mainProtein).not.toBe("pork");
    // 규칙 5
    expect(result.verdict.status).toBe("met");
    expect(verdictOn(await view(), WED)).toEqual(result.verdict);
    expect(result.snackChange).toBeNull();
  });

  it("지키는 레시피가 없으면 해제가 거절되고 이유가 온다. 칸은 외식 그대로다", async () => {
    await givenWeek();
    const target = { date: WED, slot: "dinner" } as const;
    await saveMealOut(TEST_OWNER, { ...target, kind: "eat_out" }, test.db, at);
    // 저녁 풀에 돼지 목살 구이만 남긴다. 수요일 점심 제육볶음과 주 단백질(돼지)이 겹친다.
    await test.db
      .update(recipes)
      .set({ isActive: false })
      .where(
        and(
          inArray(recipes.meal, ["dinner", "lunch_dinner"]),
          ne(recipes.name, "돼지 목살 구이 + 밥"),
        ),
      );
    const before = await view();

    const result = await releaseMealOut(TEST_OWNER, target, test.db, at);

    expect(result).toEqual({ ok: false, reason: "no_recipe_fits" });
    expect(await view()).toEqual(before);
    expect(mealOf(before, target).kind).toBe("eat_out");
  });

  it("외식·스킵이 아닌 칸은 해제할 수 없다", async () => {
    await givenWeek();
    expect(
      await releaseMealOut(
        TEST_OWNER,
        { date: WED, slot: "dinner" },
        test.db,
        at,
      ),
    ).toEqual({ ok: false, reason: "not_marked_out" });
  });

  it("외식·스킵 칸은 해제하기 전에는 교체할 수 없다", async () => {
    await givenWeek({ wed: ["제육볶음 + 밥", BANANA_2, "skip"] });
    expect(
      await saveMealSwap(
        TEST_OWNER,
        {
          date: WED,
          slot: "dinner",
          recipeId: await recipeId("dinner", "대구 구이 + 밥"),
        },
        test.db,
        at,
      ),
    ).toEqual({ ok: false, reason: "not_recipe_cell" });
  });
});

describe("B-14 5번: 치팅 칸은 바꿀 수 없다", () => {
  it("교체, 외식, 스킵, 해제가 모두 거절되고 식단은 그대로다", async () => {
    await givenWeek();
    const before = await view();
    const cheat = { date: SUN, slot: "lunch" } as const;
    const refused = { ok: false, reason: "cheat_cell" };

    expect(
      await saveMealSwap(
        TEST_OWNER,
        { ...cheat, recipeId: await recipeId("lunch", "제육볶음 + 밥") },
        test.db,
        at,
      ),
    ).toEqual(refused);
    expect(
      await saveMealOut(TEST_OWNER, { ...cheat, kind: "eat_out" }, test.db, at),
    ).toEqual(refused);
    expect(
      await saveMealOut(TEST_OWNER, { ...cheat, kind: "skip" }, test.db, at),
    ).toEqual(refused);
    expect(await releaseMealOut(TEST_OWNER, cheat, test.db, at)).toEqual(
      refused,
    );
    expect(await view()).toEqual(before);
  });
});

describe("B-14 6번: 확정된 식단도 바꿀 수 있고 확정 상태는 그대로다 (Q6)", () => {
  it("교체, 외식 표시, 해제가 저장되고 status는 confirmed로 남는다", async () => {
    await givenWeek({}, { status: "confirmed" });

    const swapped = await saveMealSwap(
      TEST_OWNER,
      {
        date: TUE,
        slot: "lunch",
        recipeId: await recipeId("lunch", "소고기 등심 + 밥"),
      },
      test.db,
      at,
    );
    expect(swapped.ok).toBe(true);
    expect((await view()).plan?.status).toBe("confirmed");

    const marked = await saveMealOut(
      TEST_OWNER,
      { date: WED, slot: "dinner", kind: "eat_out" },
      test.db,
      at,
    );
    expect(marked.ok).toBe(true);
    const afterMark = await view();
    expect(afterMark.plan?.status).toBe("confirmed");
    expect(menuOf(afterMark)[`${TUE} lunch`]).toBe("소고기 등심 + 밥");
    expect(menuOf(afterMark)[`${WED} dinner`]).toBe("eat_out");

    const released = await releaseMealOut(
      TEST_OWNER,
      { date: WED, slot: "dinner" },
      test.db,
      at,
    );
    expect(released.ok).toBe(true);
    expect((await view()).plan?.status).toBe("confirmed");
  });
});

describe("B-14 7번: 과거 주는 바꿀 수 없고, 이번 주의 지난 날은 바꿀 수 있다 (N1)", () => {
  it("오늘이 2026-12-02일 때 2026-11-23 주의 칸에 교체·외식·스킵·해제를 시도하면 거절되고 그 주 식단은 바뀌지 않는다", async () => {
    await givenWeek(
      { wed: ["제육볶음 + 밥", BANANA_2, "eat_out"] },
      { weekStart: LAST_WEEK },
    );
    const before = await view(LAST_WEEK);
    const refused = { ok: false, reason: "past_week" };

    expect(
      await saveMealSwap(
        TEST_OWNER,
        {
          date: "2026-11-24",
          slot: "lunch",
          recipeId: await recipeId("lunch", "소고기 등심 + 밥"),
        },
        test.db,
        at,
      ),
    ).toEqual(refused);
    for (const kind of ["eat_out", "skip"]) {
      expect(
        await saveMealOut(
          TEST_OWNER,
          { date: "2026-11-24", slot: "dinner", kind },
          test.db,
          at,
        ),
      ).toEqual(refused);
    }
    expect(
      await releaseMealOut(
        TEST_OWNER,
        { date: "2026-11-25", slot: "dinner" },
        test.db,
        at,
      ),
    ).toEqual(refused);
    expect(await view(LAST_WEEK)).toEqual(before);
  });

  it("과거 주를 화면용으로 불러오면 모든 칸이 잠겨 있고 후보가 없다", async () => {
    await givenWeek({}, { weekStart: LAST_WEEK });
    const loaded = await view(LAST_WEEK);
    for (const meal of loaded.plan?.days.flatMap((day) => day.meals) ?? []) {
      expect(meal.locked).toBe("past_week");
      if (meal.kind === "recipe") expect(meal.swapCandidates).toEqual([]);
    }
  });

  it("이번 주 안에서 이미 지난 날(2026-11-30 월)의 칸은 교체하고 외식으로 표시할 수 있다", async () => {
    await givenWeek();
    const names = candidateNames(await view(), { date: MON, slot: "lunch" });
    expect(names.length).toBeGreaterThan(0);

    const swapped = await saveMealSwap(
      TEST_OWNER,
      {
        date: MON,
        slot: "lunch",
        recipeId: await recipeId("lunch", names[0]),
      },
      test.db,
      at,
    );
    expect(swapped.ok).toBe(true);
    expect(
      await saveMealOut(
        TEST_OWNER,
        { date: MON, slot: "dinner", kind: "eat_out" },
        test.db,
        at,
      ),
    ).toEqual({ ok: true });

    const menu = menuOf(await view());
    expect(menu[`${MON} lunch`]).toBe(names[0]);
    expect(menu[`${MON} dinner`]).toBe("eat_out");
  });
});

describe("B-14 8번: 화면용으로 불러오면 칸마다 교체 후보가 함께 온다 (R2)", () => {
  async function expectCandidatesMatchDomain(loaded: WeekPlanView) {
    const saved = await loadSavedWeek(test.db, TEST_OWNER, THIS_WEEK);
    if (saved === null) throw new Error("식단이 있어야 한다");
    const pool = await loadRecipePool(test.db, TEST_OWNER);
    let recipeCells = 0;
    for (const meal of loaded.plan?.days.flatMap((day) => day.meals) ?? []) {
      if (meal.kind !== "recipe") continue;
      recipeCells += 1;
      const expected = findSwapCandidates({
        plan: saved.plan,
        target: { date: meal.date, slot: meal.slot },
        recipes: pool,
        standard: await getSettings(TEST_OWNER, test.db),
        boundary: await loadWeekBoundary(test.db, TEST_OWNER, THIS_WEEK),
      });
      if (!expected.ok)
        throw new Error("레시피 칸은 후보를 구할 수 있어야 한다");
      expect(
        meal.swapCandidates.map((candidate) => ({
          recipeId: candidate.recipe.id,
          snackChange:
            candidate.snackChange === null
              ? null
              : {
                  fromRecipeId: candidate.snackChange.from.id,
                  toRecipeId: candidate.snackChange.to.id,
                },
          staysMissed: candidate.staysMissed,
        })),
        `${meal.date} ${meal.slot}`,
      ).toEqual(expected.candidates);
    }
    return recipeCells;
  }

  it("레시피가 든 20칸마다 후보가 오고 그 내용은 B-12의 후보와 같다. 후보에는 이름과 칼로리·단백질이 들어 있다", async () => {
    await givenWeek();
    const loaded = await view();

    expect(await expectCandidatesMatchDomain(loaded)).toBe(20);
    // 화요일 점심(지금 두부 김치찌개)에서 빠지는 것: 안심(월 점심), 제육(수 점심), 돼지 목살 구이(월 저녁과 같은 이름),
    // 새우 볶음(어떤 간식으로도 칼로리 부족). B3-23 뒤에는 저녁에 있던 둘 다 레시피 가운데 규칙을 지키는 둘(새우 + 두부, 대구 구이)도 후보다.
    expect(candidateNames(loaded, { date: TUE, slot: "lunch" })).toEqual([
      "소고기 등심 + 밥",
      "오징어볶음 + 밥",
      "차돌박이 숙주볶음 + 밥",
      "새우 + 두부 + 밥",
      "대구 구이 + 밥",
    ]);
    const tuesdayLunch = mealOf(loaded, { date: TUE, slot: "lunch" });
    if (tuesdayLunch.kind !== "recipe") throw new Error("레시피 칸");
    expect(tuesdayLunch.swapCandidates[0]).toEqual({
      recipe: {
        id: await recipeId("lunch", "소고기 등심 + 밥"),
        name: "소고기 등심 + 밥",
        kcal: 720,
        proteinG: 60,
        mainProtein: "beef",
        inTrash: false,
        twoMeals: false,
      },
      snackChange: null,
      staysMissed: false,
    });
  });

  it("치팅 칸에는 교체할 수 없다는 표시가 온다", async () => {
    await givenWeek();
    expect(mealOf(await view(), { date: SUN, slot: "lunch" })).toEqual({
      date: SUN,
      slot: "lunch",
      kind: "cheat",
      recipe: null,
      locked: "cheat_cell",
      // v2 A3 평가 (B2-13): 치팅 칸은 평가할 수 없다. 오늘(수)보다 뒤라 미래 끼니가 먼저 걸린다
      rating: null,
      ratingLock: "future_meal",
    });
  });

  it("앞 주 일요일에 저장된 메뉴는 월요일 후보에서 빠진다 (주 경계가 후보에도 쓰인다)", async () => {
    await givenWeek();
    expect(
      candidateNames(await view(), { date: MON, slot: "lunch" }),
    ).toContain("소고기 등심 + 밥");
    await givenWeek(
      { sun: ["cheat", BANANA_1, "소고기 등심 + 밥"] },
      { weekStart: LAST_WEEK },
    );
    expect(
      candidateNames(await view(), { date: MON, slot: "lunch" }),
    ).not.toContain("소고기 등심 + 밥");
  });

  it("화요일 점심을 교체해 저장한 뒤 다시 불러오면 후보도 바뀐 식단 기준으로 온다", async () => {
    await givenWeek();
    const target = { date: TUE, slot: "lunch" } as const;
    // 교체 전: 월요일 점심 후보에 등심이 있고, 화요일 점심 후보에 지금 메뉴(두부 김치찌개)는 없다.
    const before = await view();
    expect(candidateNames(before, { date: MON, slot: "lunch" })).toContain(
      "소고기 등심 + 밥",
    );

    await saveMealSwap(
      TEST_OWNER,
      { ...target, recipeId: await recipeId("lunch", "소고기 등심 + 밥") },
      test.db,
      at,
    );

    const after = await view();
    expect(await expectCandidatesMatchDomain(after)).toBe(20);
    // 화요일 점심이 등심이 됐으므로 월요일과 수요일 점심 후보에서 등심이 빠진다 (규칙 2).
    expect(candidateNames(after, { date: MON, slot: "lunch" })).not.toContain(
      "소고기 등심 + 밥",
    );
    expect(candidateNames(after, { date: WED, slot: "lunch" })).not.toContain(
      "소고기 등심 + 밥",
    );
    // 화요일 점심 후보에는 이제 두부 김치찌개가 있고 등심이 없다.
    expect(candidateNames(after, target)).toContain("두부 김치찌개 + 밥");
    expect(candidateNames(after, target)).not.toContain("소고기 등심 + 밥");
  });
});

describe("B-14 10·11번 (Q5 변경, N11): 기준을 맞추는 레시피가 없어도 해제된다", () => {
  const target = { date: WED, slot: "dinner" } as const;

  it("기준 단백질 200 g에서 외식인 수요일 저녁을 해제하면 거절되지 않고, 규칙 2·3을 지키는 것 가운데 가장 가까운 저녁이 들어간다", async () => {
    await saveSettings(TEST_OWNER, HIGH_PROTEIN, test.db);
    await givenWeek({ wed: ["제육볶음 + 밥", BANANA_2, "eat_out"] });

    const result = await releaseMealOut(TEST_OWNER, target, test.db, at);

    // 수요일 점심 제육(돼지), 화요일 저녁 닭가슴살, 목요일 저녁 대구 구이, 목요일 점심 차돌박이.
    // 규칙 2·3을 지키는 저녁: 연어 구이(55 g), 새우 + 두부, 소고기 등심(65 g).
    // 등심을 넣으면 700 + 340 + 755 = 1,795 kcal / 160 g으로 180 g에 가장 가깝다.
    expect(result).toMatchObject({
      ok: true,
      recipe: { name: "소고기 등심 + 밥", kcal: 755, proteinG: 65 },
      snackChange: null,
      verdict: {
        kcal: 1795,
        proteinG: 160,
        status: "missed",
        reasons: ["protein_low"],
      },
    });
    const after = await view();
    expect(menuOf(after)[`${WED} dinner`]).toBe("소고기 등심 + 밥");
    expect(verdictOn(after, WED).status).toBe("missed");
  });

  it("규칙 2·3을 지키는 레시피가 하나도 없을 때만 거절된다", async () => {
    await saveSettings(TEST_OWNER, HIGH_PROTEIN, test.db);
    await givenWeek({ wed: ["제육볶음 + 밥", BANANA_2, "eat_out"] });
    await test.db
      .update(recipes)
      .set({ isActive: false })
      .where(
        and(
          inArray(recipes.meal, ["dinner", "lunch_dinner"]),
          ne(recipes.name, "돼지 목살 구이 + 밥"),
        ),
      );

    expect(await releaseMealOut(TEST_OWNER, target, test.db, at)).toEqual({
      ok: false,
      reason: "no_recipe_fits",
    });
    expect(menuOf(await view())[`${WED} dinner`]).toBe("eat_out");
  });
});

describe("B-14 12번 (Q5 변경): 기준 벗어남인 날에도 B-12 11번의 후보를 적용할 수 있다", () => {
  it("기준 단백질 200 g: 화면용 후보에 넣어도 기준 벗어남인지가 함께 오고, 그 후보를 적용하면 저장된다", async () => {
    await saveSettings(TEST_OWNER, HIGH_PROTEIN, test.db);
    await givenWeek();
    const target = { date: WED, slot: "lunch" } as const;
    const offered = mealOf(await view(), target);
    if (offered.kind !== "recipe") throw new Error("레시피 칸");
    expect(verdictOn(await view(), WED)).toMatchObject({
      proteinG: 150,
      status: "missed",
    });
    const sirloin = offered.swapCandidates.find(
      (candidate) => candidate.recipe.name === "소고기 등심 + 밥",
    );
    expect(sirloin).toMatchObject({ staysMissed: true, snackChange: null });

    const result = await saveMealSwap(
      TEST_OWNER,
      { ...target, recipeId: sirloin?.recipe.id },
      test.db,
      at,
    );

    expect(result).toEqual({ ok: true, snackChange: null });
    const after = await view();
    expect(menuOf(after)[`${WED} lunch`]).toBe("소고기 등심 + 밥");
    expect(verdictOn(after, WED)).toMatchObject({
      proteinG: 165,
      status: "missed",
    });
  });

  it("벗어난 정도가 커져 후보에 없는 레시피는 2번대로 거절된다", async () => {
    await saveSettings(TEST_OWNER, HIGH_PROTEIN, test.db);
    await givenWeek({ wed: ["소고기 등심 + 밥", BANANA_2, "연어 구이 + 밥"] });
    const before = await view();

    for (const name of ["제육볶음 + 밥", "소고기 안심 + 밥"]) {
      // 소고기 안심은 월요일 점심이라 수요일과 이웃하지 않는다. 규칙 2가 아니라 벗어난 정도 때문에 빠진다.
      expect(
        await saveMealSwap(
          TEST_OWNER,
          { date: WED, slot: "lunch", recipeId: await recipeId("lunch", name) },
          test.db,
          at,
        ),
        name,
      ).toEqual({ ok: false, reason: "not_a_candidate" });
    }
    expect(await view()).toEqual(before);
  });
});
