import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ingredients, shoppingChecks, weeklyPlans } from "../db/schema.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { TEST_OWNER } from "../db/testing/test-owner.ts";
import type { PlanStatus } from "../domain/plan.ts";
import type { Weekday } from "../domain/settings.ts";
import type {
  ShoppingItemView,
  ShoppingListView,
} from "../domain/shopping-list-view.ts";
import { saveMealOut } from "./meal-change.ts";
import {
  getShoppingListViewForApp,
  saveShoppingCheck,
} from "./shopping-list.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";

// B-17 장보기 "집에 있음" 체크 저장. 메모리 DB(PGlite)에 마이그레이션과 시드를 적용한 뒤 검사한다.
// 날짜는 docs/tickets.md B-17에서 옮겨 적었다. 오늘은 2026-12-02(수)로 둔다.
// 저장은 saveShoppingCheck로 하고, 결과는 장보기 화면이 부르는 getShoppingListViewForApp(TEST_OWNER, B-16 10번)로 확인한다.

const TODAY = "2026-12-02";
const LAST_WEEK = "2026-11-23";
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";
/** 과거 주(2026-11-23 주)가 이번 주였던 날. */
const DAY_IN_LAST_WEEK = "2026-11-25";

const SNACK = "셰이크 2스쿱 + 바나나";
const DAY: DaySpec = ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"];

/** 목살은 월·화·수 점심, 숙주는 수요일 저녁 "차돌박이 숙주볶음 + 밥" 한 끼에만 들어 있다. */
const DAYS: Record<Weekday, DaySpec> = {
  mon: ["제육볶음 + 밥", SNACK, "연어 구이 + 밥"],
  tue: ["돼지 목살 구이 + 밥", SNACK, "연어 구이 + 밥"],
  wed: ["두부 김치찌개 + 밥", SNACK, "차돌박이 숙주볶음 + 밥"],
  thu: DAY,
  fri: DAY,
  sat: DAY,
  sun: ["cheat", SNACK, "연어 구이 + 밥"],
};

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});

beforeEach(async () => {
  // 식단을 지우면 그 식단의 체크도 함께 지워진다 (shopping_checks의 plan_id는 cascade).
  await restoreSeededState(test);
});

afterAll(async () => {
  await test.close();
});

async function insert(weekStart: string, status: PlanStatus = "confirmed") {
  await insertWeekPlan(test.db, { weekStart, status, days: DAYS });
}

async function ingredientId(name: string): Promise<number> {
  const [row] = await test.db
    .select({ id: ingredients.id })
    .from(ingredients)
    .where(eq(ingredients.name, name));
  if (row === undefined) throw new Error(`재료가 없다: ${name}`);
  return row.id;
}

async function save(
  weekStart: string,
  name: string,
  haveAtHome: boolean,
  today = TODAY,
) {
  return saveShoppingCheck(
    TEST_OWNER,
    { weekStart, ingredientId: await ingredientId(name), haveAtHome },
    test.db,
    { today },
  );
}

async function view(weekStart: string): Promise<ShoppingListView> {
  return getShoppingListViewForApp(TEST_OWNER, weekStart, test.db, {
    today: TODAY,
  });
}

function itemsOf(result: ShoppingListView): ShoppingItemView[] {
  if (result.list === null) throw new Error("목록이 나와야 한다");
  return result.list.categories.flatMap((group) => group.items);
}

function itemOf(result: ShoppingListView, name: string) {
  return itemsOf(result).find((item) => item.name === name);
}

/** 화면의 "살 목록": 체크 안 된 품목 (docs/design.md 3.2, 3.5). */
function toBuyNames(result: ShoppingListView): string[] {
  return itemsOf(result)
    .filter((item) => !item.haveAtHome)
    .map((item) => item.name);
}

/** 저장된 체크 줄 전부. 거절됐을 때 아무것도 바뀌지 않았는지 보는 데 쓴다. */
async function allChecks() {
  return test.db
    .select({
      planId: shoppingChecks.planId,
      ingredientId: shoppingChecks.ingredientId,
      haveAtHome: shoppingChecks.haveAtHome,
    })
    .from(shoppingChecks)
    .orderBy(shoppingChecks.planId, shoppingChecks.ingredientId);
}

