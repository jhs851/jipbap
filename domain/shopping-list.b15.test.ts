import { describe, expect, it } from "vitest";
import { generateWeekPlan } from "./generate-week-plan.ts";
import { INGREDIENT_CATEGORIES } from "./ingredient.ts";
import { markMealOut } from "./mark-meal-out.ts";
import type { WeekPlan } from "./plan.ts";
import type { Weekday } from "./settings.ts";
import {
  type BuildShoppingListInput,
  buildShoppingList,
  type ShoppingIngredient,
  type ShoppingItem,
  type ShoppingList,
} from "./shopping-list.ts";
import { buildPlan, type DaySpec } from "./testing/build-plan.ts";
import {
  DEFAULT_INPUT,
  expectGenerated,
  SEEDS,
  WEEK_START,
} from "./testing/generation-fixtures.ts";
import {
  SEED_RECIPE_INGREDIENTS,
  SEED_SHOPPING_INGREDIENTS,
  seedIngredient,
  withStaple,
} from "./testing/seed-shopping.ts";

// B-15: 확정된 식단 하나의 재료 합산, 카테고리 묶음, 상시 재고, 외식·스킵·치팅 제외.
// 식단은 메뉴 이름으로 적고, 레시피의 재료와 분량은 시드(SPEC 4장)에서 가져온다.

/** 기본 상시 재고 6개 (docs/tickets.md 공통 용어, Q9). */
const DEFAULT_STAPLES = [
  "김치",
  "다진마늘",
  "단백질 파우더",
  "고추장",
  "올리브유",
  "소금·후추",
];

/** 목살·양파·마늘이 없는 끼니. 다른 칸을 채우는 데 쓴다. */
const PLAIN_LUNCH = "소고기 안심 + 밥";
const PLAIN_DINNER = "연어 구이 + 밥";
const SNACK = "셰이크 2스쿱 + 바나나";
const PLAIN_DAY: DaySpec = [PLAIN_LUNCH, SNACK, PLAIN_DINNER];
const SUNDAY: DaySpec = ["cheat", SNACK, PLAIN_DINNER];

/** 점심 6끼 안심, 저녁 7끼 연어, 간식 7번 셰이크 2스쿱 + 바나나, 일요일 점심 치팅. */
const BASE_DAYS: Record<Weekday, DaySpec> = {
  mon: PLAIN_DAY,
  tue: PLAIN_DAY,
  wed: PLAIN_DAY,
  thu: PLAIN_DAY,
  fri: PLAIN_DAY,
  sat: PLAIN_DAY,
  sun: SUNDAY,
};

/** BASE_DAYS에서 적은 요일만 바꾼 식단. */
function plainWeek(overrides: Partial<Record<Weekday, DaySpec>>): WeekPlan {
  return buildPlan(WEEK_START, { ...BASE_DAYS, ...overrides });
}

function inputOf(
  plan: WeekPlan,
  ingredients: readonly ShoppingIngredient[] = SEED_SHOPPING_INGREDIENTS,
): BuildShoppingListInput {
  return {
    saved: { status: "confirmed", plan },
    ingredients,
    recipeIngredients: SEED_RECIPE_INGREDIENTS,
  };
}

function expectList(input: BuildShoppingListInput): ShoppingList {
  const result = buildShoppingList(input);
  if (!result.ok)
    throw new Error(`목록이 나와야 하는데 거절됐다: ${result.reason}`);
  return result.list;
}

function allItems(list: ShoppingList): ShoppingItem[] {
  return list.categories.flatMap((group) => group.items);
}

function itemOf(list: ShoppingList, name: string): ShoppingItem | undefined {
  return allItems(list).find((item) => item.name === name);
}

/** 수량 품목의 필요량. 품목이 없거나 "재고 확인"이면 테스트가 실패한다. */
function neededOf(list: ShoppingList, name: string): number {
  const item = itemOf(list, name);
  if (item?.kind !== "quantity") {
    throw new Error(`"${name}"이 수량 품목이 아니다: ${JSON.stringify(item)}`);
  }
  return item.neededAmount;
}

/** 시드 풀로 생성한 확정 식단 100개 (난수 시드 1~100). */
const GENERATED_PLANS: readonly WeekPlan[] = SEEDS.map(
  (seed) => expectGenerated(generateWeekPlan({ ...DEFAULT_INPUT, seed })).plan,
);

