import { describe, expect, it, vi } from "vitest";
import {
  addRecipe,
  getRecipeFormIngredients,
  getRecipeListView,
} from "../../../../../data/recipes.ts";
import { saveSettings } from "../../../../../data/settings.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../../data/testing/route-test-database.ts";
import type { WeekPlanSuccess } from "../../../../../domain/api-responses.ts";
import { judgeDay } from "../../../../../domain/day-verdict.ts";
import type { NutritionStandard } from "../../../../../domain/settings.ts";
import {
  apiRequest,
  routeParams,
} from "../../../_shared/testing/route-request.ts";

// B2-02 5번 (구현 뒤 추가된 조건): 하루 합계가 칼로리 기준 ±10%의 양 끝과 바로 바깥, 단백질 기준 90%와 그 바로 아래일 때
// 앱용 API의 하루 상태가 v1 판정 함수(domain/day-verdict.ts의 judgeDay)와 같다. 실제 route.ts의 GET을 부른다.
// 하루는 [경계 점심, 셰이크 2스쿱 + 바나나, 돼지 목살 구이 + 밥]이고, 점심 레시피의 값으로 합계를 맞춘다.
// 레시피 단백질은 정수라 API로는 148.5 g을 만들 수 없다. 그래서 148.5 g 경계는 그 양옆(149·148 g)으로 보고,
// 단백질 기준을 160 g으로 바꿔 딱 90%(144 g)를 따로 본다. 148.5 g 자체는 domain/day-verdict.test.ts가 본다.

