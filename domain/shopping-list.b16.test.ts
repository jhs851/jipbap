import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { coupangSearchUrl } from "./coupang-link.ts";
import { coupangQueryWithWeight } from "./coupang-weight.ts";
import { generateWeekPlan } from "./generate-week-plan.ts";
import type { WeekPlan } from "./plan.ts";
import { purchaseOf } from "./purchase.ts";
import type { Weekday } from "./settings.ts";
import {
  type BuildShoppingListViewInput,
  buildShoppingListView,
  type ShoppingItemView,
  type ShoppingListView,
} from "./shopping-list-view.ts";
import { buildPlan, type DaySpec } from "./testing/build-plan.ts";
import {
  DEFAULT_INPUT,
  expectGenerated,
  SEEDS,
  WEEK_START,
} from "./testing/generation-fixtures.ts";
import { SEED_POOL } from "./testing/seed-pool.ts";
import {
  SEED_RECIPE_INGREDIENTS,
  SEED_VIEW_INGREDIENTS,
  seedIngredient,
} from "./testing/seed-shopping.ts";

// B-16: 구매 단위 올림, 쿠팡 링크, 합산 내역. 그리고 장보기 화면 값(체크 상태, 과거 주 여부. B-17 7번이 옮겨 옴).
// 식단은 메뉴 이름으로 적고, 레시피의 재료와 분량은 시드(SPEC 4장)에서 가져온다.

/** 2026-12-02(수). WEEK_START(2026-11-30) 주가 이번 주다. */
const TODAY = "2026-12-02";

const SNACK = "셰이크 2스쿱 + 바나나";
/** 두부가 없는 끼니. 다른 칸을 채우는 데 쓴다. */
const NO_TOFU_DAY: DaySpec = ["소고기 안심 + 밥", SNACK, "소고기 등심 + 밥"];
/** 점심 6끼 안심, 저녁 7끼 연어 (두부 반 모, 계란 1). B-15 테스트의 기본 식단과 같다. */
const PLAIN_DAY: DaySpec = ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"];

function week(
  base: DaySpec,
  overrides: Partial<Record<Weekday, DaySpec>> = {},
): WeekPlan {
  const sunday: DaySpec = ["cheat", base[1], base[2]];
  return buildPlan(WEEK_START, {
    mon: base,
    tue: base,
    wed: base,
    thu: base,
    fri: base,
    sat: base,
    sun: sunday,
    ...overrides,
  });
}

function inputOf(
  plan: WeekPlan,
  overrides: Partial<BuildShoppingListViewInput> = {},
): BuildShoppingListViewInput {
  return {
    weekStart: plan.weekStart,
    today: TODAY,
    saved: { status: "confirmed", plan },
    ingredients: SEED_VIEW_INGREDIENTS,
    recipeIngredients: SEED_RECIPE_INGREDIENTS,
    recipes: SEED_POOL,
    checkedIngredientIds: [],
    ...overrides,
  };
}

function itemsOf(view: ShoppingListView): ShoppingItemView[] {
  if (view.list === null) throw new Error("목록이 나와야 한다");
  return view.list.categories.flatMap((group) => group.items);
}

function itemOf(plan: WeekPlan, name: string): ShoppingItemView | undefined {
  return itemsOf(buildShoppingListView(inputOf(plan))).find(
    (item) => item.name === name,
  );
}

function quantityOf(plan: WeekPlan, name: string) {
  const item = itemOf(plan, name);
  if (item?.kind !== "quantity") {
    throw new Error(`"${name}"이 수량 품목이 아니다: ${JSON.stringify(item)}`);
  }
  return item;
}

/** 합산 내역을 "월 점심 제육볶음 + 밥 180" 같은 글자로 적는다 (요일·끼니는 값 그대로). */
function usageLines(item: ShoppingItemView): string[] {
  return item.usages.map((usage) =>
    [usage.weekday, usage.slot, usage.recipeName, usage.amount]
      .filter((part) => part !== null)
      .join(" "),
  );
}

/** 시드 풀로 생성한 확정 식단 100개 (난수 시드 1~100). */
const GENERATED_PLANS: readonly WeekPlan[] = SEEDS.map(
  (seed) => expectGenerated(generateWeekPlan({ ...DEFAULT_INPUT, seed })).plan,
);

