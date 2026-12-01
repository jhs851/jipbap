import { eq } from "drizzle-orm";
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
import { getShoppingListViewForApp } from "./shopping-list.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";

// 장보기 화면이 부르는 읽기 함수 (B-16. B-17 7번이 옮겨 옴). 메모리 DB(PGlite)에 마이그레이션과 시드를 적용한 뒤 검사한다.
// 날짜는 docs/tickets.md B-17에서 옮겨 적었다. 오늘은 2026-12-02(수)로 둔다.
// "집에 있음" 체크를 저장하는 함수는 B-17에서 생긴다. 여기서는 테스트가 체크 줄을 직접 넣는다.

const TODAY = "2026-12-02";
const LAST_WEEK = "2026-11-23";
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";

const SNACK = "셰이크 2스쿱 + 바나나";
const DAY: DaySpec = ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"];

/** 월 점심 제육볶음, 화 점심 돼지 목살 구이, 수 점심 두부 김치찌개 (B-15 1번, B-16 7번). */
const DAYS: Record<Weekday, DaySpec> = {
  mon: ["제육볶음 + 밥", SNACK, "연어 구이 + 밥"],
  tue: ["돼지 목살 구이 + 밥", SNACK, "연어 구이 + 밥"],
  wed: ["두부 김치찌개 + 밥", SNACK, "연어 구이 + 밥"],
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

/** B-17의 저장 함수가 생기기 전이라 체크 줄을 직접 넣는다. */
async function check(weekStart: string, name: string, haveAtHome = true) {
  const [plan] = await test.db
    .select({ id: weeklyPlans.id })
    .from(weeklyPlans)
    .where(eq(weeklyPlans.weekStart, weekStart));
  if (plan === undefined) throw new Error(`식단이 없다: ${weekStart}`);
  await test.db.insert(shoppingChecks).values({
    planId: plan.id,
    ingredientId: await ingredientId(name),
    haveAtHome,
  });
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

describe("getShoppingListViewForApp: 한 주의 장보기 목록", () => {
  it("확정된 식단이면 합산, 구매량, 쿠팡 링크, 합산 내역이 DB의 값으로 온다", async () => {
    await insert(THIS_WEEK);
    const result = await view(THIS_WEEK);

    expect(result).toMatchObject({
      weekStart: THIS_WEEK,
      today: TODAY,
      period: "current",
      weeksFromToday: 0,
    });
    expect(result.list?.categories.map((group) => group.category)).toEqual([
      "protein",
      "carb",
      "veg_seasoning",
    ]);

    const pork = itemOf(result, "목살");
    expect(pork).toMatchObject({
      kind: "quantity",
      unit: "g",
      neededAmount: 510,
      purchase: { amount: 510, packs: null },
      haveAtHome: false,
    });
    // 검색어 뒤의 무게는 판매 단계다 (B2-25, domain/coupang-weight.ts).
    expect(new URL(pork?.coupangUrl ?? "").searchParams.get("q")).toBe(
      "돼지 목살 구이용 500g",
    );
    expect(
      pork?.usages.map((usage) => [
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

    // 두부: 김치찌개 1모 + 연어 구이 반 모 × 7 = 4.5모 → 5모
    expect(itemOf(result, "두부")).toMatchObject({
      neededAmount: 4.5,
      purchase: { amount: 5, packs: null },
    });
    // 계란: 안심 3끼 + 연어 7끼 = 10개 → 10구 1판
    expect(itemOf(result, "계란")).toMatchObject({
      neededAmount: 10,
      purchase: { amount: 10, packs: [{ size: 10, count: 1 }] },
    });
    // 현미밥: 점심 6끼 + 저녁 7끼
    expect(itemOf(result, "현미밥")).toMatchObject({
      purchase: { amount: 13, packs: null },
    });
    expect(
      new URL(itemOf(result, "현미밥")?.coupangUrl ?? "").searchParams.get("q"),
    ).toBe("즉석 현미밥");

    // 상시 재고 6개는 "재고 확인"이다
    const staples = itemsOf(result).filter(
      (item) => item.kind === "stock_check",
    );
    expect(staples.map((item) => item.name).sort()).toEqual(
      [
        "김치",
        "다진마늘",
        "단백질 파우더",
        "고추장",
        "올리브유",
        "소금·후추",
      ].sort(),
    );
  });

  it("식단이 없거나 초안뿐인 주는 오류가 아니라 list가 null이다", async () => {
    expect(await view(NEXT_WEEK)).toEqual({
      weekStart: NEXT_WEEK,
      today: TODAY,
      period: "future",
      weeksFromToday: 1,
      list: null,
    });
    await insert(NEXT_WEEK, "draft");
    expect((await view(NEXT_WEEK)).list).toBeNull();
  });

  it("월요일이 아닌 날짜나 날짜가 아닌 값이면 넘긴 쪽의 실수라 오류를 던진다", async () => {
    await expect(view("2026-12-02")).rejects.toThrow();
    await expect(view("not-a-date")).rejects.toThrow();
  });
});

describe("getShoppingListViewForApp: 저장된 '집에 있음' 체크를 읽는다 (B-17 1~5번이 쓸 읽기)", () => {
  it("체크된 품목은 haveAtHome이 참이고 제자리에 그대로 있다. 해제(false)로 저장된 줄은 체크 안 됨이다", async () => {
    await insert(THIS_WEEK);
    await check(THIS_WEEK, "목살");
    await check(THIS_WEEK, "김치");
    await check(THIS_WEEK, "연어", false);
    const result = await view(THIS_WEEK);

    expect(itemOf(result, "목살")?.haveAtHome).toBe(true);
    expect(itemOf(result, "김치")?.haveAtHome).toBe(true);
    expect(itemOf(result, "연어")?.haveAtHome).toBe(false);
    expect(
      itemsOf(result)
        .filter((item) => item.haveAtHome)
        .map((item) => item.name),
    ).toEqual(["목살", "김치"]);
  });

  it("체크는 주마다 따로다: 2026-11-30 주에서 체크한 목살은 2026-12-07 주에서 체크돼 있지 않다 (B-17 3번)", async () => {
    await insert(THIS_WEEK);
    await insert(NEXT_WEEK);
    await check(THIS_WEEK, "목살");
    expect(itemOf(await view(THIS_WEEK), "목살")?.haveAtHome).toBe(true);
    expect(itemOf(await view(NEXT_WEEK), "목살")?.haveAtHome).toBe(false);
  });

  it("체크한 재료가 식단에서 사라졌으면 그 품목이 없고 오류도 나지 않는다 (B-17 5번)", async () => {
    await insert(THIS_WEEK);
    await check(THIS_WEEK, "숙주");
    const result = await view(THIS_WEEK);
    expect(itemOf(result, "숙주")).toBeUndefined();
  });

  it("과거 주의 확정 식단: 목록과 전에 저장한 체크 상태가 그대로 오고, 과거 주라는 값이 함께 온다 (B-17 7번, L4)", async () => {
    await insert(LAST_WEEK);
    await check(LAST_WEEK, "목살");
    const result = await view(LAST_WEEK);
    expect(result.period).toBe("past");
    expect(result.weeksFromToday).toBe(-1);
    expect(itemOf(result, "목살")).toMatchObject({
      neededAmount: 510,
      haveAtHome: true,
    });
  });
});
