import { describe, expect, it } from "vitest";
import { generateWeekPlan } from "./generate-week-plan.ts";
import type { PlanItem, WeekPlan } from "./plan.ts";
import { buildPlan, type DaySpec } from "./testing/build-plan.ts";
import {
  DEFAULT_INPUT,
  DEFAULT_SETTINGS,
  expectGenerated,
  generateForSeeds,
  SEEDS,
  WEEK_START,
} from "./testing/generation-fixtures.ts";
import {
  countWeekMenus,
  findRepeatedMenus,
  findSameProteinDays,
  findWrongSlotMeals,
  readWeek,
} from "./testing/read-week.ts";
import { deactivate, SEED_POOL } from "./testing/seed-pool.ts";

// B2-19 13번 (v2 Q61 A): 이번 주 초안을 대화 예외 뒤 새로 짤 때 오늘보다 앞선 날은 그대로 두고 오늘과 그 뒤만 새로 짠다.
// 한 주 전체의 규칙(2의 이웃한 날, 4, 9)에는 그대로 둔 날의 메뉴가 함께 들어간다.

const MON = "2026-11-30";
const TUE = "2026-12-01";

const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";

/** 규칙을 지키는 한 주 (B-14 테스트와 같은 식단). */
const WEEK: Record<
  "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun",
  DaySpec