describe("B-16 1번 [5장-4 두부]: 두부는 모 단위로 올린다", () => {
  it("반 모 × 3 = 1.5모면 2모를 산다", () => {
    const plan = week(NO_TOFU_DAY, {
      mon: ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"],
      tue: ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"],
      wed: ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"],
    });
    const tofu = quantityOf(plan, "두부");
    expect(tofu.neededAmount).toBe(1.5);
    expect(tofu.purchase).toEqual({ amount: 2, packs: null });
  });

  it("1모 + 반 모도 2모를 산다", () => {
    const plan = week(NO_TOFU_DAY, {
      mon: ["두부 김치찌개 + 밥", SNACK, "연어 구이 + 밥"],
    });
    const tofu = quantityOf(plan, "두부");
    expect(tofu.neededAmount).toBe(1.5);
    expect(tofu.purchase).toEqual({ amount: 2, packs: null });
  });

  it("정수 모면 그대로 산다 (반 모 × 2 = 1모)", () => {
    const plan = week(NO_TOFU_DAY, {
      mon: ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"],
      tue: ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"],
    });
    expect(quantityOf(plan, "두부").purchase).toEqual({
      amount: 1,
      packs: null,
    });
  });
});

describe("B-16 2번 [5장-4 현미밥]: 즉석 현미밥은 개수로 산다", () => {
  it("점심 6끼·저녁 7끼가 모두 레시피면 13개, 수요일 저녁을 외식으로 바꾸면 12개다", () => {
    expect(quantityOf(week(PLAIN_DAY), "현미밥").purchase).toEqual({
      amount: 13,
      packs: null,
    });
    const wedOut = week(PLAIN_DAY, {
      wed: ["소고기 안심 + 밥", SNACK, "eat_out"],
    });
    expect(quantityOf(wedOut, "현미밥").purchase).toEqual({
      amount: 12,
      packs: null,
    });
  });
});

describe("B-16 3번 [5장-4 계란]: 10구·15구 판을 섞어 남는 개수가 가장 적게, 같으면 판 수가 적게", () => {
  const cases: [number, { size: number; count: number }[], number][] = [
    [8, [{ size: 10, count: 1 }], 2],
    [12, [{ size: 15, count: 1 }], 3],
    [15, [{ size: 15, count: 1 }], 0],
    [18, [{ size: 10, count: 2 }], 2],
    [
      21,
      [
        { size: 10, count: 1 },
        { size: 15, count: 1 },
      ],
      4,
    ],
    // 10구 3판도 남음 0이지만 판 수가 더 많다
    [30, [{ size: 15, count: 2 }], 0],
  ];

  it.each(cases)("%i개 → %j (남음 %i)", (needed, packs, leftover) => {
    const purchase = purchaseOf(needed, [10, 15]);
    expect(purchase.packs).toEqual(packs);
    expect(purchase.amount - needed).toBe(leftover);
  });

  it("묶음 크기의 순서가 달라도 같은 조합이다", () => {
    expect(purchaseOf(21, [15, 10])).toEqual(purchaseOf(21, [10, 15]));
  });

  it("1~60개 전부: 남는 개수가 가능한 최소이고, 그중 판 수가 최소다", () => {
    for (let needed = 1; needed <= 60; needed += 1) {
      // 모든 조합을 직접 세어 본다 (10구 0~6판 × 15구 0~4판)
      let best = { leftover: Infinity, packs: Infinity };
      for (let tens = 0; tens <= 6; tens += 1) {
        for (let fifteens = 0; fifteens <= 4; fifteens += 1) {
          const leftover = tens * 10 + fifteens * 15 - needed;
          if (leftover < 0) continue;
          const packs = tens + fifteens;
          if (
            leftover < best.leftover ||
            (leftover === best.leftover && packs < best.packs)
          ) {
            best = { leftover, packs };
          }
        }
      }
      const purchase = purchaseOf(needed, [10, 15]);
      const packCount = (purchase.packs ?? []).reduce(
        (sum, pack) => sum + pack.count,
        0,
      );
      expect(purchase.amount - needed, `${needed}개`).toBe(best.leftover);
      expect(packCount, `${needed}개`).toBe(best.packs);
    }
  });

  it("식단으로: 계란 13개(안심 6끼 + 연어 7끼)면 15구 1판을 산다", () => {
    const egg = quantityOf(week(PLAIN_DAY), "계란");
    expect(egg.neededAmount).toBe(13);
    expect(egg.purchase).toEqual({
      amount: 15,
      packs: [{ size: 15, count: 1 }],
    });
  });

  it("0개 → 계란 품목이 없다", () => {
    // 등심 점심, 차돌박이 숙주볶음 저녁, 셰이크 2스쿱 + 바나나: 계란이 없다
    const plan = week(["소고기 등심 + 밥", SNACK, "차돌박이 숙주볶음 + 밥"]);
    expect(itemOf(plan, "계란")).toBeUndefined();
  });
});

