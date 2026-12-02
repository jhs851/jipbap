import { asc } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { planItems, recipes, settings, weeklyPlans } from "../db/schema.ts";
import { seedUserDefaults } from "../db/seed/seed-database.ts";
import {
  createTestDatabase,
  type TestDatabase,
} from "../db/testing/test-database.ts";
import { insertApprovedUser, TEST_OWNER } from "../db/testing/test-owner.ts";
import { weekDates } from "../domain/date.ts";
import { DAY_SLOTS } from "../domain/plan.ts";
import { servesSlot } from "../domain/recipe.ts";
import { getSettings, saveSettings } from "./settings.ts";

// B-05 설정 기본값과 저장. 메모리 DB(PGlite)에 마이그레이션과 시드를 적용한 뒤 검사한다.
// 입력 검증의 경우별 검사(3·4번)는 domain/settings-input.test.ts에 있다.
// 기대값(1800, 165, 일요일, 점심)은 docs/tickets.md B-05 1번에서 옮겨 적었다.

let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
  await insertApprovedUser(test.db, TEST_OWNER);
});

afterAll(async () => {
  await test.close();
});

const DEFAULTS = {
  dailyKcal: 1800,
  dailyProteinG: 165,
  cheatWeekday: "sun",
  cheatSlot: "lunch",
};

describe("B-05 1번: 설정 기본값", () => {
  it("시드를 넣기 전에는 설정이 없어서 읽으면 오류가 난다", async () => {
    await expect(getSettings(TEST_OWNER, test.db)).rejects.toThrow(
      "설정이 없습니다",
    );
  });

  it("시드 직후 설정을 읽으면 daily_kcal 1800, daily_protein_g 165, 치팅 일요일 점심이다", async () => {
    const seeded = await seedUserDefaults(test.db, TEST_OWNER);

    expect(seeded.settingsAdded).toBe(true);
    expect(await getSettings(TEST_OWNER, test.db)).toEqual(DEFAULTS);
  });

  it("화면에 넘기는 값은 네 항목뿐이다 (주인 id를 넘기지 않는다, R1)", async () => {
    expect(Object.keys(await getSettings(TEST_OWNER, test.db)).sort()).toEqual([
      "cheatSlot",
      "cheatWeekday",
      "dailyKcal",
      "dailyProteinG",
    ]);
  });
});

describe("B-05 2번: 저장하고 다시 읽기", () => {
  it("daily_kcal을 2000으로 저장하고 다시 읽으면 2000이다", async () => {
    const result = await saveSettings(
      TEST_OWNER,
      { ...DEFAULTS, dailyKcal: 2000 },
      test.db,
    );

    expect(result).toEqual({
      ok: true,
      settings: { ...DEFAULTS, dailyKcal: 2000 },
    });
    expect(await getSettings(TEST_OWNER, test.db)).toEqual({
      ...DEFAULTS,
      dailyKcal: 2000,
    });
  });

  it("네 항목을 모두 바꿔 저장할 수 있고, 설정 줄은 여전히 하나다", async () => {
    const changed = {
      dailyKcal: 2200,
      dailyProteinG: 180,
      cheatWeekday: "sat",
      cheatSlot: "dinner",
    };
    await saveSettings(TEST_OWNER, changed, test.db);

    expect(await getSettings(TEST_OWNER, test.db)).toEqual(changed);
    expect(await test.db.select().from(settings)).toHaveLength(1);
  });

  it("폼에서 온 글자 값으로도 저장된다", async () => {
    await saveSettings(
      TEST_OWNER,
      { ...DEFAULTS, dailyKcal: "1900", dailyProteinG: "170" },
      test.db,
    );
    expect(await getSettings(TEST_OWNER, test.db)).toEqual({
      ...DEFAULTS,
      dailyKcal: 1900,
      dailyProteinG: 170,
    });
  });

  it("시드를 다시 돌려도 저장한 설정이 기본값으로 되돌아가지 않는다", async () => {
    await saveSettings(TEST_OWNER, { ...DEFAULTS, dailyKcal: 2000 }, test.db);
    const again = await seedUserDefaults(test.db, TEST_OWNER);

    expect(again.settingsAdded).toBe(false);
    expect((await getSettings(TEST_OWNER, test.db)).dailyKcal).toBe(2000);
  });
});