describe("B-17 1·2번 [5장-5]: 체크하면 살 목록에서 빠지고, 해제하면 돌아온다", () => {
  it("목살을 체크하면 다시 불러왔을 때 '집에 있음'이고 살 목록에 없다", async () => {
    await insert(THIS_WEEK);
    expect(await save(THIS_WEEK, "목살", true)).toEqual({ ok: true });

    const result = await view(THIS_WEEK);
    expect(itemOf(result, "목살")?.haveAtHome).toBe(true);
    expect(toBuyNames(result)).not.toContain("목살");
  });

  it("체크를 해제하면 다시 불러왔을 때 목살이 살 목록에 돌아와 있다", async () => {
    await insert(THIS_WEEK);
    await save(THIS_WEEK, "목살", true);
    expect(await save(THIS_WEEK, "목살", false)).toEqual({ ok: true });

    const result = await view(THIS_WEEK);
    expect(itemOf(result, "목살")?.haveAtHome).toBe(false);
    expect(toBuyNames(result)).toContain("목살");
  });

  it("같은 값으로 다시 저장해도 ok이고 줄은 하나다", async () => {
    await insert(THIS_WEEK);
    await save(THIS_WEEK, "목살", true);
    expect(await save(THIS_WEEK, "목살", true)).toEqual({ ok: true });
    expect(await allChecks()).toHaveLength(1);
    expect(itemOf(await view(THIS_WEEK), "목살")?.haveAtHome).toBe(true);
  });
});

describe("B-17 3번: 체크는 주마다 따로다", () => {
  it("2026-11-30 주에서 체크한 목살은 2026-12-07 주에서 체크돼 있지 않다", async () => {
    await insert(THIS_WEEK);
    await insert(NEXT_WEEK);
    await save(THIS_WEEK, "목살", true);

    expect(itemOf(await view(THIS_WEEK), "목살")?.haveAtHome).toBe(true);
    expect(itemOf(await view(NEXT_WEEK), "목살")?.haveAtHome).toBe(false);
  });
});

describe("B-17 4번: 상시 재고 품목도 같은 방식으로 저장된다", () => {
  it("김치(분량 없음)와 단백질 파우더(스쿱)를 체크·해제할 수 있다", async () => {
    await insert(THIS_WEEK);
    expect(await save(THIS_WEEK, "김치", true)).toEqual({ ok: true });
    expect(await save(THIS_WEEK, "단백질 파우더", true)).toEqual({ ok: true });

    let result = await view(THIS_WEEK);
    expect(itemOf(result, "김치")).toMatchObject({
      kind: "stock_check",
      haveAtHome: true,
    });
    expect(itemOf(result, "단백질 파우더")).toMatchObject({
      kind: "stock_check",
      haveAtHome: true,
    });

    await save(THIS_WEEK, "김치", false);
    result = await view(THIS_WEEK);
    expect(itemOf(result, "김치")?.haveAtHome).toBe(false);
  });

  it("식단에 쓰이지 않은 상시 재고 품목(올리브유)도 체크된다", async () => {
    await insert(THIS_WEEK);
    expect(await save(THIS_WEEK, "올리브유", true)).toEqual({ ok: true });
    expect(itemOf(await view(THIS_WEEK), "올리브유")).toMatchObject({
      usages: [],
      haveAtHome: true,
    });
  });
});

describe("B-17 5번: 체크한 재료가 외식 표시로 식단에서 사라짐", () => {
  it("숙주를 체크한 뒤 수요일 저녁을 외식으로 바꾸면 숙주 품목이 없고 오류도 나지 않는다", async () => {
    await insert(THIS_WEEK);
    await save(THIS_WEEK, "숙주", true);
    expect(itemOf(await view(THIS_WEEK), "숙주")?.haveAtHome).toBe(true);

    expect(
      await saveMealOut(
        TEST_OWNER,
        { date: "2026-12-02", slot: "dinner", kind: "eat_out" },
        test.db,
        { today: TODAY },
      ),
    ).toEqual({ ok: true });

    const result = await view(THIS_WEEK);
    expect(itemOf(result, "숙주")).toBeUndefined();
    expect(itemOf(result, "목살")).toBeDefined();
  });

  it("목록에 지금 없는 재료여도 체크와 해제는 저장된다 (오류가 아니다)", async () => {
    await insert(THIS_WEEK);
    await saveMealOut(
      TEST_OWNER,
      { date: "2026-12-02", slot: "dinner", kind: "eat_out" },
      test.db,
      { today: TODAY },
    );
    expect(await save(THIS_WEEK, "숙주", true)).toEqual({ ok: true });
    expect(await save(THIS_WEEK, "숙주", false)).toEqual({ ok: true });
    expect(itemOf(await view(THIS_WEEK), "숙주")).toBeUndefined();
  });
});

