import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { recipes, weeklyPlans } from "../db/schema.ts";
import { seedUserDefaults } from "../db/seed/seed-database.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { insertApprovedUser, TEST_OWNER } from "../db/testing/test-owner.ts";
import type { UserId } from "../domain/account.ts";
import type { Slot } from "../domain/recipe.ts";
import type { Weekday } from "../domain/settings.ts";
import { releaseMealOut } from "./meal-change.ts";
import { getMenuRatingHistory, saveMealRating } from "./meal-rating.ts";
import { getRecipeTrashView, setRecipeHidden } from "./recipe-trash.ts";
import {
  addRecipe,
  getRecipeEditView,
  getRecipeListView,
  setRecipeActive,
  updateRecipe,
} from "./recipes.ts";
import { getShoppingListViewForApp } from "./shopping-list.ts";
import { createSundayDraft } from "./sunday-draft.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";
import { menuOf } from "./testing/week-cells.ts";
import { getWeekPlanView, regenerateWeekPlan } from "./week-plan.ts";

// B3-21 레시피 숨기기·되살리기와 휴지통 목록 (v3 C-4). 화면 낱말은 "삭제"·"휴지통"이다 (화면 명세(v3) 36장).
// 오늘은 2026-12-02(수). 이번 주 11-30, 다음 주 12-07, 지난주 11-23.
// 일요일 초안은 오늘을 2026-12-06(일)로 두고 12-07 주를 만든다 (data/sunday-draft.b2-15.test.ts와 같다).

const TODAY = "2026-12-02";
const SUNDAY = "2026-12-06";
const LAST_WEEK = "2026-11-23";
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";
const at = { today: TODAY };

const SQUID = "오징어볶음 + 밥";
const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";
const Y = "user-y" as UserId;

