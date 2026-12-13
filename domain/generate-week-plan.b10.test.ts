import { describe, expect, it } from "vitest";
import { distanceFromStandard } from "./day-verdict.ts";
import type { PoolRecipe } from "./recipe.ts";
import {
  DEFAULT_SETTINGS,
  generateForSeeds,
  generateRepeatedly,
  SEEDS,
} from "./testing/generation-fixtures.ts";
import {
  countWeekProteins,
  dayOf,
  findRepeatedMenus,
  findSameProteinDays,
  findWrongSlotMeals,
  readWeek,
} from "./testing/read-week.ts";
import {
  deactivate,
  keepOnly,
  LEGACY_SEED_POOL,
  SEED_POOL,
} from "./testing/seed-pool.ts";

// B-10 규칙 6(가벼운 저녁)과 규칙끼리 충돌할 때의 동작.
// B3-82 (decisions 462행): 우선순위가 반드시 지킬 것 > 10 > 9 > 5 > 4 > 6 > 평가로 바뀌었다.
// 시드 풀의 해산물 메뉴는 이름으로 5개라 규칙 10이 해산물 5회를 강제한다 (B-09 테스트 머리 참고).
// 규칙 5가 4·6을 이기는지 보는 테스트는, 그 메뉴를 규칙 10의 대상에서 빼야(평가 "별로"가 더 많음, Q-V3-63 A) 옛 뜻이 남는다.
// 7번(v1 docs/api.md, 지금 docs/archive/api.md에 우선순위가 적혀 있다)은 문서 검사였고 v1 문서를 archive로 옮기며 뺐다 (v2 회고 클린업).

const LIGHT_DINNERS = ["닭가슴살 스테이크 + 밥", "대구 구이 + 밥"];

const weeks = generateRepeatedly().map(({ plan }) => readWeek(plan, SEED_POOL));

/** 점심에만 두는 칼로리가 아주 낮은 두부. 이 점심이 든 날은 어떤 저녁·간식으로도 칼로리가 모자란다. */
const LOW_KCAL_TOFU: PoolRecipe = {
  id: 999,
  name: "저칼로리 두부",
  meal: "lunch",
  mainProtein: "tofu",
  kcal: 100,
  proteinG: 5,
  isActive: true,
};
const LOW_KCAL_TOFU_POOL = [
  ...deactivate(LEGACY_SEED_POOL, "두부 김치찌개 + 밥"),
  LOW_KCAL_TOFU,
];

/** 치팅을 토요일 저녁으로 옮겨 일요일이 판정 대상 날이 되고, 기준 칼로리가 1,950인 설정. */
const SUNDAY_JUDGED_1950 = {
  ...DEFAULT_SETTINGS,
  dailyKcal: 1950,
  cheatWeekday: "sat",
  cheatSlot: "dinner",
} as const;

describe("B-10 1번 [규칙 6-가벼운 저녁]: 일요일 저녁은 가벼운 메뉴", () => {
  it('생성 반복 검사: 100개 모두 일요일 저녁이 "닭가슴살 스테이크 + 밥" 또는 "대구 구이 + 밥"이다', () => {
    for (const week of weeks) {
      expect(LIGHT_DINNERS).toContain(dayOf(week, "sun").dinner.recipe?.name);
    }
  });

  it("생성 반복 검사: 두 가벼운 메뉴가 모두 일요일 저녁에 나온다 (한쪽만 고르지 않는다)", () => {
    const sundayDinners = new Set(
      weeks.map((week) => dayOf(week, "sun").dinner.recipe?.name),
    );
    expect(sundayDinners).toEqual(new Set(LIGHT_DINNERS));
  });
});

describe("B-10 2번: 토요일 저녁이 닭가슴살이면 일요일 저녁은 대구다", () => {
  it('생성 반복 검사: 토요일 저녁이 "닭가슴살 스테이크 + 밥"으로 나온 식단의 일요일 저녁은 모두 "대구 구이 + 밥"이다', () => {
    const chickenOnSaturday = weeks.filter(
      (week) =>
        dayOf(week, "sat").dinner.recipe?.name === "닭가슴살 스테이크 + 밥",
    );

    expect(chickenOnSaturday.length).toBeGreaterThan(0);
    for (const week of chickenOnSaturday) {
      expect(dayOf(week, "sun").dinner.recipe?.name).toBe("대구 구이 + 밥");
    }
  });
});