/** 치팅 1칸을 뺀 20칸이 전부 외식/스킵인 식단. */
const ALL_OUT_PLAN = buildPlan(WEEK_START, {
  mon: ["eat_out", "skip", "eat_out"],
  tue: ["skip", "eat_out", "skip"],
  wed: ["eat_out", "eat_out", "eat_out"],
  thu: ["skip", "skip", "skip"],
  fri: ["eat_out", "skip", "eat_out"],
  sat: ["skip", "eat_out", "skip"],
  sun: ["cheat", "eat_out", "skip"],
});

describe("B-15 1번 [5장-1]: 재료를 전부 합산한다", () => {
  it("월 제육볶음, 화 돼지 목살 구이, 수 두부 김치찌개 점심이면 목살은 180 + 200 + 130 = 510 g이다", () => {
    const plan = plainWeek({
      mon: ["제육볶음 + 밥", SNACK, PLAIN_DINNER],
      tue: ["돼지 목살 구이 + 밥", SNACK, PLAIN_DINNER],
      wed: ["두부 김치찌개 + 밥", SNACK, PLAIN_DINNER],
    });
    const list = expectList(inputOf(plan));

    expect(itemOf(list, "목살")).toEqual({
      ingredientId: seedIngredient("목살").id,
      name: "목살",
      category: "protein",
      kind: "quantity",
      unit: "g",
      neededAmount: 510,
    });
  });

  it("같은 재료가 여러 끼에 나오면 끼니 수만큼 더한다 (현미밥 13개, 두부 반 모 × n)", () => {
    // 점심 6끼(안심) + 저녁 7끼(연어). 연어 구이에 두부 반 모, 안심과 연어에 계란 1개씩.
    const list = expectList(inputOf(plainWeek({})));

    expect(neededOf(list, "현미밥")).toBe(13);
    expect(neededOf(list, "두부")).toBe(3.5);
    expect(neededOf(list, "계란")).toBe(13);
    expect(neededOf(list, "안심")).toBe(900);
    expect(neededOf(list, "연어")).toBe(1260);
    // 간식 셰이크 2스쿱 + 바나나 7번
    expect(neededOf(list, "바나나")).toBe(7);
  });
});