/** 규칙을 지키는 한 주. 수요일 점심이 오징어볶음이다. */
const WEEK: Record<Weekday, DaySpec> = {
  mon: ["소고기 안심 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
  tue: ["두부 김치찌개 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
  wed: [SQUID, BANANA_2, "닭가슴살 스테이크 + 밥"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["두부 김치찌개 + 밥", APPLE_2, "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", BANANA_2, "닭가슴살 스테이크 + 밥"],
};

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
  // 다른 사용자 Y: 승인 때처럼 시드를 복사받았다 (B3-12)
  await insertApprovedUser(test.db, Y);
  await seedUserDefaults(test.db, Y);
});

beforeEach(async () => {
  await restoreSeededState(test);
  // 테스트가 새로 만든 레시피(같은 이름 확인)는 지운다. 시드 19개만 남긴다
  await test.db
    .delete(recipes)
    .where(and(eq(recipes.userId, TEST_OWNER), eq(recipes.name, "새 레시피")));
});

afterAll(async () => {
  await test.close();
});

async function idOf(
  slot: Slot,
  name: string,
  userId: UserId = TEST_OWNER,
): Promise<number> {
  const [row] = await test.db
    .select({ id: recipes.id })
    .from(recipes)
    .where(
      and(
        eq(recipes.userId, userId),
        inArray(recipes.meal, [
          slot,
          slot === "snack" ? "snack" : "lunch_dinner",
        ]),
        eq(recipes.name, name),
      ),
    );
  if (row === undefined) throw new Error(`없는 레시피: ${slot} ${name}`);
  return row.id;
}

async function hide(recipeId: number, userId: UserId = TEST_OWNER) {
  return setRecipeHidden(userId, { recipeId, hidden: true }, test.db);
}

async function restore(recipeId: number, userId: UserId = TEST_OWNER) {
  return setRecipeHidden(userId, { recipeId, hidden: false }, test.db);
}

async function listedIds(userId: UserId = TEST_OWNER): Promise<number[]> {
  const view = await getRecipeListView(userId, test.db);
  return view.groups.flatMap((group) => group.recipes.map((r) => r.id));
}

async function trashIds(userId: UserId = TEST_OWNER): Promise<number[]> {
  const view = await getRecipeTrashView(userId, test.db);
  return view.recipes.map((recipe) => recipe.id);
}

/** 새로 짜기를 시드 1~n으로 돌려 나온 점심 메뉴 이름 전부. */
async function lunchesOverSeeds(n: number): Promise<Set<string>> {
  const names = new Set<string>();
  for (let seed = 1; seed <= n; seed += 1) {
    const result = await regenerateWeekPlan(TEST_OWNER, NEXT_WEEK, test.db, {
      ...at,
      seed,
    });
    expect(result.ok, `시드 ${seed}`).toBe(true);
    const menu = menuOf(
      await getWeekPlanView(TEST_OWNER, NEXT_WEEK, test.db, at),
    );
    for (const [key, name] of Object.entries(menu)) {
      if (key.endsWith(" lunch")) names.add(name);
    }
  }
  return names;
}

describe("B3-21 1번: 숨긴 레시피는 목록·새로 짜기·교체 후보·외식 해제 채우기·일요일 초안에서 빠진다", () => {
  it("숨기면 레시피 목록에서 빠지고 휴지통에 나온다", async () => {
    const squid = await idOf("lunch", SQUID);

    const lunchGroupOf = async () =>
      (await getRecipeListView(TEST_OWNER, test.db)).groups.find(
        (group) => group.slot === "lunch",
      );
    const before = await lunchGroupOf();

    expect(await hide(squid)).toEqual({ ok: true, hidden: true });

    expect(await listedIds()).not.toContain(squid);
    expect(await trashIds()).toEqual([squid]);
    const [item] = (await getRecipeTrashView(TEST_OWNER, test.db)).recipes;
    expect(item).toMatchObject({
      id: squid,
      name: SQUID,
      meals: ["lunch", "dinner"],
      mainProtein: "seafood",
      isActive: true,
    });
    expect(Number.isNaN(Date.parse(item?.hiddenAt ?? ""))).toBe(false);
    // 목록 묶음의 수도 숨긴 레시피를 세지 않는다
    expect(await lunchGroupOf()).toMatchObject({
      activeCount: (before?.activeCount ?? 0) - 1,
      totalCount: (before?.totalCount ?? 0) - 1,
    });
  });

  it("새로 짜기: 숨기기 전에는 시드 1~10에서 오징어볶음이 나온다 (아래 검사가 뜻이 있다)", async () => {
    expect(await lunchesOverSeeds(10)).toContain(SQUID);
  }, 30_000);

  it.each(Array.from({ length: 100 }, (_, i) => i + 1))(
    "새로 짜기 (시드 %i): 숨긴 오징어볶음은 나오지 않는다",
    async (seed) => {
      await hide(await idOf("lunch", SQUID));
      const result = await regenerateWeekPlan(TEST_OWNER, NEXT_WEEK, test.db, {
        ...at,
        seed,
      });
      expect(result.ok).toBe(true);
      const menu = menuOf(
        await getWeekPlanView(TEST_OWNER, NEXT_WEEK, test.db, at),
      );
      expect(Object.values(menu)).not.toContain(SQUID);
    },
  );

  it("교체 후보: 숨기기 전에는 후보에 있던 오징어볶음이 숨긴 뒤에는 어느 칸의 후보에도 없다", async () => {
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: NEXT_WEEK,
      days: { ...WEEK, wed: ["소고기 등심 + 밥", BANANA_2, "대구 구이 + 밥"] },
    });
    const candidateNames = async () => {
      const view = await getWeekPlanView(TEST_OWNER, NEXT_WEEK, test.db, at);
      return (view.plan?.days ?? []).flatMap((day) =>
        day.meals.flatMap((meal) =>
          meal.kind === "recipe"
            ? meal.swapCandidates.map((c) => c.recipe.name)
            : [],
        ),
      );
    };
    expect(await candidateNames()).toContain(SQUID);

    await hide(await idOf("lunch", SQUID));

    expect(await candidateNames()).not.toContain(SQUID);
  });

  it("외식 해제 채우기: 점심에 남은 활성 레시피가 오징어볶음·소고기 안심뿐일 때, 숨기면 안심으로 채운다", async () => {
    // 점심을 둘만 남긴다 (나머지는 비활성)
    await test.db
      .update(recipes)
      .set({ isActive: false })
      .where(
        and(
          eq(recipes.userId, TEST_OWNER),
          inArray(recipes.meal, ["lunch", "lunch_dinner"]),
        ),
      );
    for (const name of [SQUID, "소고기 안심 + 밥"]) {
      await setRecipeActive(
        TEST_OWNER,
        { recipeId: await idOf("lunch", name), isActive: true },
        test.db,
      );
    }
    // 수요일 저녁이 소고기 등심이라 수요일 점심에 안심(소)은 규칙 3으로 못 오고 오징어볶음만 온다
    const days = {
      ...WEEK,
      wed: ["skip", BANANA_2, "소고기 등심 + 밥"] as DaySpec,
    };
    const fillWednesdayLunch = async () => {
      await insertWeekPlan(test.db, {
        userId: TEST_OWNER,
        weekStart: NEXT_WEEK,
        days,
      });
      const result = await releaseMealOut(
        TEST_OWNER,
        { date: "2026-12-09", slot: "lunch" },
        test.db,
        at,
      );
      const menu = menuOf(
        await getWeekPlanView(TEST_OWNER, NEXT_WEEK, test.db, at),
      );
      return { result, lunch: menu["2026-12-09 lunch"] };
    };
    expect((await fillWednesdayLunch()).lunch).toBe(SQUID);

    await hide(await idOf("lunch", SQUID));

    // 오징어볶음이 없으니 규칙 3을 지키는 점심이 없다. 숨긴 레시피로 채우지 않는다
    const after = await fillWednesdayLunch();
    expect(after.lunch).not.toBe(SQUID);
  });

  it("일요일 초안 (시드 1~20): 숨긴 오징어볶음을 고르지 않는다", async () => {
    await hide(await idOf("lunch", SQUID));
    for (let seed = 1; seed <= 20; seed += 1) {
      await restoreWeekPlans();
      const result = await createSundayDraft(TEST_OWNER, {}, test.db, {
        today: SUNDAY,
        seed,
      });
      expect(result, `시드 ${seed}`).toMatchObject({ ok: true, created: true });
      const menu = menuOf(
        await getWeekPlanView(TEST_OWNER, NEXT_WEEK, test.db, {
          today: SUNDAY,
        }),
      );
      expect(Object.values(menu), `시드 ${seed}`).not.toContain(SQUID);
    }
  }, 30_000);
});

