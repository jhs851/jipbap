import { describe, expect, it } from "vitest";
import { countStandardDayCombos, previewHide } from "./daily-combos.ts";
import { type MainProtein, type PoolRecipe, servesSlot } from "./recipe.ts";
import { deactivate, SEED_POOL, seedRecipe } from "./testing/seed-pool.ts";

// B3-22 4~7번 기준 조합 수. 시드 19개·하루 1,800 kcal·165 g (SPEC 2장 기본값), 끼니 고르기(B3-23) 뒤.
// 값은 이 함수로 센 값이고 v3-plan 7.2 가-2의 be 계산(C-3 뒤 141, 전체 416)과 같다.

const STANDARD = { dailyKcal: 1800, dailyProteinG: 165 };
const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";

/** 규칙 3만 지키는 (점심, 저녁, 간식) 조합의 수 ("전체"). 규칙 5(기준 충족)는 보지 않는다. */
function countAllRule3Combos(pool: readonly PoolRecipe[]): number {
  const active = pool.filter((recipe) => recipe.isActive);
  const lunches = active.filter((r) => servesSlot(r.meal, "lunch"));
  const dinners = active.filter((r) => servesSlot(r.meal, "dinner"));
  const snacks = active.filter((r) => r.meal === "snack");
  let count = 0;
  for (const lunch of lunches) {
    for (const dinner of dinners) {
      if (lunch.mainProtein !== dinner.mainProtein) count += snacks.length;
    }
  }
  return count;
}

describe("B3-22 5번: 시드 19개의 기준 조합 수", () => {
  it("지금 값은 141이다 (규칙 3만 지키는 전체는 416)", () => {
    expect(countStandardDayCombos(SEED_POOL, STANDARD)).toBe(141);
    expect(countAllRule3Combos(SEED_POOL)).toBe(416);
  });

  it.each([
    ["lunch", "오징어볶음 + 밥", 121],
    ["lunch", "돼지 목살 구이 + 밥", 120],
    ["dinner", "닭가슴살 스테이크 + 밥", 104],
    ["dinner", "차돌박이 숙주볶음 + 밥", 131],
    ["snack", BANANA_2, 70],
    ["snack", "셰이크 1스쿱 + 바나나", 140],
  ] as const)("%s %s를 숨기면 141 → %i", (slot, name, after) => {
    expect(previewHide(SEED_POOL, seedRecipe(slot, name).id, STANDARD)).toEqual(
      { current: 141, afterHide: after },
    );
  });

  it("0이 되는 경우 (C-3 뒤, be가 찾음): 셰이크 2스쿱 간식 둘을 숨기면 3이고, 저녁만인 소고기 등심을 숨기면 0이다", () => {
    const pool = deactivate(SEED_POOL, BANANA_2, APPLE_2);
    expect(countStandardDayCombos(pool, STANDARD)).toBe(3);
    expect(
      previewHide(pool, seedRecipe("dinner", "소고기 등심 + 밥").id, STANDARD),
    ).toEqual({ current: 3, afterHide: 0 });
  });

  it("이미 숨긴(새로 고를 수 없는) 레시피면 지금 값과 숨긴 뒤 값이 같다", () => {
    const pool = deactivate(SEED_POOL, "오징어볶음 + 밥");
    expect(
      previewHide(pool, seedRecipe("lunch", "오징어볶음 + 밥").id, STANDARD),
    ).toEqual({ current: 121, afterHide: 121 });
  });
});

describe("B3-22 6번: 하루 기준과 비활성", () => {
  it("하루 기준을 바꾸면 새 기준으로 다시 센다 (단백질 200 g이면 2, 210 g이면 0)", () => {
    expect(
      countStandardDayCombos(SEED_POOL, {
        dailyKcal: 1800,
        dailyProteinG: 200,
      }),
    ).toBe(2);
    expect(
      countStandardDayCombos(SEED_POOL, {
        dailyKcal: 1800,
        dailyProteinG: 210,
      }),
    ).toBe(0);
    expect(
      countStandardDayCombos(SEED_POOL, {
        dailyKcal: 2500,
        dailyProteinG: 165,
      }),
    ).not.toBe(141);
  });

  it("비활성 레시피는 세지 않는다 (숨긴 레시피도 풀에서 비활성으로 온다)", () => {
    expect(
      countStandardDayCombos(deactivate(SEED_POOL, BANANA_2), STANDARD),
    ).toBe(70);
  });

  it("간식이 하나도 없으면 0이다", () => {
    expect(
      countStandardDayCombos(
        SEED_POOL.filter((recipe) => recipe.meal !== "snack"),
        STANDARD,
      ),
    ).toBe(0);
  });
});

describe("B3-22 7번 (경계): 점심·저녁 각 50개·간식 10개", () => {
  it("api-v3 6.2에 적은 한도(200 ms) 안에 센다", () => {
    const proteins: MainProtein[] = [
      "beef",
      "pork",
      "chicken",
      "seafood",
      "tofu",
    ];
    let id = 0;
    const make = (
      meal: PoolRecipe["meal"],
      i: number,
      mainProtein: MainProtein | null,
      kcal: number,
      proteinG: number,
    ): PoolRecipe => {
      id += 1;
      return {
        id,
        name: `${meal}${i}`,
        meal,
        mainProtein,
        kcal,
        proteinG,
        isActive: true,
      };
    };
    const pool = [
      ...Array.from({ length: 50 }, (_, i) =>
        make("lunch", i, proteins[i % 5] ?? "beef", 600 + i * 4, 45 + (i % 20)),
      ),
      ...Array.from({ length: 50 }, (_, i) =>
        make(
          "dinner",
          i,
          proteins[(i + 2) % 5] ?? "beef",
          600 + i * 3,
          45 + (i % 20),
        ),
      ),
      ...Array.from({ length: 10 }, (_, i) =>
        make("snack", i, null, 200 + i * 15, 25 + i * 3),
      ),
    ];
    const started = performance.now();
    const result = previewHide(pool, 1, STANDARD);
    const elapsed = performance.now() - started;
    expect(result.current).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(200);
  });
});