describe("B-10 3번: 가벼운 저녁 레시피가 없으면 다른 저녁으로 채운다", () => {
  it("생성 반복 검사: 두 가벼운 저녁 레시피를 모두 비활성으로 두면 오류 없이 일요일 저녁이 다른 저녁 레시피로 채워진다", () => {
    const pool = deactivate(SEED_POOL, ...LIGHT_DINNERS);

    for (const { plan } of generateRepeatedly({ recipes: pool })) {
      const dinner = dayOf(readWeek(plan, pool), "sun").dinner.recipe;
      expect(["dinner", "lunch_dinner"]).toContain(dinner?.meal);
      expect(dinner?.isActive).toBe(true);
      expect(LIGHT_DINNERS).not.toContain(dinner?.name);
    }
  });
});

describe("B-10 4번: 치팅 요일을 바꿔도 가벼운 저녁은 일요일이다 (Q11)", () => {
  it("생성 반복 검사: 치팅을 토요일 저녁으로 바꿔도 100개 모두 일요일 저녁이 가벼운 메뉴다", () => {
    const moved = generateRepeatedly({
      settings: {
        ...DEFAULT_SETTINGS,
        cheatWeekday: "sat",
        cheatSlot: "dinner",
      },
    });

    for (const result of moved) {
      const week = readWeek(result.plan, SEED_POOL);
      expect(dayOf(week, "sat").dinner.kind).toBe("cheat");
      expect(LIGHT_DINNERS).toContain(dayOf(week, "sun").dinner.recipe?.name);
      // 일요일이 판정 대상 날이 됐으므로 가벼운 저녁을 넣고도 규칙 5를 지켜야 한다 (규칙 5 > 규칙 6).
      expect(result.missedDays).toEqual([]);
    }
  });
});