describe("B-16 4번: 구매 단위가 없는 재료는 필요량 그대로 산다", () => {
  it("양파 3개 → 3개, 마늘 20쪽 → 20쪽, 고기·생선 g, 숙주 봉, 바나나 개", () => {
    const plan = week(PLAIN_DAY, {
      mon: ["제육볶음 + 밥", SNACK, "연어 구이 + 밥"],
      tue: ["돼지 목살 구이 + 밥", SNACK, "연어 구이 + 밥"],
      wed: ["두부 김치찌개 + 밥", SNACK, "연어 구이 + 밥"],
      thu: ["소고기 안심 + 밥", SNACK, "차돌박이 숙주볶음 + 밥"],
      fri: ["소고기 안심 + 밥", SNACK, "돼지 목살 구이 + 밥"],
    });
    const expected: [string, number][] = [
      ["양파", 3],
      ["마늘", 20],
      ["목살", 710],
      ["연어", 900],
      ["차돌박이", 200],
      ["숙주", 1],
      ["바나나", 7],
    ];
    for (const [name, amount] of expected) {
      const item = quantityOf(plan, name);
      expect(item.neededAmount, name).toBe(amount);
      expect(item.purchase, name).toEqual({ amount, packs: null });
    }
  });

  it("purchaseOf: 묶음이 없으면 소수도 그대로다", () => {
    expect(purchaseOf(512.5, null)).toEqual({ amount: 512.5, packs: null });
  });

  it("purchaseOf: 필요량이 0 이하면 넘긴 쪽의 실수라 오류다", () => {
    expect(() => purchaseOf(0, [10, 15])).toThrow();
  });
});

describe("B-16 5번: 품목 한 줄에 필요량과 구매량이 둘 다 있다", () => {
  it("생성한 확정 식단 100개의 모든 일반 품목에 필요량과 구매량이 있고, 구매량은 필요량 이상이다", () => {
    for (const plan of GENERATED_PLANS) {
      for (const item of itemsOf(buildShoppingListView(inputOf(plan)))) {
        if (item.kind !== "quantity") continue;
        expect(item.neededAmount, item.name).toBeGreaterThan(0);
        expect(item.purchase.amount, item.name).toBeGreaterThanOrEqual(
          item.neededAmount,
        );
      }
    }
  });
});

// B2-25 뒤로 링크의 검색어는 늘 무게를 붙인 검색어다 (g 품목만, domain/coupang-weight.ts). v1처럼 무게 없이 만드는 옵션은 없앴다 (v2 회고 클린업).
describe("B-16 6번 [5장-6]: 모든 품목에 쿠팡 검색 링크가 있다", () => {
  const view = buildShoppingListView(inputOf(week(PLAIN_DAY)));

  it("목살 링크의 q 값을 URL 디코딩하면 '돼지 목살 구이용' 뒤에 필요량에 맞는 판매 무게가 붙는다", () => {
    const plan = week(PLAIN_DAY, {
      mon: ["제육볶음 + 밥", SNACK, "연어 구이 + 밥"],
    });
    const url = itemOf(plan, "목살")?.coupangUrl ?? "";
    expect(url.startsWith("https://www.coupang.com/np/search?q=")).toBe(true);
    expect(new URL(url).searchParams.get("q")).toBe("돼지 목살 구이용 300g");
    expect(decodeURIComponent(url.slice(url.indexOf("q=") + 2))).toBe(
      "돼지 목살 구이용 300g",
    );
  });

  it("상시 재고 품목을 포함한 모든 품목에 링크가 있고, 파라미터는 q 하나뿐이다", () => {
    const items = itemsOf(view);
    expect(items.some((item) => item.kind === "stock_check")).toBe(true);
    for (const item of items) {
      const url = new URL(item.coupangUrl);
      expect(`${url.origin}${url.pathname}`, item.name).toBe(
        "https://www.coupang.com/np/search",
      );
      expect([...url.searchParams.keys()], item.name).toEqual(["q"]);
      const ingredient = SEED_VIEW_INGREDIENTS.find(
        (row) => row.id === item.ingredientId,
      );
      expect(url.searchParams.get("q"), item.name).toBe(
        coupangQueryWithWeight({
          query: ingredient?.coupangQuery ?? "",
          ingredientName: item.name,
          item,
        }),
      );
    }
  });

  it("시드 검색어가 재료 이름과 다른 셋: 목살, 대구(또는 광어), 현미밥", () => {
    expect(seedViewQuery("대구(또는 광어)")).toBe("대구");
    expect(seedViewQuery("현미밥")).toBe("즉석 현미밥");
    expect(seedViewQuery("김치")).toBe("김치");
  });

  it("검색어에 &, =, + 같은 글자가 있어도 q 하나로 들어간다. 비어 있으면 재료 이름으로 찾는다", () => {
    const url = new URL(coupangSearchUrl("소금&후추 = 1+1", "소금·후추"));
    expect([...url.searchParams.keys()]).toEqual(["q"]);
    expect(url.searchParams.get("q")).toBe("소금&후추 = 1+1");
    expect(
      new URL(coupangSearchUrl("  ", "소금·후추")).searchParams.get("q"),
    ).toBe("소금·후추");
  });
});