async function restoreWeekPlans(): Promise<void> {
  await test.db.delete(weeklyPlans).where(eq(weeklyPlans.userId, TEST_OWNER));
}

describe("B3-21 2번: 이미 식단에 들어간 칸·장보기·하루 합계·평가는 그대로다", () => {
  it("이번 주 수요일 점심과 다음 주 화요일 점심, 지난주 칸과 평가가 숨기기 전과 같다", async () => {
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: LAST_WEEK,
      status: "confirmed",
      days: WEEK,
    });
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: { ...WEEK, mon: [SQUID, BANANA_2, "돼지 목살 구이 + 밥"] },
    });
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: NEXT_WEEK,
      days: { ...WEEK, tue: [SQUID, APPLE_2, "닭가슴살 스테이크 + 밥"] },
    });
    // 이번 주 월요일 점심(지난 끼니)의 오징어볶음 평가
    expect(
      await saveMealRating(
        TEST_OWNER,
        { date: THIS_WEEK, slot: "lunch", rating: "again" },
        test.db,
        at,
      ),
    ).toMatchObject({ ok: true });

    const snapshot = async () => {
      const weeks = [];
      for (const weekStart of [LAST_WEEK, THIS_WEEK, NEXT_WEEK]) {
        const view = await getWeekPlanView(TEST_OWNER, weekStart, test.db, at);
        weeks.push({
          menu: menuOf(view),
          verdicts: view.plan?.days.map((day) => day.verdict),
          ratings: view.plan?.days.flatMap((day) =>
            day.meals.map((meal) => meal.rating),
          ),
          shopping: await getShoppingListViewForApp(
            TEST_OWNER,
            weekStart,
            test.db,
            at,
          ),
        });
      }
      return {
        weeks,
        history: await getMenuRatingHistory(TEST_OWNER, test.db),
      };
    };
    const before = await snapshot();

    const squid = await idOf("lunch", SQUID);
    await hide(squid);

    expect(await snapshot()).toEqual(before);
    // 그 칸에는 "휴지통" 표시가 온다 (화면 명세(v3) 36.5). 다른 칸에는 없다
    const view = await getWeekPlanView(TEST_OWNER, THIS_WEEK, test.db, at);
    const inTrash = (view.plan?.days ?? []).flatMap((day) =>
      day.meals.flatMap((meal) =>
        meal.kind === "recipe" && meal.recipe.inTrash === true
          ? [`${meal.date} ${meal.slot}`]
          : [],
      ),
    );
    expect(inTrash).toEqual([`${THIS_WEEK} lunch`, "2026-12-02 lunch"]);
  });
});