describe("B-10 5번: 기준을 맞추는 조합이 없으면 가장 가까운 조합으로 채우고 표시한다 (Q4)", () => {
  // 옮기기 전(v3 C-3 전) 시드 풀로 잰 값이다 (하루 최대 175 g). 옮긴 풀은 저녁 메뉴가 점심에도 와서 최대가 달라진다.
  const results = generateRepeatedly({
    recipes: LEGACY_SEED_POOL,
    settings: { ...DEFAULT_SETTINGS, dailyProteinG: 200 },
  });

  it("생성 반복 검사: 기준 단백질 200 g이어도 오류 없이 21칸이 채워진다 (치팅 1칸, 레시피 20칸)", () => {
    for (const { plan } of results) {
      expect(plan.items).toHaveLength(21);
      expect(plan.items.filter((item) => item.kind === "recipe")).toHaveLength(
        20,
      );
      expect(plan.items.filter((item) => item.kind === "cheat")).toHaveLength(
        1,
      );
    }
  });

  it('생성 반복 검사: 판정 대상 날(월~토)은 모두 "단백질 부족"이다 (하한 180 g, 시드 풀 하루 최대 175 g)', () => {
    // B3-82: 모든 메뉴를 넣느라(규칙 10) 칼로리까지 모자란 날이 함께 나올 수 있다. 단백질 부족은 늘 있다.
    for (const result of results) {
      const judged = result.days.filter(
        (day) => day.verdict.status !== "excluded",
      );
      expect(judged).toHaveLength(6);
      for (const day of judged) {
        expect(day.verdict.status).toBe("missed");
        expect(day.verdict.reasons).toContain("protein_low");
        expect(day.verdict.proteinG).toBeLessThanOrEqual(175);
      }
    }
  });

  it('생성 반복 검사: 결과에 "기준을 맞추지 못한 날" 목록이 날짜, 사유, 합계와 함께 들어 있다', () => {
    for (const result of results) {
      expect(result.missedDays.map((day) => day.date)).toEqual([
        "2026-11-30",
        "2026-12-01",
        "2026-12-02",
        "2026-12-03",
        "2026-12-04",
        "2026-12-05",
      ]);
      for (const day of result.missedDays) {
        expect(day.verdict.reasons).toContain("protein_low");
        expect(day.verdict.kcal).toBeGreaterThan(0);
      }
    }
  });

  it("생성 반복 검사: 가장 가까운 조합이다. 100개 식단의 벗어난 정도 합이 모두 같고, 단백질은 무작위로 고른 것보다 많다", () => {
    const weekProtein = (days: readonly { verdict: { proteinG: number } }[]) =>
      days.reduce((sum, day) => sum + day.verdict.proteinG, 0);
    // B3-82: 규칙 10을 지키는 식단들 가운데 규칙 5 비용(벗어난 정도 = 칼로리·단백질 비율의 합)이 가장 작은 것이다.
    // 칼로리와 단백질을 함께 재므로 비용이 같아도 단백질 합계만은 식단마다 조금 다를 수 있다.
    const standard = { ...DEFAULT_SETTINGS, dailyProteinG: 200 };
    const weekDistance = (
      days: readonly { verdict: { kcal: number; proteinG: number } }[],
    ) =>
      days.reduce(
        (sum, day) => sum + distanceFromStandard(day.verdict, standard),
        0,
      );
    expect(
      new Set(results.map((result) => weekDistance(result.missedDays))).size,
    ).toBe(1);

    const closest = new Set(
      results.map((result) => weekProtein(result.missedDays)),
    );

    // 기본 기준(165 g)으로 만든 식단은 단백질을 최대로 채우려 하지 않으므로 월~토 합계가 더 적다.
    const ordinary = generateRepeatedly({ recipes: LEGACY_SEED_POOL }).map(
      (result) =>
        weekProtein(result.days.filter((day) => day.verdict.status === "met")),
    );
    const closestProtein = Math.min(...closest);
    for (const protein of ordinary) {
      expect(closestProtein).toBeGreaterThanOrEqual(protein);
    }
    expect(closestProtein).toBeGreaterThan(Math.min(...ordinary));
  });

  it("기준을 맞출 수 있는 날이 있으면 그 날은 맞춘다 (못 맞추는 날의 수를 먼저 줄인다)", () => {
    // 기준 단백질 185 g(하한 166.5 g)은 시드 풀에서 일부 조합만 맞출 수 있다 (SPEC 2장).
    const partial = generateRepeatedly({
      settings: { ...DEFAULT_SETTINGS, dailyProteinG: 185 },
    });
    const missedCounts = new Set(
      partial.map((result) => result.missedDays.length),
    );

    expect(missedCounts.size).toBe(1);
    const [missed] = [...missedCounts];
    expect(missed).toBeLessThan(6);
  });
});

describe("B-10 6번: 기준을 맞출 수 없어도 규칙 1·2·3과 치팅 고정은 지킨다 (Q4)", () => {
  it("생성 반복 검사: 기준 단백질 200 g에서도 100개 모두 규칙 1·2·3과 치팅 고정을 지킨다", () => {
    const results = generateRepeatedly({
      settings: { ...DEFAULT_SETTINGS, dailyProteinG: 200 },
    });

    for (const { plan } of results) {
      const week = readWeek(plan, SEED_POOL);
      expect(findWrongSlotMeals(week)).toEqual([]);
      expect(findRepeatedMenus(week)).toEqual([]);
      expect(findSameProteinDays(week)).toEqual([]);
      expect(dayOf(week, "sun").lunch).toEqual({ kind: "cheat", recipe: null });
    }
  });
});