vi.mock(
  "../../../../../db/client.ts",
  async () =>
    (await import("../../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { GET } = await import("./route.ts");

const TODAY = "2026-12-02";
const THIS_WEEK = "2026-11-30";
const SNACK = "셰이크 2스쿱 + 바나나";
const DINNER = "돼지 목살 구이 + 밥";

const test = setUpRouteTestDatabase({ today: TODAY });

type Target = { kcal: number; proteinG: number };

/** 간식·저녁의 합. 시드 값을 읽는다 (여기에 다시 적지 않는다). 같은 이름이 점심·저녁에 다 있어 슬롯으로 찾는다. */
async function snackAndDinner(): Promise<Target> {
  const { groups } = await getRecipeListView(test.userId, test.db);
  const pick = (slot: "snack" | "dinner", name: string) => {
    const found = groups
      .find((group) => group.slot === slot)
      ?.recipes.find((recipe) => recipe.name === name);
    if (found === undefined) throw new Error(`없는 레시피: ${slot} ${name}`);
    return found;
  };
  const snack = pick("snack", SNACK);
  const dinner = pick("dinner", DINNER);
  return {
    kcal: snack.kcal + dinner.kcal,
    proteinG: snack.proteinG + dinner.proteinG,
  };
}

/** 하루 합계가 target이 되는 점심 레시피를 더하고 그 이름을 돌려준다. */
async function lunchFor(name: string, target: Target): Promise<string> {
  const rest = await snackAndDinner();
  const rice = (await getRecipeFormIngredients(test.userId, test.db)).find(
    (ingredient) => ingredient.name === "현미밥",
  );
  if (rice === undefined) throw new Error("현미밥이 없다");
  const result = await addRecipe(
    test.userId,
    {
      slot: "lunch",
      name,
      mainProtein: "beef",
      kcal: target.kcal - rest.kcal,
      proteinG: target.proteinG - rest.proteinG,
      ingredients: [{ kind: "existing", ingredientId: rice.id, amount: 1 }],
    },
    test.db,
  );
  if (!result.ok) throw new Error(`점심을 더하지 못했다: ${name}`);
  return name;
}

async function readDays() {
  const response = await GET(
    apiRequest("GET", `/api/weeks/${THIS_WEEK}/plan`),
    routeParams({ weekStart: THIS_WEEK }),
  );
  expect(response.status).toBe(200);
  const body: WeekPlanSuccess = await response.json();
  if (body.view.plan === null) throw new Error("식단이 있어야 한다");
  return body.view.plan.days;
}

/** 월~토에 경계 하루 6개를 넣는다. 일요일 점심은 설정 기본값의 치팅이다. */
async function insertBoundaryWeek(targets: readonly Target[]): Promise<void> {
  const lunches: string[] = [];
  for (const [index, target] of targets.entries()) {
    lunches.push(await lunchFor(`경계 점심 ${index + 1}`, target));
  }
  const day = (index: number) =>
    [lunches[index] ?? lunches[0], SNACK, DINNER] as const;
  const days: WeekDays = {
    mon: day(0),
    tue: day(1),
    wed: day(2),
    thu: day(3),
    fri: day(4),
    sat: day(5),
    sun: ["cheat", SNACK, DINNER],
  };
  await test.insertWeekPlan({ weekStart: THIS_WEEK, days });
}

/** v1 판정 함수에 같은 합계를 넣은 결과. 세 끼 모두 레시피다. */
function v1Verdict(target: Target, standard: NutritionStandard) {
  return judgeDay(
    [
      { kind: "recipe", recipe: target },
      { kind: "recipe", recipe: { kcal: 0, proteinG: 0 } },
      { kind: "recipe", recipe: { kcal: 0, proteinG: 0 } },
    ],
    standard,
  );
}

describe("B2-02 5번: 기준 1,800 kcal · 165 g의 경계", () => {
  const STANDARD = { dailyKcal: 1800, dailyProteinG: 165 };
  const CASES = [
    { target: { kcal: 1620, proteinG: 170 }, status: "met", reasons: [] },
    { target: { kcal: 1980, proteinG: 170 }, status: "met", reasons: [] },
    {
      target: { kcal: 1619, proteinG: 170 },
      status: "missed",
      reasons: ["kcal_low"],
    },
    {
      target: { kcal: 1981, proteinG: 170 },
      status: "missed",
      reasons: ["kcal_high"],
    },
    { target: { kcal: 1800, proteinG: 149 }, status: "met", reasons: [] },
    {
      target: { kcal: 1800, proteinG: 148 },
      status: "missed",
      reasons: ["protein_low"],
    },
  ] as const;

  it("양 끝(1,620·1,980)은 충족, 바로 바깥(1,619·1,981)은 벗어남, 148.5 g 양옆은 149 충족·148 벗어남이고 v1 판정과 같다", async () => {
    await insertBoundaryWeek(CASES.map((entry) => entry.target));
    const days = await readDays();

    for (const [index, entry] of CASES.entries()) {
      const { verdict } = days[index];
      expect(verdict, days[index].date).toEqual({
        ...entry.target,
        status: entry.status,
        reasons: entry.reasons,
      });
      expect(verdict, days[index].date).toEqual(
        v1Verdict(entry.target, STANDARD),
      );
    }
  });
});

describe("B2-02 5번: 단백질 기준의 딱 90%", () => {
  it("기준을 160 g으로 바꾸면 144 g(딱 90%)은 충족, 143 g은 벗어남이고 v1 판정과 같다 (저장된 식단도 지금 기준으로 다시 판정)", async () => {
    const targets = [
      { kcal: 1800, proteinG: 144 },
      { kcal: 1800, proteinG: 143 },
    ];
    await insertBoundaryWeek(targets);
    const saved = await saveSettings(
      test.userId,
      {
        dailyKcal: 1800,
        dailyProteinG: 160,
        cheatWeekday: "sun",
        cheatSlot: "lunch",
      },
      test.db,
    );
    expect(saved.ok).toBe(true);
    const standard = { dailyKcal: 1800, dailyProteinG: 160 };

    const days = await readDays();
    expect(days[0].verdict).toEqual({
      ...targets[0],
      status: "met",
      reasons: [],
    });
    expect(days[1].verdict).toEqual({
      ...targets[1],
      status: "missed",
      reasons: ["protein_low"],
    });
    for (const [index, target] of targets.entries()) {
      expect(days[index].verdict).toEqual(v1Verdict(target, standard));
    }
  });
});