describe("B-17 6번 (L4): 과거 주는 저장을 거절한다", () => {
  it("과거 주의 체크·해제는 past_week로 거절되고 저장돼 있던 체크는 그대로다", async () => {
    await insert(LAST_WEEK);
    // 그 주가 이번 주였을 때 목살을 체크해 둠
    expect(await save(LAST_WEEK, "목살", true, DAY_IN_LAST_WEEK)).toEqual({
      ok: true,
    });
    const before = await allChecks();

    expect(await save(LAST_WEEK, "목살", false)).toEqual({
      ok: false,
      reason: "past_week",
    });
    expect(await save(LAST_WEEK, "연어", true)).toEqual({
      ok: false,
      reason: "past_week",
    });
    expect(await allChecks()).toEqual(before);
  });

  it("이번 주(이번 주 안의 지난 날이 있어도)와 미래 주에서는 저장된다", async () => {
    await insert(THIS_WEEK);
    await insert(NEXT_WEEK);
    expect(await save(THIS_WEEK, "목살", true)).toEqual({ ok: true });
    expect(await save(NEXT_WEEK, "목살", true)).toEqual({ ok: true });
    // 일요일(그 주의 마지막 날)도 이번 주다
    expect(await save(THIS_WEEK, "연어", true, "2026-12-06")).toEqual({
      ok: true,
    });
  });

  it("과거 주 판단은 식단을 찾기 전이다: 확정된 식단이 없는 과거 주도 past_week다", async () => {
    expect(await save(LAST_WEEK, "목살", true)).toEqual({
      ok: false,
      reason: "past_week",
    });
  });
});

describe("B-17 8번 (L4): 과거 주 목록에 저장해 둔 체크가 함께 온다", () => {
  it("그 주가 이번 주였을 때 체크한 목살은 과거 주가 된 뒤 불러와도 '집에 있음'이고 과거 주 값이 온다", async () => {
    await insert(LAST_WEEK);
    await save(LAST_WEEK, "목살", true, DAY_IN_LAST_WEEK);

    const result = await view(LAST_WEEK);
    expect(result.period).toBe("past");
    expect(itemOf(result, "목살")).toMatchObject({
      neededAmount: 510,
      haveAtHome: true,
    });
  });
});

describe("saveShoppingCheck: 그 밖의 거절", () => {
  it("확정된 식단이 없는 주(식단 없음, 초안뿐)는 no_confirmed_plan이고 아무것도 저장하지 않는다", async () => {
    expect(await save(THIS_WEEK, "목살", true)).toEqual({
      ok: false,
      reason: "no_confirmed_plan",
    });
    await insert(NEXT_WEEK, "draft");
    expect(await save(NEXT_WEEK, "목살", true)).toEqual({
      ok: false,
      reason: "no_confirmed_plan",
    });
    expect(await allChecks()).toEqual([]);
  });

  it("없는 재료 id는 unknown_ingredient다", async () => {
    await insert(THIS_WEEK);
    expect(
      await saveShoppingCheck(
        TEST_OWNER,
        { weekStart: THIS_WEEK, ingredientId: 999_999, haveAtHome: true },
        test.db,
        { today: TODAY },
      ),
    ).toEqual({ ok: false, reason: "unknown_ingredient" });
    expect(await allChecks()).toEqual([]);
  });

  it("모양이 틀린 입력은 invalid_input이다", async () => {
    await insert(THIS_WEEK);
    const pork = await ingredientId("목살");
    const bad: unknown[] = [
      null,
      "목살",
      { weekStart: "2026-12-02", ingredientId: pork, haveAtHome: true }, // 월요일 아님
      { weekStart: "2026-13-01", ingredientId: pork, haveAtHome: true },
      { weekStart: THIS_WEEK, ingredientId: "3", haveAtHome: true },
      { weekStart: THIS_WEEK, ingredientId: 1.5, haveAtHome: true },
      { weekStart: THIS_WEEK, ingredientId: 0, haveAtHome: true },
      { weekStart: THIS_WEEK, ingredientId: pork, haveAtHome: "true" },
      { weekStart: THIS_WEEK, ingredientId: pork },
    ];
    for (const input of bad) {
      expect(
        await saveShoppingCheck(TEST_OWNER, input, test.db, { today: TODAY }),
        JSON.stringify(input),
      ).toEqual({ ok: false, reason: "invalid_input" });
    }
    expect(await allChecks()).toEqual([]);
  });

  it("다른 주의 체크 줄은 건드리지 않는다", async () => {
    await insert(THIS_WEEK);
    await insert(NEXT_WEEK);
    await save(THIS_WEEK, "목살", true);
    await save(NEXT_WEEK, "목살", false);

    const [thisPlan] = await test.db
      .select({ id: weeklyPlans.id })
      .from(weeklyPlans)
      .where(eq(weeklyPlans.weekStart, THIS_WEEK));
    const rows = await test.db
      .select({ haveAtHome: shoppingChecks.haveAtHome })
      .from(shoppingChecks)
      .where(
        and(
          eq(shoppingChecks.planId, thisPlan?.id ?? -1),
          eq(shoppingChecks.ingredientId, await ingredientId("목살")),
        ),
      );
    expect(rows).toEqual([{ haveAtHome: true }]);
  });
});