describe("B-10 설명: 규칙 5 > 규칙 4 > 규칙 6 순서로 포기한다 (Q4)", () => {
  it("규칙 5 > 규칙 4: 두부 레시피가 규칙 5를 깨야만 들어갈 수 있으면 두부를 넣지 않는다 (그 두부가 규칙 10 대상이 아닐 때)", () => {
    // 풀의 두부 레시피를 칼로리가 아주 낮은 것 하나로 바꾼다. 이 점심이 든 날은 어떤 저녁·간식으로도 칼로리가 모자란다.
    // 규칙 4는 두부가 1회 이상 나오기를 바라지만, 그러려면 규칙 5를 깨야 하므로 두부 쪽을 포기한다.
    // B3-82: 평가가 없으면 규칙 10이 이 두부를 1번 넣는다(아래 테스트). "별로"가 더 많아 대상에서 빠져야 옛 동작이다.
    // 옮기기 전(v3 C-3 전) 시드 풀로 만든 경우다 (저칼로리 두부를 점심에만 둔다)
    for (const result of generateForSeeds(SEEDS.slice(0, 20), {
      recipes: LOW_KCAL_TOFU_POOL,
      menuRatings: [{ name: LOW_KCAL_TOFU.name, again: 0, meh: 1 }],
    })) {
      const week = readWeek(result.plan, LOW_KCAL_TOFU_POOL);
      const count = countWeekProteins(week);
      expect(result.missedDays).toEqual([]);
      expect(count.tofu).toBe(0);
      // 규칙 4의 나머지와 규칙 6은 그대로 지킨다 (해산물은 규칙 10이 강제하는 5회).
      for (const protein of ["beef", "pork", "chicken"] as const) {
        expect(count[protein], protein).toBeGreaterThanOrEqual(1);
        expect(count[protein], protein).toBeLessThanOrEqual(4);
      }
      expect(count.seafood).toBe(5);
      expect(LIGHT_DINNERS).toContain(dayOf(week, "sun").dinner.recipe?.name);
    }
  });

  it("규칙 10 > 규칙 5 (B3-82): 평가가 없으면 규칙 5를 깨야만 들어가는 두부도 1번 넣고, 그 하루만 기준 벗어남으로 표시한다", () => {
    // 규칙 10을 지키는 식단들 가운데 규칙 5 비용을 가장 낮게 하는 길을 찾느라 한 번에 100ms쯤 걸려 시드 20개만 본다.
    for (const result of generateForSeeds(SEEDS.slice(0, 20), {
      recipes: LOW_KCAL_TOFU_POOL,
    })) {
      const week = readWeek(result.plan, LOW_KCAL_TOFU_POOL);
      const tofuDays = week.filter(
        (day) => day.lunch.recipe?.id === LOW_KCAL_TOFU.id,
      );
      expect(tofuDays).toHaveLength(1);
      expect(result.missedDays.map((day) => day.date)).toEqual([
        tofuDays[0].date,
      ]);
      expect(result.missedDays[0].verdict.reasons).toContain("kcal_low");
    }
  });

  it("규칙 5 > 규칙 6: 가벼운 저녁으로는 일요일 기준을 맞출 수 없으면 다른 저녁을 넣는다 (가벼운 저녁이 규칙 10 대상이 아닐 때)", () => {
    // 치팅을 토요일 저녁으로 옮기면 일요일이 판정 대상 날이 된다.
    // 기준 칼로리 1,950(하한 1,755 kcal)에서는 닭가슴살(655)이나 대구(625)에 어떤 점심·간식을 더해도 하한에 못 미친다.
    // B3-82: 둘 다 "별로"가 더 많아 규칙 10 대상에서 빠진 경우다. 칼로리가 낮은 다른 메뉴들은 규칙 10으로 들어가
    // 벗어난 날이 시드마다 2날 생긴다(어느 날인지는 시드에 따라 다르고 일요일일 때도 있다).
    const results = generateRepeatedly({
      settings: SUNDAY_JUDGED_1950,
      menuRatings: LIGHT_DINNERS.map((name) => ({ name, again: 0, meh: 1 })),
    });

    for (const result of results) {
      const sunday = dayOf(readWeek(result.plan, SEED_POOL), "sun");
      // 일요일 저녁이 가벼운 메뉴면 일요일이 하루 더 벗어나 3날이 된다. 규칙 5가 규칙 6보다 앞서 2날 쪽을 고른다.
      expect(result.missedDays).toHaveLength(2);
      expect(["dinner", "lunch_dinner"]).toContain(sunday.dinner.recipe?.meal);
      expect(LIGHT_DINNERS).not.toContain(sunday.dinner.recipe?.name);
    }
  });

  it("규칙 10 > 규칙 5 > 규칙 6 (B3-82): 가벼운 저녁 둘도 꼭 넣어야 하면, 벗어난 날 수가 가장 적은 식단들 가운데 일요일 저녁을 가벼운 메뉴로 둔다", () => {
    // 가벼운 저녁이 든 날은 기준을 못 맞추므로 어느 날이든 벗어난다. 벗어난 날 수가 같다면 그 날을 일요일로 두는 것이 규칙 6이다.
    for (const result of generateRepeatedly({ settings: SUNDAY_JUDGED_1950 })) {
      const sunday = dayOf(readWeek(result.plan, SEED_POOL), "sun");
      expect(result.missedDays).toHaveLength(3);
      expect(LIGHT_DINNERS).toContain(sunday.dinner.recipe?.name);
    }
  });

  it("규칙 4 > 규칙 6: 일요일 저녁에 닭가슴살을 넣으면 닭이 한 번 더 한도를 넘는 풀에서는 닭가슴살을 넣지 않는다", () => {
    // 점심이 닭 레시피 둘뿐이라 월~토 점심 6칸이 모두 닭이다 (이미 한도 4회를 2회 넘는다).
    // 일요일 저녁까지 닭가슴살이면 3회를 넘기게 되므로, 규칙 4를 덜 어기는 쪽(다른 저녁)을 고른다.
    const chickenLunch = (id: number): PoolRecipe => ({
      id,
      name: `닭 점심 ${id}`,
      meal: "lunch",
      mainProtein: "chicken",
      kcal: 700,
      proteinG: 55,
      isActive: true,
    });
    const pool = [
      ...keepOnly(deactivate(SEED_POOL, "대구 구이 + 밥"), "lunch"),
      chickenLunch(901),
      chickenLunch(902),
    ];

    for (const result of generateRepeatedly({ recipes: pool })) {
      const week = readWeek(result.plan, pool);
      expect(result.missedDays).toEqual([]);
      expect(countWeekProteins(week).chicken).toBe(6);
      expect(dayOf(week, "sun").dinner.recipe?.name).not.toBe(
        "닭가슴살 스테이크 + 밥",
      );
    }
  });

  it("조건을 지키는 한 주가 아주 드물어도 찾아낸다 (무작위로 뽑아서는 잘 나오지 않는 경우)", () => {
    // 점심은 소 10개와 두부 2개, 저녁은 돼지 10개와 닭 3개다.
    // 규칙 4를 지키려면 소 4회 이하, 돼지 4회 이하여야 해서 두부 점심 2개가 모두, 닭 저녁 3개가 모두 들어가야 한다.
    // 칸(13)보다 메뉴(25)가 많아 규칙 10은 서로 다른 13개를 넣으라고만 하고, 어느 13개인지는 규칙 4가 정한다.
    // 무작위로 고르면 대부분 소와 돼지로 채워진다.
    // B3-82 전에는 두부 1개·닭 1개를 2·3번씩 되풀이하는 풀이었다. 지금은 규칙 9·10이 규칙 4보다 앞서 되풀이 대신 메뉴 수를 늘렸다.
    const recipe = (
      id: number,
      meal: PoolRecipe["meal"],
      mainProtein: PoolRecipe["mainProtein"],
    ): PoolRecipe => ({
      id,
      name: `${meal} ${id}`,
      meal,
      mainProtein,
      kcal: meal === "snack" ? 300 : 700,
      proteinG: meal === "snack" ? 50 : 55,
      isActive: true,
    });
    const pool = [
      ...Array.from({ length: 10 }, (_, index) =>
        recipe(index + 1, "lunch", "beef"),
      ),
      recipe(11, "lunch", "tofu"),
      recipe(12, "lunch", "tofu"),
      ...Array.from({ length: 10 }, (_, index) =>
        recipe(index + 21, "dinner", "pork"),
      ),
      recipe(31, "dinner", "chicken"),
      recipe(32, "dinner", "chicken"),
      recipe(33, "dinner", "chicken"),
      recipe(41, "snack", null),
    ];

    for (const result of generateForSeeds(SEEDS.slice(0, 20), {
      recipes: pool,
    })) {
      const count = countWeekProteins(readWeek(result.plan, pool));
      expect(result.missedDays).toEqual([]);
      for (const protein of ["beef", "pork", "chicken", "tofu"] as const) {
        expect(count[protein], protein).toBeGreaterThanOrEqual(1);
        expect(count[protein], protein).toBeLessThanOrEqual(4);
      }
    }
  });
});
