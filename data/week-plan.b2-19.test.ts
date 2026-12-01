import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type DaySpec,
  insertWeekPlan,
} from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { TEST_OWNER } from "../db/testing/test-owner.ts";
import type { Weekday } from "../domain/settings.ts";
import { saveMealRating } from "./meal-rating.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";
import { menuOf } from "./testing/week-cells.ts";
import { getWeekPlanView, regenerateWeekPlan } from "./week-plan.ts";

// B2-19 13번 (v2 Q61 A): 새로 짜기의 keepPastDays. 오늘보다 앞선 날의 칸과 평가는 그대로, 오늘과 그 뒤만 새로 짠다.

const TODAY = "2026-12-02"; // 수요일
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";
const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";

const DAYS: Record<Weekday, DaySpec> = {
  mon: ["소고기 안심 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
  tue: ["두부 김치찌개 + 밥", APPLE_2, "연어 구이 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["두부 김치찌개 + 밥", APPLE_2, "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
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

const at = { today: TODAY };

function cellsBefore(menu: Record<string, string>, date: string) {
  return Object.fromEntries(
    Object.entries(menu).filter(([key]) => key.slice(0, 10) < date),
  );
}

describe("B2-19 13번: keepPastDays (v2 Q61 A)", () => {
  it("오늘이 수요일이면 월·화 여섯 칸과 그 평가가 그대로이고, 수~일만 바뀔 수 있다 (시드 1~10)", async () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: DAYS });
      await saveMealRating(
        TEST_OWNER,
        { date: "2026-11-30", slot: "lunch", rating: "again" },
        test.db,
        at,
      );
      await saveMealRating(
        TEST_OWNER,
        { date: "2026-12-01", slot: "dinner", rating: "meh" },
        test.db,
        at,
      );
      const before = await getWeekPlanView(TEST_OWNER, THIS_WEEK, test.db, at);

      expect(
        await regenerateWeekPlan(
          TEST_OWNER,
          THIS_WEEK,
          test.db,
          { ...at, seed },
          { keepPastDays: true },
        ),
      ).toMatchObject({ ok: true });

      const after = await getWeekPlanView(TEST_OWNER, THIS_WEEK, test.db, at);
      expect(cellsBefore(menuOf(after), TODAY)).toEqual(
        cellsBefore(menuOf(before), TODAY),
      );
      const ratings = after.plan?.days
        .slice(0, 2)
        .flatMap((day) => day.meals.map((meal) => meal.rating));
      expect(ratings).toEqual(["again", null, null, null, null, "meh"]);
    }
  });

  it("옵션이 없으면(화면의 새로 짜기 버튼) 지금처럼 월·화도 새로 짤 수 있다: 같은 시드면 옵션 거짓과 같은 결과", async () => {
    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: DAYS });
    await regenerateWeekPlan(TEST_OWNER, THIS_WEEK, test.db, {
      ...at,
      seed: 5,
    });
    const plain = menuOf(
      await getWeekPlanView(TEST_OWNER, THIS_WEEK, test.db, at),
    );

    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: DAYS });
    await regenerateWeekPlan(
      TEST_OWNER,
      THIS_WEEK,
      test.db,
      { ...at, seed: 5 },
      { keepPastDays: false },
    );
    expect(
      menuOf(await getWeekPlanView(TEST_OWNER, THIS_WEEK, test.db, at)),
    ).toEqual(plain);
  });

  it("미래 주(오늘보다 앞선 날이 없음)는 옵션이 있어도 없을 때와 같은 식단이다", async () => {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    await regenerateWeekPlan(TEST_OWNER, NEXT_WEEK, test.db, {
      ...at,
      seed: 9,
    });
    const plain = menuOf(
      await getWeekPlanView(TEST_OWNER, NEXT_WEEK, test.db, at),
    );

    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    await regenerateWeekPlan(
      TEST_OWNER,
      NEXT_WEEK,
      test.db,
      { ...at, seed: 9 },
      { keepPastDays: true },
    );
    expect(
      menuOf(await getWeekPlanView(TEST_OWNER, NEXT_WEEK, test.db, at)),
    ).toEqual(plain);
  });

  it("오늘이 월요일(이번 주 첫날)이면 그대로 둘 날이 없다", async () => {
    const monday = { today: THIS_WEEK };
    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: DAYS });
    await regenerateWeekPlan(TEST_OWNER, THIS_WEEK, test.db, {
      ...monday,
      seed: 4,
    });
    const plain = menuOf(
      await getWeekPlanView(TEST_OWNER, THIS_WEEK, test.db, monday),
    );

    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: DAYS });
    await regenerateWeekPlan(
      TEST_OWNER,
      THIS_WEEK,
      test.db,
      { ...monday, seed: 4 },
      { keepPastDays: true },
    );
    expect(
      menuOf(await getWeekPlanView(TEST_OWNER, THIS_WEEK, test.db, monday)),
    ).toEqual(plain);
  });
});