describe("B-15 2번 [5장-2]: 품목은 카테고리 셋 중 정확히 하나에 들어 있다", () => {
  const plans = [plainWeek({}), ALL_OUT_PLAN, ...GENERATED_PLANS];

  it("카테고리는 단백질, 탄수화물, 채소·양념 순서로 항상 3개다", () => {
    for (const plan of plans) {
      const list = expectList(inputOf(plan));
      expect(list.categories.map((group) => group.category)).toEqual([
        ...INGREDIENT_CATEGORIES,
      ]);
    }
  });

  it("품목은 자기 재료의 카테고리 묶음에만 있고, 같은 재료가 두 번 나오지 않는다", () => {
    for (const plan of plans) {
      const list = expectList(inputOf(plan));
      for (const group of list.categories) {
        for (const item of group.items) {
          expect(item.category, item.name).toBe(group.category);
          expect(item.category, item.name).toBe(
            seedIngredient(item.name).category,
          );
        }
      }
      const ids = allItems(list).map((item) => item.ingredientId);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("묶음 안에서는 일반 품목이 먼저, 상시 재고 품목이 뒤에 온다. 각각은 재료 순서다", () => {
    const list = expectList(inputOf(plainWeek({})));
    const protein = list.categories[0].items.map((item) => item.name);
    // 시드 재료 순서: 안심 … 연어 … 계란, 두부, 단백질 파우더(상시 재고)
    expect(protein).toEqual(["안심", "연어", "계란", "두부", "단백질 파우더"]);
    const vegSeasoning = list.categories[2].items.map((item) => item.name);
    expect(vegSeasoning).toEqual([
      "김치",
      "다진마늘",
      "고추장",
      "올리브유",
      "소금·후추",
    ]);
  });

  it("월 점심과 목요일을 바꾼 식단의 카테고리별 품목", () => {
    const plan = plainWeek({
      mon: ["제육볶음 + 밥", SNACK, PLAIN_DINNER],
      thu: [PLAIN_LUNCH, "셰이크 2스쿱 + 사과", "차돌박이 숙주볶음 + 밥"],
    });
    const list = expectList(inputOf(plan));
    const names = list.categories.map((group) =>
      group.items.map((item) => item.name),
    );
    expect(names).toEqual([
      ["안심", "목살", "차돌박이", "연어", "계란", "두부", "단백질 파우더"],
      ["현미밥", "바나나", "사과"],
      ["양파", "숙주", "김치", "다진마늘", "고추장", "올리브유", "소금·후추"],
    ]);
  });
});

describe('B-15 3번 [5장-3]: 상시 재고 품목은 수량 없이 "재고 확인"이고 항상 나온다', () => {
  it('어떤 확정 식단을 합산해도 기본 상시 재고 6개가 모두 "재고 확인"으로 나온다 (생성 식단 100개, 전부 외식인 식단)', () => {
    for (const plan of [...GENERATED_PLANS, ALL_OUT_PLAN, plainWeek({})]) {
      const list = expectList(inputOf(plan));
      const stockCheck = allItems(list).filter(
        (item) => item.kind === "stock_check",
      );
      expect(stockCheck.map((item) => item.name).sort()).toEqual(
        [...DEFAULT_STAPLES].sort(),
      );
    }
  });

  it('"재고 확인" 품목에는 수량과 단위가 없다', () => {
    const list = expectList(inputOf(GENERATED_PLANS[0]));
    for (const name of DEFAULT_STAPLES) {
      const item = itemOf(list, name);
      expect(item, name).toEqual({
        ingredientId: seedIngredient(name).id,
        name,
        category: seedIngredient(name).category,
        kind: "stock_check",
      });
    }
  });

  it("식단에 쓰이지 않은 상시 재고 품목도 나온다 (고추장·올리브유가 든 메뉴가 없는 식단)", () => {
    const list = expectList(inputOf(plainWeek({})));
    expect(itemOf(list, "고추장")?.kind).toBe("stock_check");
    expect(itemOf(list, "올리브유")?.kind).toBe("stock_check");
  });
});

describe("B-15 4번 (Q9 양파): 양파는 1끼당 1개", () => {
  const plan = plainWeek({
    mon: ["제육볶음 + 밥", SNACK, PLAIN_DINNER],
    wed: ["두부 김치찌개 + 밥", SNACK, PLAIN_DINNER],
    thu: [PLAIN_LUNCH, SNACK, "차돌박이 숙주볶음 + 밥"],
  });

  it("양파가 든 메뉴가 월 점심·수 점심·목 저녁 3끼뿐이면 양파는 3개다", () => {
    const list = expectList(inputOf(plan));
    expect(itemOf(list, "양파")).toMatchObject({
      kind: "quantity",
      unit: "개",
      neededAmount: 3,
    });
  });

  it("양파가 든 메뉴가 한 끼도 없으면 양파 품목이 없다", () => {
    const list = expectList(inputOf(plainWeek({})));
    expect(itemOf(list, "양파")).toBeUndefined();
  });
});

describe("B-15 5번 (Q9 마늘): 마늘은 1끼당 10쪽, 다진마늘과 따로다", () => {
  it('마늘이 든 메뉴가 화 점심·금 저녁 "돼지 목살 구이 + 밥" 2끼뿐이면 마늘은 20쪽이다', () => {
    const plan = plainWeek({
      tue: ["돼지 목살 구이 + 밥", SNACK, PLAIN_DINNER],
      fri: [PLAIN_LUNCH, SNACK, "돼지 목살 구이 + 밥"],
    });
    const list = expectList(inputOf(plan));
    expect(itemOf(list, "마늘")).toMatchObject({
      kind: "quantity",
      unit: "쪽",
      neededAmount: 20,
    });
  });

  it('같은 식단에 제육볶음(다진마늘)이 있어도 마늘은 20쪽 그대로이고, 다진마늘은 "재고 확인"이다', () => {
    const plan = plainWeek({
      mon: ["제육볶음 + 밥", SNACK, PLAIN_DINNER],
      tue: ["돼지 목살 구이 + 밥", SNACK, PLAIN_DINNER],
      fri: [PLAIN_LUNCH, SNACK, "돼지 목살 구이 + 밥"],
    });
    const list = expectList(inputOf(plan));
    expect(neededOf(list, "마늘")).toBe(20);
    expect(itemOf(list, "다진마늘")?.kind).toBe("stock_check");
  });
});

describe("B-15 6번: 상시 재고 여부는 넘겨받은 재료 값을 따른다", () => {
  const plan = plainWeek({
    mon: ["제육볶음 + 밥", SNACK, PLAIN_DINNER],
    wed: ["두부 김치찌개 + 밥", SNACK, PLAIN_DINNER],
    thu: [PLAIN_LUNCH, SNACK, "차돌박이 숙주볶음 + 밥"],
  });

  it('양파를 상시 재고로 바꾸면 양파는 수량 없이 "재고 확인"이다', () => {
    const list = expectList(inputOf(plan, withStaple("양파", true)));
    expect(itemOf(list, "양파")).toEqual({
      ingredientId: seedIngredient("양파").id,
      name: "양파",
      category: "veg_seasoning",
      kind: "stock_check",
    });
  });

  it("다시 해제하면 3개로 돌아온다", () => {
    const list = expectList(inputOf(plan, withStaple("양파", false)));
    expect(neededOf(list, "양파")).toBe(3);
  });

  it("상시 재고로 바꾼 양파는 식단에 쓰이지 않아도 나온다", () => {
    const list = expectList(inputOf(plainWeek({}), withStaple("양파", true)));
    expect(itemOf(list, "양파")?.kind).toBe("stock_check");
  });

  it("단백질 파우더를 상시 재고에서 해제하면 스쿱 수 합계로 나온다 (B-23 6번이 이 동작을 쓴다)", () => {
    // 간식 셰이크 2스쿱 × 7
    const list = expectList(
      inputOf(plainWeek({}), withStaple("단백질 파우더", false)),
    );
    expect(itemOf(list, "단백질 파우더")).toMatchObject({
      kind: "quantity",
      unit: "스쿱",
      neededAmount: 14,
    });
  });
});

describe("B-15 7번 [규칙 7]: 외식·스킵 칸의 재료는 빠진다", () => {
  const WEDNESDAY_DINNER = { date: "2026-12-02", slot: "dinner" } as const;
  const OTHER_DINNER = "닭가슴살 스테이크 + 밥";
  const OTHER_DAY: DaySpec = [PLAIN_LUNCH, SNACK, OTHER_DINNER];
  const before = buildPlan(WEEK_START, {
    mon: OTHER_DAY,
    tue: OTHER_DAY,
    wed: [PLAIN_LUNCH, SNACK, PLAIN_DINNER],
    thu: OTHER_DAY,
    fri: OTHER_DAY,
    sat: OTHER_DAY,
    sun: ["cheat", SNACK, OTHER_DINNER],
  });

  function markedOut(kind: "eat_out" | "skip"): WeekPlan {
    const result = markMealOut(before, WEDNESDAY_DINNER, kind);
    if (!result.ok) throw new Error(result.reason);
    return result.plan;
  }

  it("수요일 저녁만 연어 구이이던 식단에서 그 칸을 외식으로 표시하면 연어 품목이 없고, 두부 0.5모·계란 1개·현미밥 1개가 줄어 있다", () => {
    const listBefore = expectList(inputOf(before));
    const listAfter = expectList(inputOf(markedOut("eat_out")));

    expect(neededOf(listBefore, "연어")).toBe(180);
    expect(itemOf(listAfter, "연어")).toBeUndefined();
    expect(neededOf(listBefore, "두부") - neededOf(listAfter, "두부")).toBe(
      0.5,
    );
    expect(neededOf(listBefore, "계란") - neededOf(listAfter, "계란")).toBe(1);
    expect(neededOf(listBefore, "현미밥") - neededOf(listAfter, "현미밥")).toBe(
      1,
    );
  });

  it("그 밖의 품목은 바뀌지 않는다", () => {
    const listBefore = expectList(inputOf(before));
    const listAfter = expectList(inputOf(markedOut("eat_out")));
    const unchanged = (list: ShoppingList) =>
      allItems(list).filter(
        (item) => !["연어", "두부", "계란", "현미밥"].includes(item.name),
      );
    expect(unchanged(listAfter)).toEqual(unchanged(listBefore));
  });

  it("스킵으로 표시해도 외식과 같은 목록이 나온다", () => {
    expect(expectList(inputOf(markedOut("skip")))).toEqual(
      expectList(inputOf(markedOut("eat_out"))),
    );
  });

  it("간식 칸을 스킵하면 그 간식의 재료가 빠진다", () => {
    const result = markMealOut(
      before,
      { date: "2026-12-01", slot: "snack" },
      "skip",
    );
    if (!result.ok) throw new Error(result.reason);
    expect(neededOf(expectList(inputOf(result.plan)), "바나나")).toBe(6);
  });
});

describe("B-15 8번: 치팅 칸은 어떤 재료도 합산에 넣지 않는다", () => {
  it("치팅 칸만 남고 나머지가 외식·스킵인 식단은 상시 재고만 나온다", () => {
    const list = expectList(inputOf(ALL_OUT_PLAN));
    expect(allItems(list).every((item) => item.kind === "stock_check")).toBe(
      true,
    );
  });

  it("치팅 칸을 스킵 칸으로 바꿔도 목록이 같다", () => {
    const withCheat = plainWeek({});
    const withSkip = plainWeek({ sun: ["skip", SNACK, PLAIN_DINNER] });
    expect(expectList(inputOf(withCheat))).toEqual(
      expectList(inputOf(withSkip)),
    );
  });
});

describe("B-15 9번: 확정되지 않은 식단은 합산하지 않는다", () => {
  it('초안 식단이면 목록 대신 "확정된 식단이 없음"이 온다', () => {
    expect(
      buildShoppingList({
        ...inputOf(GENERATED_PLANS[0]),
        saved: { status: "draft", plan: GENERATED_PLANS[0] },
      }),
    ).toEqual({ ok: false, reason: "no_confirmed_plan" });
  });

  it("그 주에 식단이 없어도 같다", () => {
    expect(
      buildShoppingList({ ...inputOf(GENERATED_PLANS[0]), saved: null }),
    ).toEqual({ ok: false, reason: "no_confirmed_plan" });
  });
});

describe("B-15 10번: 20칸 전부 외식·스킵인 확정 식단", () => {
  it("일반 품목 0개, 상시 재고 6개만 나온다", () => {
    const list = expectList(inputOf(ALL_OUT_PLAN));
    const items = allItems(list);
    expect(items.filter((item) => item.kind === "quantity")).toHaveLength(0);
    expect(items.filter((item) => item.kind === "stock_check")).toHaveLength(6);
    expect(list.weekStart).toBe(WEEK_START);
  });
});

describe("B-15: 그 밖의 동작", () => {
  it("결과의 주는 식단의 주다", () => {
    const plan = plainWeek({});
    expect(expectList(inputOf(plan)).weekStart).toBe(plan.weekStart);
  });

  it("받은 입력은 바꾸지 않는다", () => {
    const input = inputOf(GENERATED_PLANS[0]);
    const before = JSON.stringify(input);
    buildShoppingList(input);
    expect(JSON.stringify(input)).toBe(before);
  });

  it("소수 분량을 더한 오차는 소수 둘째 자리에서 정리된다 (0.1을 3번 더하면 0.3)", () => {
    // 두부가 든 메뉴는 월·화·수 저녁의 연어 구이뿐이다. 0.1을 3번 그대로 더하면 0.30000000000000004가 된다.
    const tofu = seedIngredient("두부").id;
    const noTofuDay: DaySpec = [PLAIN_LUNCH, SNACK, "소고기 등심 + 밥"];
    const plan = plainWeek({
      thu: noTofuDay,
      fri: noTofuDay,
      sat: noTofuDay,
      sun: ["cheat", SNACK, "소고기 등심 + 밥"],
    });
    const recipeIngredients = SEED_RECIPE_INGREDIENTS.map((row) =>
      row.ingredientId === tofu ? { ...row, amount: 0.1 } : row,
    );
    const list = expectList({ ...inputOf(plan), recipeIngredients });
    expect(neededOf(list, "두부")).toBe(0.3);
  });

  it("식단의 재료가 재료 목록에 없으면 오류를 던진다 (넘긴 쪽의 실수)", () => {
    const withoutSalmon = SEED_SHOPPING_INGREDIENTS.filter(
      (ingredient) => ingredient.name !== "연어",
    );
    expect(() =>
      buildShoppingList(inputOf(plainWeek({}), withoutSalmon)),
    ).toThrow("재료 목록에 없는 재료다");
  });

  // 예전에는 "분량이 없는 레시피가 있다" 오류를 던졌다. 묶음 바 B3-72(단위 바꾸기로 분량이 빈 줄)부터는
  // 넘긴 쪽의 실수가 아니라 있을 수 있는 상태라 던지지 않고 그 품목에 amountBlank를 단다 (자세한 규칙은 domain/shopping-list.b3-72 쪽 테스트).
  it("상시 재고가 아닌 재료에 분량이 없으면 던지지 않고 분량 빔으로 표시한다 (B3-72)", () => {
    const egg = seedIngredient("계란").id;
    const recipeIngredients = SEED_RECIPE_INGREDIENTS.map((row) =>
      row.ingredientId === egg ? { ...row, amount: null } : row,
    );
    const result = buildShoppingList({
      ...inputOf(plainWeek({})),
      recipeIngredients,
    });
    if (!result.ok) throw new Error("장보기를 만들지 못했다");
    const eggItem = result.list.categories
      .flatMap((category) => category.items)
      .find((item) => item.ingredientId === egg);
    expect(eggItem).toMatchObject({ amountBlank: true });
  });
});
