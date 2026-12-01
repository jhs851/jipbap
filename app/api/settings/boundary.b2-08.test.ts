import { describe, expect, it, vi } from "vitest";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../data/testing/route-test-database.ts";
import { regenerateWeekPlan } from "../../../data/week-plan.ts";
import type { WeekPlanSuccess } from "../../../domain/api-responses.ts";
import type { MealView } from "../../../domain/week-plan-view.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../_shared/testing/route-request.ts";

// B2-08 5번 (구현 뒤 추가된 조건): 치팅을 외식으로 표시해 둔 칸 쪽으로 옮긴다. 이미 저장된 식단은 그대로이고
// 다음 생성부터 반영된다 (SPEC 3장 "설정 변경"). 실제 route.ts의 PUT /api/settings와 GET 식단을 부른다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { PUT } = await import("./route.ts");
const { GET } = await import("../weeks/[weekStart]/plan/route.ts");
const { DELETE: RELEASE, PUT: MARK } = await import(
  "../meals/[date]/[slot]/out/route.ts"
);

const TODAY = "2026-12-02";
const NEXT_WEEK = "2026-12-07";
const WED = "2026-12-09";
const SUN = "2026-12-13";
const BANANA_2 = "셰이크 2스쿱 + 바나나";

/** 다음 주 초안. 수요일 저녁이 외식, 일요일 점심이 치팅(설정 기본값)이다. */
const DAYS: WeekDays = {
  mon: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
  tue: ["소고기 안심 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
  wed: ["오징어볶음 + 밥", BANANA_2, "eat_out"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["두부 김치찌개 + 밥", BANANA_2, "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", BANANA_2, "닭가슴살 스테이크 + 밥"],
};

const test = setUpRouteTestDatabase({ today: TODAY });

async function saveCheat(cheatWeekday: string, cheatSlot: string) {
  const response = await PUT(
    jsonRequest("PUT", "/api/settings", {
      dailyKcal: 1800,
      dailyProteinG: 165,
      cheatWeekday,
      cheatSlot,
    }),
  );
  return response.json();
}

async function readWeek(): Promise<WeekPlanSuccess> {
  const response = await GET(
    apiRequest("GET", `/api/weeks/${NEXT_WEEK}/plan`),
    routeParams({ weekStart: NEXT_WEEK }),
  );
  return response.json();
}

function mealOf(body: WeekPlanSuccess, date: string, slot: string): MealView {
  const meal = body.view.plan?.days
    .flatMap((day) => day.meals)
    .find((other) => other.date === date && other.slot === slot);
  if (meal === undefined) throw new Error(`없는 칸: ${date} ${slot}`);
  return meal;
}

function kindsOf(body: WeekPlanSuccess) {
  return body.view.plan?.days.flatMap((day) =>
    day.meals.map((meal) => [meal.date, meal.slot, meal.kind, meal.recipe?.id]),
  );
}

describe("B2-08 5번: 치팅 칸을 외식으로 표시해 둔 칸으로 옮긴다", () => {
  it("저장된 초안의 칸은 그대로다 (수요일 저녁은 외식, 일요일 점심은 치팅). 하루 판정은 지금 기준으로 다시 온다", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    const before = await readWeek();

    expect(await saveCheat("wed", "dinner")).toMatchObject({ ok: true });

    const after = await readWeek();
    expect(kindsOf(after)).toEqual(kindsOf(before));
    expect(mealOf(after, WED, "dinner").kind).toBe("eat_out");
    expect(mealOf(after, SUN, "lunch").kind).toBe("cheat");
    // 외식·치팅이 든 날은 판정 제외, 나머지 날은 같은 합계로 다시 판정된다
    const verdicts = (body: WeekPlanSuccess) =>
      body.view.plan?.days.map((day) => day.verdict);
    expect(verdicts(after)).toEqual(verdicts(before));
    expect(after.view.plan?.days[2].verdict.status).toBe("excluded");
  });

  it("다음 생성부터 반영된다: 다시 짜면 수요일 저녁이 치팅이고(치팅이 외식보다 앞선다) 일요일 점심은 레시피다", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    await saveCheat("wed", "dinner");

    const result = await regenerateWeekPlan(test.userId, NEXT_WEEK, test.db, {
      today: TODAY,
      seed: 7,
    });
    expect(result.ok).toBe(true);

    const after = await readWeek();
    expect(mealOf(after, WED, "dinner").kind).toBe("cheat");
    expect(mealOf(after, SUN, "lunch").kind).toBe("recipe");
    const cheats = after.view.plan?.days
      .flatMap((day) => day.meals)
      .filter((meal) => meal.kind === "cheat");
    expect(cheats).toHaveLength(1);
  });

  it("옮긴 뒤 저장된 칸의 잠금은 칸 종류를 따른다: 일요일 점심(치팅)은 cheat_cell, 수요일 저녁(외식)은 잠기지 않고 해제·스킵으로 바꾸기를 부를 수 있다", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    await saveCheat("wed", "dinner");
    const after = await readWeek();
    expect(mealOf(after, SUN, "lunch").locked).toBe("cheat_cell");
    expect(mealOf(after, WED, "dinner").locked).toBeNull();

    const marked = await MARK(
      jsonRequest("PUT", `/api/meals/${WED}/dinner/out`, { kind: "skip" }),
      routeParams({ date: WED, slot: "dinner" }),
    );
    const released = await RELEASE(
      apiRequest("DELETE", `/api/meals/${WED}/dinner/out`),
      routeParams({ date: WED, slot: "dinner" }),
    );
    expect(await marked.json()).toEqual({ ok: true });
    const body = await released.json();
    expect(body.ok).toBe(true);
    expect(mealOf(await readWeek(), WED, "dinner")).toMatchObject({
      kind: "recipe",
      recipe: body.recipe,
    });
  });
});