function seedViewQuery(name: string): string | undefined {
  return SEED_VIEW_INGREDIENTS.find((row) => row.name === name)?.coupangQuery;
}

describe("B-16 7번 [5장-7]: 합산 내역은 어느 날 어느 끼니의 어느 메뉴에 얼마나 쓰이는지 날짜 순으로 보인다", () => {
  it("목살: 월 점심 제육볶음 180 g / 화 점심 돼지 목살 구이 200 g / 수 점심 두부 김치찌개 130 g", () => {
    const plan = week(PLAIN_DAY, {
      mon: ["제육볶음 + 밥", SNACK, "연어 구이 + 밥"],
      tue: ["돼지 목살 구이 + 밥", SNACK, "연어 구이 + 밥"],
      wed: ["두부 김치찌개 + 밥", SNACK, "연어 구이 + 밥"],
    });
    const pork = quantityOf(plan, "목살");
    expect(pork.usages).toEqual([
      {
        date: "2026-11-30",
        weekday: "mon",
        slot: "lunch",
        recipeName: "제육볶음 + 밥",
        amount: 180,
        twoMeals: false,
      },
      {
        date: "2026-12-01",
        weekday: "tue",
        slot: "lunch",
        recipeName: "돼지 목살 구이 + 밥",
        amount: 200,
        twoMeals: false,
      },
      {
        date: "2026-12-02",
        weekday: "wed",
        slot: "lunch",
        recipeName: "두부 김치찌개 + 밥",
        amount: 130,
        twoMeals: false,
      },
    ]);
    expect(pork.unit).toBe("g");
  });

  it("양파: 월 점심 제육볶음 1개 / 수 점심 두부 김치찌개 1개 / 목 저녁 차돌박이 숙주볶음 1개", () => {
    const plan = week(PLAIN_DAY, {
      mon: ["제육볶음 + 밥", SNACK, "연어 구이 + 밥"],
      wed: ["두부 김치찌개 + 밥", SNACK, "연어 구이 + 밥"],
      thu: ["소고기 안심 + 밥", SNACK, "차돌박이 숙주볶음 + 밥"],
    });
    expect(usageLines(quantityOf(plan, "양파"))).toEqual([
      "mon lunch 제육볶음 + 밥 1",
      "wed lunch 두부 김치찌개 + 밥 1",
      "thu dinner 차돌박이 숙주볶음 + 밥 1",
    ]);
  });

  it("같은 날에는 점심, 간식, 저녁 순서다. 넘겨준 칸의 순서가 섞여 있어도 같다", () => {
    const plan = week(PLAIN_DAY);
    const shuffled: WeekPlan = {
      ...plan,
      items: [...plan.items].reverse(),
    };
    const egg = quantityOf(shuffled, "계란");
    expect(egg.usages.slice(0, 2).map((usage) => usage.slot)).toEqual([
      "lunch",
      "dinner",
    ]);
    expect(egg.usages.map((usage) => usage.date)).toEqual(
      [...egg.usages.map((usage) => usage.date)].sort(),
    );
    expect(egg.usages).toEqual(quantityOf(plan, "계란").usages);
  });

  it("외식·스킵·치팅 칸은 내역에 없다. 내역의 분량을 더하면 필요량이다", () => {
    const plan = week(PLAIN_DAY, {
      wed: ["skip", SNACK, "eat_out"],
    });
    const rice = quantityOf(plan, "현미밥");
    expect(rice.usages.map((usage) => usage.weekday)).not.toContain("wed");
    expect(rice.usages).toHaveLength(11);
    for (const generated of GENERATED_PLANS.slice(0, 20)) {
      for (const item of itemsOf(buildShoppingListView(inputOf(generated)))) {
        if (item.kind !== "quantity") continue;
        const sum = item.usages.reduce(
          (total, usage) => total + (usage.amount ?? 0),
          0,
        );
        expect(Math.round(sum * 100) / 100, item.name).toBe(item.neededAmount);
      }
    }
  });
});