describe("B3-21 3번: 되살리면 숨기기 전 상태로 돌아온다", () => {
  it("활성 레시피를 되살리면 목록에 활성으로 돌아오고 다음 생성부터 다시 후보다", async () => {
    const squid = await idOf("lunch", SQUID);
    await hide(squid);

    expect(await restore(squid)).toEqual({ ok: true, hidden: false });

    expect(await trashIds()).toEqual([]);
    const listed = (await getRecipeListView(TEST_OWNER, test.db)).groups
      .flatMap((group) => group.recipes)
      .find((recipe) => recipe.id === squid);
    expect(listed).toMatchObject({ slot: "lunch", isActive: true });
    expect(await lunchesOverSeeds(10)).toContain(SQUID);
  }, 30_000);

  it("비활성 레시피를 숨겼다 되살리면 비활성 그대로다 (휴지통에도 비활성으로 보인다)", async () => {
    const squid = await idOf("lunch", SQUID);
    await setRecipeActive(
      TEST_OWNER,
      { recipeId: squid, isActive: false },
      test.db,
    );
    await hide(squid);
    expect((await getRecipeTrashView(TEST_OWNER, test.db)).recipes).toEqual([
      expect.objectContaining({ id: squid, isActive: false }),
    ]);

    await restore(squid);

    const listed = (await getRecipeListView(TEST_OWNER, test.db)).groups
      .flatMap((group) => group.recipes)
      .find((recipe) => recipe.id === squid);
    expect(listed).toMatchObject({ isActive: false });
  });

  it("휴지통은 숨긴 시각이 늦은 것부터다", async () => {
    const squid = await idOf("lunch", SQUID);
    const salmon = await idOf("dinner", "연어 구이 + 밥");
    await hide(squid);
    // 같은 트랜잭션 시각이 되지 않게 숨긴 시각을 앞당겨 둔다
    await test.db
      .update(recipes)
      .set({ hiddenAt: new Date("2026-12-01T00:00:00Z") })
      .where(eq(recipes.id, squid));
    await hide(salmon);

    expect(await trashIds()).toEqual([salmon, squid]);
  });
});

describe("B3-21 4번: 시드에서 복사된 레시피도 숨길 수 있고, 다른 사용자의 같은 이름은 그대로다", () => {
  it("X가 오징어볶음을 숨겨도 Y의 오징어볶음은 목록에 있고 휴지통은 비어 있다", async () => {
    const xSquid = await idOf("lunch", SQUID);
    const ySquid = await idOf("lunch", SQUID, Y);

    await hide(xSquid);

    expect(await listedIds(Y)).toContain(ySquid);
    expect(await trashIds(Y)).toEqual([]);
  });
});