describe("B-05 3번: 잘못된 값은 저장되지 않고 어느 항목이 잘못됐는지 알려준다", () => {
  it("범위 밖, 정수 아님, 숫자 아님, 빈 값은 저장되지 않는다", async () => {
    await saveSettings(TEST_OWNER, DEFAULTS, test.db);

    for (const dailyKcal of [0, -1, 999, 5001, 1800.5, "abc", "", null]) {
      const result = await saveSettings(
        TEST_OWNER,
        { ...DEFAULTS, dailyKcal },
        test.db,
      );
      expect(result.ok, String(dailyKcal)).toBe(false);
    }
    for (const dailyProteinG of [-1, 29, 401, 165.5, "abc", ""]) {
      const result = await saveSettings(
        TEST_OWNER,
        { ...DEFAULTS, dailyProteinG },
        test.db,
      );
      expect(result.ok, String(dailyProteinG)).toBe(false);
    }
    expect(await getSettings(TEST_OWNER, test.db)).toEqual(DEFAULTS);
  });

  it("거절 결과에는 항목 이름과 오류 코드가 들어 있다 (문구가 아니다, R4)", async () => {
    const result = await saveSettings(
      TEST_OWNER,
      { ...DEFAULTS, dailyKcal: "", dailyProteinG: 401 },
      test.db,
    );

    expect(result).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [
        { field: "dailyKcal", code: "required" },
        { field: "dailyProteinG", code: "out_of_range" },
      ],
    });
  });

  it("한 항목만 잘못돼도 다른 항목까지 저장되지 않는다", async () => {
    await saveSettings(TEST_OWNER, DEFAULTS, test.db);
    await saveSettings(
      TEST_OWNER,
      { ...DEFAULTS, dailyKcal: 2500, dailyProteinG: 9999 },
      test.db,
    );

    expect(await getSettings(TEST_OWNER, test.db)).toEqual(DEFAULTS);
  });

  it("경계값 1,000과 5,000, 30과 400은 저장된다", async () => {
    for (const [dailyKcal, dailyProteinG] of [
      [1000, 30],
      [5000, 400],
    ]) {
      const result = await saveSettings(
        TEST_OWNER,
        { ...DEFAULTS, dailyKcal, dailyProteinG },
        test.db,
      );
      expect(result.ok).toBe(true);
      expect(await getSettings(TEST_OWNER, test.db)).toEqual({
        ...DEFAULTS,
        dailyKcal,
        dailyProteinG,
      });
    }
  });
});

describe("B-05 4번: 치팅 끼니는 점심·저녁만 (Q11)", () => {
  it("cheat_slot에 간식을 저장하려 하면 거절되고 저장되지 않는다", async () => {
    await saveSettings(TEST_OWNER, DEFAULTS, test.db);
    const result = await saveSettings(
      TEST_OWNER,
      { ...DEFAULTS, cheatSlot: "snack" },
      test.db,
    );

    expect(result).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "cheatSlot", code: "invalid_choice" }],
    });
    expect((await getSettings(TEST_OWNER, test.db)).cheatSlot).toBe("lunch");
  });
});

describe("B-05 6번: 설정을 바꿔도 저장된 식단은 그대로다 (Q11)", () => {
  // 여기서는 표에 직접 넣고 표에서 직접 읽는다.
  // 식단 불러오기 함수로 "다시 불러오면 21칸이 같다"를 보는 검사는 data/week-plan.b13.test.ts의 "B-05 6번"에 있다.
  async function readPlanItems() {
    return test.db
      .select()
      .from(planItems)
      .orderBy(asc(planItems.date), asc(planItems.slot));
  }

  it("설정 네 항목을 모두 바꿔 저장해도 plan_items 21칸과 weekly_plans가 바뀌지 않는다", async () => {
    await saveSettings(TEST_OWNER, DEFAULTS, test.db);
    const pool = await test.db.select().from(recipes);
    const [plan] = await test.db
      .insert(weeklyPlans)
      .values({ userId: TEST_OWNER, weekStart: "2026-11-30" })
      .returning();
    if (plan === undefined) throw new Error("식단을 넣지 못했다");
    await test.db.insert(planItems).values(
      weekDates("2026-11-30").flatMap((date) =>
        DAY_SLOTS.map((slot) => {
          const isCheat = date === "2026-12-06" && slot === "lunch";
          const recipe = pool.find((candidate) =>
            servesSlot(candidate.meal, slot),
          );
          return {
            planId: plan.id,
            date,
            slot,
            kind: isCheat ? ("cheat" as const) : ("recipe" as const),
            recipeId: isCheat ? null : (recipe?.id ?? null),
          };
        }),
      ),
    );
    const itemsBefore = await readPlanItems();
    const plansBefore = await test.db.select().from(weeklyPlans);
    expect(itemsBefore).toHaveLength(21);

    const result = await saveSettings(
      TEST_OWNER,
      {
        dailyKcal: 2000,
        dailyProteinG: 200,
        cheatWeekday: "sat",
        cheatSlot: "dinner",
      },
      test.db,
    );

    expect(result.ok).toBe(true);
    expect(await readPlanItems()).toEqual(itemsBefore);
    expect(await test.db.select().from(weeklyPlans)).toEqual(plansBefore);
  });
});