describe("B-16 9번: 상시 재고 품목의 합산 내역", () => {
  const plan = week(PLAIN_DAY, {
    mon: ["제육볶음 + 밥", SNACK, "연어 구이 + 밥"],
  });
  const items = itemsOf(buildShoppingListView(inputOf(plan)));
  const byName = (name: string) => items.find((item) => item.name === name);

  it("김치: 쓰인 끼니가 날짜 순으로 있고 줄마다 분량이 없다 (월 점심 제육볶음 + 밥)", () => {
    const kimchi = byName("김치");
    expect(kimchi?.kind).toBe("stock_check");
    expect(kimchi?.unit).toBeNull();
    expect(kimchi?.usages[0]).toEqual({
      date: "2026-11-30",
      weekday: "mon",
      slot: "lunch",
      recipeName: "제육볶음 + 밥",
      amount: null,
      twoMeals: false,
    });
    // 점심 6끼 + 저녁 7끼에 전부 김치가 든다
    expect(kimchi?.usages).toHaveLength(13);
    expect(kimchi?.usages.every((usage) => usage.amount === null)).toBe(true);
  });

  it("단백질 파우더처럼 분량이 있는 상시 재고 품목은 내역에 분량과 단위가 있다 (월 간식 셰이크 2스쿱 + 바나나 2스쿱)", () => {
    const powder = byName("단백질 파우더");
    expect(powder?.kind).toBe("stock_check");
    expect(powder?.unit).toBe("스쿱");
    expect(powder?.usages[0]).toEqual({
      date: "2026-11-30",
      weekday: "mon",
      slot: "snack",
      recipeName: "셰이크 2스쿱 + 바나나",
      amount: 2,
      twoMeals: false,
    });
    expect(powder?.usages).toHaveLength(7);
  });

  it("식단에 쓰이지 않은 상시 재고 품목의 내역은 0줄이다", () => {
    // 고추장은 제육볶음과 오징어볶음에만 든다. 올리브유는 새우 볶음과 새우 + 두부에만 든다.
    expect(byName("고추장")?.usages).toHaveLength(1);
    expect(byName("올리브유")?.usages).toEqual([]);
    expect(byName("소금·후추")?.usages).toEqual([]);
  });

  it("상시 재고 품목에는 필요량과 구매량이 없다", () => {
    for (const item of items) {
      if (item.kind === "stock_check") {
        expect(item, item.name).not.toHaveProperty("purchase");
        expect(item, item.name).not.toHaveProperty("neededAmount");
      }
    }
  });
});

describe("B-16 8번: 코드에 쿠팡 API를 호출하는 코드가 없다 (SPEC 5장 쿠팡 연동 제약)", () => {
  const ROOT = process.cwd();
  const SOURCE_DIRS = ["app", "data", "db", "domain"];

  function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = resolve(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(path);
      return /\.(ts|tsx)$/.test(entry.name) && !entry.name.includes(".test.")
        ? [path]
        : [];
    });
  }

  const files = SOURCE_DIRS.flatMap((dir) => sourceFiles(resolve(ROOT, dir)));

  it("검사할 파일을 찾았다", () => {
    expect(files.length).toBeGreaterThan(20);
  });

  // v2 Q20 B(B2-23)로 재료별 쿠팡 상품 화면 주소를 저장한다. 저장하고 돌려줄 뿐 부르지 않는다 (아래 fetch 검사).
  // 그래서 받는 주소는 검색 링크, 상품 화면(/vp/products, 모바일 /vm/products), 경로 없는 호스트 이름뿐이다.
  const ALLOWED_COUPANG =
    /^(?:www\.coupang\.com\/np\/search|(?:www\.|m\.)?coupang\.com(?:\/v[pm]\/products\/|(?![/.\w])))/;

  it("쿠팡 주소는 검색 링크(www.coupang.com/np/search)와 상품 화면 주소(B2-23)뿐이고, 쿠팡 파트너스 API 주소가 없다", () => {
    for (const path of files) {
      const source = readFileSync(path, "utf8");
      for (const match of source.matchAll(
        /[a-z0-9.-]*coupang\.com[^\s"'`]*/gi,
      )) {
        expect(match[0], path).toMatch(ALLOWED_COUPANG);
      }
      expect(source, path).not.toMatch(/partners|api-gateway|openapi/i);
    }
  });

  it("쿠팡 링크를 만드는 파일은 밖으로 요청을 보내지 않는다 (fetch, http 모듈 없음)", () => {
    for (const path of files) {
      const source = readFileSync(path, "utf8");
      if (!/coupang/i.test(source)) continue;
      expect(source, path).not.toMatch(/\bfetch\(|node:https?|XMLHttpRequest/);
    }
  });
});