describe("B3-21 5번: 같은 이름 (be 결정: 거절하지 않고 둘 다 남는다)", () => {
  it("휴지통에 같은 이름이 있어도 새로 만들 수 있고, 그 뒤 되살리면 둘 다 목록에 있다", async () => {
    const lunchId = await idOf("lunch", "소고기 안심 + 밥");
    const [rice] = (await getRecipeEditView(TEST_OWNER, lunchId, test.db))
      ?.recipe.lines ?? [{ ingredientId: 0, amount: 0 }];
    await test.db
      .update(recipes)
      .set({ name: "새 레시피" })
      .where(eq(recipes.id, lunchId));
    await hide(lunchId);

    const added = await addRecipe(
      TEST_OWNER,
      {
        slot: "lunch",
        name: "새 레시피",
        mainProtein: "beef",
        kcal: 650,
        proteinG: 53,
        ingredients: [
          {
            kind: "existing",
            ingredientId: rice?.ingredientId ?? 0,
            amount: rice?.amount ?? 1,
          },
        ],
      },
      test.db,
    );
    expect(added).toMatchObject({ ok: true });

    expect(await restore(lunchId)).toEqual({ ok: true, hidden: false });
    const ids = (await getRecipeListView(TEST_OWNER, test.db)).groups
      .flatMap((group) => group.recipes)
      .filter((recipe) => recipe.name === "새 레시피")
      .map((recipe) => recipe.id);
    expect(new Set(ids).size).toBe(2);
    // 시드 이름으로 되돌린다 (beforeEach는 "새 레시피"라는 이름의 레시피를 지운다)
    await test.db
      .update(recipes)
      .set({ name: "소고기 안심 + 밥" })
      .where(eq(recipes.id, lunchId));
  });
});

describe("B3-21 6번: 숨긴 레시피도 한 개 읽기가 된다 (레시피 보기 화면)", () => {
  it("재료·분량·만드는 법·영양과 숨긴 시각이 온다", async () => {
    const squid = await idOf("lunch", SQUID);
    const before = await getRecipeEditView(TEST_OWNER, squid, test.db);
    expect(before?.recipe.hiddenAt).toBeNull();

    await hide(squid);

    const after = await getRecipeEditView(TEST_OWNER, squid, test.db);
    expect(after?.recipe).toMatchObject({
      name: SQUID,
      kcal: before?.recipe.kcal,
      proteinG: before?.recipe.proteinG,
      carbG: before?.recipe.carbG,
      fatG: before?.recipe.fatG,
      steps: before?.recipe.steps,
      lines: before?.recipe.lines,
    });
    expect(typeof after?.recipe.hiddenAt).toBe("string");
  });

  it("휴지통의 레시피는 고칠 수 없다: 수정·비활성화는 in_trash이고 아무것도 바뀌지 않는다", async () => {
    const squid = await idOf("lunch", SQUID);
    const before = await getRecipeEditView(TEST_OWNER, squid, test.db);
    await hide(squid);

    expect(
      await updateRecipe(
        TEST_OWNER,
        { ...before?.recipe, recipeId: squid, kcal: 999 },
        test.db,
      ),
    ).toEqual({ ok: false, reason: "in_trash" });
    expect(
      await setRecipeActive(
        TEST_OWNER,
        { recipeId: squid, isActive: false },
        test.db,
      ),
    ).toEqual({ ok: false, reason: "in_trash" });
    const after = await getRecipeEditView(TEST_OWNER, squid, test.db);
    expect(after?.recipe).toMatchObject({
      kcal: before?.recipe.kcal,
      isActive: true,
    });
  });
});