> = {
  mon: ["소고기 안심 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
  tue: ["두부 김치찌개 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["두부 김치찌개 + 밥", APPLE_2, "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
};

function itemsOn(plan: WeekPlan, ...dates: string[]): PlanItem[] {
  return plan.items.filter((item) => dates.includes(item.date));
}

/** 월·화를 그대로 두는 입력 (오늘이 수요일). */
function keptMonTue(days: Partial<typeof WEEK> = {}) {
  const plan = buildPlan(WEEK_START, { ...WEEK, ...days });
  return { plan, keptItems: itemsOn(plan, MON, TUE) };
}

describe("B2-19 13번: 그대로 둘 날 (v2 Q61 A)", () => {
  it("그대로 둘 날이 없으면(생략·빈 목록) 지금과 같다: 같은 시드면 같은 식단", () => {
    const before = generateForSeeds(SEEDS.slice(0, 30));
    const empty = generateForSeeds(SEEDS.slice(0, 30), { keptItems: [] });

    expect(empty.map((result) => result.plan)).toEqual(
      before.map((result) => result.plan),
    );
  });

  it("월·화를 그대로 두면 시드 1~100 모두 월·화 여섯 칸이 그대로이고, 수~일은 규칙 1·2·3과 치팅을 지킨다", () => {
    const { keptItems } = keptMonTue();
    for (const result of generateForSeeds(SEEDS, { keptItems })) {
      expect(itemsOn(result.plan, MON, TUE)).toEqual(keptItems);
      const week = readWeek(result.plan, SEED_POOL);
      expect(findWrongSlotMeals(week)).toEqual([]);
      // 화요일(그대로 둔 날)과 수요일(새로 짠 날) 사이도 규칙 2를 지킨다
      expect(findRepeatedMenus(week)).toEqual([]);
      expect(findSameProteinDays(week)).toEqual([]);
      expect(week[6].lunch.kind).toBe("cheat");
    }
  });

  it("그대로 둔 날의 메뉴도 한 주의 규칙 9(같은 메뉴 2번까지)에 센다: 월 점심·화 저녁이 같은 메뉴면 수~일에는 그 메뉴가 나오지 않는다", () => {
    // 월요일 저녁 목살, 화요일 점심 목살(점심). 이름이 같아 한 주에 이미 2번이다 (이웃한 날이지만 이미 먹은 사실이라 그대로 둔다)
    const { keptItems } = keptMonTue({
      mon: ["소고기 안심 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
      tue: ["돼지 목살 구이 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
    });
    for (const result of generateForSeeds(SEEDS, { keptItems })) {
      const counts = countWeekMenus(readWeek(result.plan, SEED_POOL));
      expect(counts.get("돼지 목살 구이 + 밥")).toBe(2);
    }
  });

  it("그대로 둘 날끼리는 규칙 2·3을 따지지 않는다 (월·화 같은 메뉴, 월요일 점심·저녁 같은 단백질이어도 만들어진다)", () => {
    const { keptItems } = keptMonTue({
      mon: ["소고기 안심 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
      tue: ["소고기 안심 + 밥", APPLE_2, "돼지 목살 구이 + 밥"],
    });
    const sameProtein = keptMonTue({
      mon: ["제육볶음 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
    }).keptItems;

    for (const kept of [keptItems, sameProtein]) {
      const result = expectGenerated(
        generateWeekPlan({ ...DEFAULT_INPUT, keptItems: kept, seed: 1 }),
      );
      expect(itemsOn(result.plan, MON, TUE)).toEqual(kept);
    }
  });

  it("그대로 둔 월요일이 앞 주 일요일과 같은 메뉴여도 만들어진다 (주 경계도 이미 먹은 사실)", () => {
    const { keptItems } = keptMonTue();
    const result = expectGenerated(
      generateWeekPlan({
        ...DEFAULT_INPUT,
        boundary: {
          previousSundayMenuNames: ["소고기 안심 + 밥"],
          nextMondayMenuNames: [],
        },
        keptItems,
        seed: 2,
      }),
    );
    expect(itemsOn(result.plan, MON, TUE)).toEqual(keptItems);
  });

  it("그대로 둔 날의 비활성 레시피·외식·스킵 칸은 그대로다", () => {
    const { keptItems } = keptMonTue({
      mon: ["eat_out", BANANA_2, "돼지 목살 구이 + 밥"],
      tue: ["두부 김치찌개 + 밥", "skip", "닭가슴살 스테이크 + 밥"],
    });
    const pool = deactivate(SEED_POOL, "돼지 목살 구이 + 밥");
    for (const result of generateForSeeds(SEEDS.slice(0, 20), {
      recipes: pool,
      keptItems,
    })) {
      expect(itemsOn(result.plan, MON, TUE)).toEqual(keptItems);
      // 새로 짠 날에는 비활성 레시피가 나오지 않는다
      const later = readWeek(result.plan, pool).slice(2);
      for (const day of later) {
        for (const meal of [day.lunch, day.snack, day.dinner]) {
          expect(meal.recipe?.isActive ?? true).toBe(true);
        }
      }
    }
  });

  it("치팅 설정이 그 뒤 월요일 점심으로 바뀌었어도 그대로 둔 월요일 점심은 레시피 그대로다. 수~일에는 치팅이 없다", () => {
    const { keptItems } = keptMonTue();
    const result = expectGenerated(
      generateWeekPlan({
        ...DEFAULT_INPUT,
        settings: { ...DEFAULT_SETTINGS, cheatWeekday: "mon" },
        keptItems,
        seed: 3,
      }),
    );
    expect(itemsOn(result.plan, MON, TUE)).toEqual(keptItems);
    expect(result.plan.items.filter((item) => item.kind === "cheat")).toEqual(
      [],
    );
  });

  it("뒤 날의 외식·스킵(fixedMeals)과 함께 쓸 수 있다. 그대로 둔 날의 판정도 결과의 days에 든다", () => {
    const { keptItems } = keptMonTue();
    const result = expectGenerated(
      generateWeekPlan({
        ...DEFAULT_INPUT,
        fixedMeals: [{ date: "2026-12-04", slot: "dinner", kind: "eat_out" }],
        keptItems,
        seed: 4,
      }),
    );
    expect(
      result.plan.items.find(
        (item) => item.date === "2026-12-04" && item.slot === "dinner",
      )?.kind,
    ).toBe("eat_out");
    expect(result.days.map((day) => day.date)).toContain(MON);
  });

  it("넘긴 쪽의 실수는 오류다: 그 주 밖의 날짜, 세 칸이 아닌 날, 풀에 없는 레시피", () => {
    const { plan } = keptMonTue();
    const monday = itemsOn(plan, MON);
    const generate = (keptItems: PlanItem[]) => () =>
      generateWeekPlan({ ...DEFAULT_INPUT, keptItems, seed: 1 });

    expect(
      generate(monday.map((item) => ({ ...item, date: "2026-11-29" }))),
    ).toThrow();
    expect(generate(monday.slice(0, 2))).toThrow();
    expect(
      generate(
        monday.map((item) =>
          item.kind === "recipe" ? { ...item, recipeId: 99_999 } : item,
        ),
      ),
    ).toThrow();
  });

  it("오늘이 일요일이면(월~토 그대로) 일요일만 새로 짠다", () => {
    const plan = buildPlan(WEEK_START, WEEK);
    const keptItems = plan.items.filter((item) => item.date < "2026-12-06");
    for (const result of generateForSeeds(SEEDS.slice(0, 20), { keptItems })) {
      expect(
        result.plan.items.filter((item) => item.date < "2026-12-06"),
      ).toEqual(keptItems);
      const week = readWeek(result.plan, SEED_POOL);
      // 토요일 저녁 연어와 일요일이 겹치지 않는다 (규칙 2)
      expect(findRepeatedMenus(week.slice(5))).toEqual([]);
    }
  });
});