describe("장보기 화면 값: 체크 상태와 과거 주 여부 (B-17 7번이 B-16으로 옮겨 옴)", () => {
  it("체크된 재료 id의 품목만 haveAtHome이 참이고, 품목은 제자리에 그대로 있다", () => {
    const plan = week(PLAIN_DAY);
    const salmon = seedIngredient("연어").id;
    const kimchi = seedIngredient("김치").id;
    const unchecked = itemsOf(buildShoppingListView(inputOf(plan)));
    const checked = itemsOf(
      buildShoppingListView(
        inputOf(plan, { checkedIngredientIds: [salmon, kimchi] }),
      ),
    );
    expect(checked.map((item) => item.name)).toEqual(
      unchecked.map((item) => item.name),
    );
    for (const item of checked) {
      expect(item.haveAtHome, item.name).toBe(
        item.ingredientId === salmon || item.ingredientId === kimchi,
      );
    }
    expect(unchecked.every((item) => !item.haveAtHome)).toBe(true);
  });

  it("체크된 재료가 식단에서 사라져 목록에 없어도 오류 없이 무시된다 (B-17 5번)", () => {
    const plan = week(PLAIN_DAY);
    const pork = seedIngredient("목살").id;
    const items = itemsOf(
      buildShoppingListView(inputOf(plan, { checkedIngredientIds: [pork] })),
    );
    expect(items.find((item) => item.ingredientId === pork)).toBeUndefined();
    expect(items.every((item) => !item.haveAtHome)).toBe(true);
  });

  it("주의 period와 weeksFromToday가 온다 (과거 주는 보기 전용, L4)", () => {
    const plan = week(PLAIN_DAY);
    const at = (today: string) =>
      buildShoppingListView(inputOf(plan, { today }));
    expect(at(TODAY)).toMatchObject({ period: "current", weeksFromToday: 0 });
    expect(at("2026-12-07")).toMatchObject({
      period: "past",
      weeksFromToday: -1,
    });
    expect(at("2026-11-29")).toMatchObject({
      period: "future",
      weeksFromToday: 1,
    });
    // 과거 주여도 목록과 체크 상태는 그대로 온다 (B-17 7번)
    const past = buildShoppingListView(
      inputOf(plan, {
        today: "2026-12-16",
        checkedIngredientIds: [seedIngredient("연어").id],
      }),
    );
    expect(past.period).toBe("past");
    expect(itemsOf(past).find((item) => item.name === "연어")?.haveAtHome).toBe(
      true,
    );
  });

  it("확정된 식단이 없으면(없음, 초안) list가 null이고 주의 값은 온다", () => {
    const plan = week(PLAIN_DAY);
    const none = buildShoppingListView(inputOf(plan, { saved: null }));
    expect(none).toEqual({
      weekStart: WEEK_START,
      today: TODAY,
      period: "current",
      weeksFromToday: 0,
      list: null,
    });
    const draft = buildShoppingListView(
      inputOf(plan, { saved: { status: "draft", plan } }),
    );
    expect(draft.list).toBeNull();
  });

  it("다른 주의 식단을 넘기면 넘긴 쪽의 실수라 오류다", () => {
    const plan = week(PLAIN_DAY);
    expect(() =>
      buildShoppingListView(inputOf(plan, { weekStart: "2026-12-07" })),
    ).toThrow();
  });
});