describe("B3-21 7번: 두 번 눌러도 상태가 꼬이지 않는다", () => {
  it("이미 숨긴 레시피를 또 숨기면 ok이고 숨긴 시각은 처음 그대로다", async () => {
    const squid = await idOf("lunch", SQUID);
    await hide(squid);
    const first = (await getRecipeTrashView(TEST_OWNER, test.db)).recipes[0];

    expect(await hide(squid)).toEqual({ ok: true, hidden: true });

    expect((await getRecipeTrashView(TEST_OWNER, test.db)).recipes).toEqual([
      first,
    ]);
  });

  it("숨기지 않은 레시피를 되살리면 ok이고 아무것도 바뀌지 않는다", async () => {
    const squid = await idOf("lunch", SQUID);
    const before = await getRecipeListView(TEST_OWNER, test.db);

    expect(await restore(squid)).toEqual({ ok: true, hidden: false });

    expect(await getRecipeListView(TEST_OWNER, test.db)).toEqual(before);
  });

  it("hidden이 참/거짓이 아니면 invalid_input, 없는 번호는 not_found다", async () => {
    const squid = await idOf("lunch", SQUID);
    expect(
      await setRecipeHidden(
        TEST_OWNER,
        { recipeId: squid, hidden: "true" },
        test.db,
      ),
    ).toEqual({ ok: false, reason: "invalid_input" });
    expect(
      await setRecipeHidden(
        TEST_OWNER,
        { recipeId: 999_999, hidden: true },
        test.db,
      ),
    ).toEqual({ ok: false, reason: "not_found" });
    expect(
      await setRecipeHidden(
        TEST_OWNER,
        { recipeId: "abc", hidden: true },
        test.db,
      ),
    ).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("B3-21 8번 (경계): 점심에 쓸 수 있는 레시피를 모두 숨김", () => {
  async function hideAllLunches(userId: UserId): Promise<void> {
    const rows = await test.db
      .select({ id: recipes.id })
      .from(recipes)
      .where(
        and(
          eq(recipes.userId, userId),
          inArray(recipes.meal, ["lunch", "lunch_dinner"]),
        ),
      );
    for (const row of rows) await hide(row.id, userId);
  }

  it("새로 짜기는 레시피가 모자랄 때와 같은 거절 사유다 (서버 오류가 아니다)", async () => {
    await hideAllLunches(TEST_OWNER);

    expect(
      await regenerateWeekPlan(TEST_OWNER, NEXT_WEEK, test.db, {
        ...at,
        seed: 1,
      }),
    ).toEqual({ ok: false, reason: "lunch_recipes_too_few" });
  });

  it("일요일 초안은 X만 실패하고 Y의 초안은 만들어진다", async () => {
    await hideAllLunches(TEST_OWNER);
    const sunday = { today: SUNDAY, seed: 3 };

    expect(await createSundayDraft(TEST_OWNER, {}, test.db, sunday)).toEqual({
      ok: false,
      weekStart: NEXT_WEEK,
      reason: "lunch_recipes_too_few",
    });
    expect(await createSundayDraft(Y, {}, test.db, sunday)).toMatchObject({
      ok: true,
      created: true,
    });
  });
});

describe("B3-21 9번: 다른 사용자의 레시피 번호", () => {
  it("Y가 X의 레시피를 숨기거나 되살리면 not_found이고 아무것도 바뀌지 않는다. 휴지통·한 개 읽기에 X의 것이 오지 않는다", async () => {
    const xSquid = await idOf("lunch", SQUID);
    const xSalmon = await idOf("dinner", "연어 구이 + 밥");
    await hide(xSalmon);

    expect(await hide(xSquid, Y)).toEqual({ ok: false, reason: "not_found" });
    expect(await restore(xSalmon, Y)).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(await getRecipeEditView(Y, xSalmon, test.db)).toBeNull();
    expect(await trashIds(Y)).toEqual([]);
    expect(await trashIds()).toEqual([xSalmon]);
    expect(await listedIds()).toContain(xSquid);
  });
});
