/**
 * 테스트에서 주간 식단을 읽기 쉽게 풀어 준다. 칸의 레시피 id를 레시피로 바꾸고 요일별로 묶는다.
 * 규칙 검사는 생성 코드의 함수를 빌리지 않고 여기서 따로 센다 (같은 실수를 양쪽에 넣지 않으려는 것이다).
 */
import type { PlanItemKind, WeekPlan } from "../plan.ts";
import type { MainProtein, PoolRecipe } from "../recipe.ts";
import { WEEKDAYS, type Weekday } from "../settings.ts";

export type ReadMeal = {
  kind: PlanItemKind;
  /** 레시피 칸이 아니면 null. */
  recipe: PoolRecipe | null;
};

export type ReadDay = {
  date: string;
  weekday: Weekday;
  lunch: ReadMeal;
  snack: ReadMeal;
  dinner: ReadMeal;
};

/** 21칸을 요일별 7일로 묶는다. 칸은 날짜순, 같은 날은 점심·간식·저녁 순서라고 본다 (B-06 1번이 따로 검사한다). */
export function readWeek(
  plan: WeekPlan,
  recipes: readonly PoolRecipe[],
): ReadDay[] {
  const read = (index: number): ReadMeal => {
    const item = plan.items[index];
    if (item.kind !== "recipe") return { kind: item.kind, recipe: null };
    const recipe = recipes.find((candidate) => candidate.id === item.recipeId);
    if (recipe === undefined) throw new Error(`풀에 없는 id: ${item.recipeId}`);
    return { kind: item.kind, recipe };
  };
  return WEEKDAYS.map((weekday, day) => ({
    date: plan.items[day * 3].date,
    weekday,
    lunch: read(day * 3),
    snack: read(day * 3 + 1),
    dinner: read(day * 3 + 2),
  }));
}

/** 그 날 점심·저녁의 메뉴 이름. 레시피가 아닌 칸은 빠진다. 간식은 넣지 않는다 (규칙 2는 간식을 보지 않는다). */
export function menuNamesOf(day: ReadDay): string[] {
  return [day.lunch.recipe, day.dinner.recipe]
    .filter((recipe) => recipe !== null)
    .map((recipe) => recipe.name);
}

/**
 * 규칙 1을 생성 코드(servesSlot)를 빌리지 않고 따로 적는다: 점심 칸에는 점심만·둘 다, 저녁 칸에는 저녁만·둘 다, 간식 칸에는 간식.
 */
function fitsSlot(recipe: PoolRecipe, slot: "lunch" | "snack" | "dinner") {
  if (slot === "snack") return recipe.meal === "snack";
  return recipe.meal === slot || recipe.meal === "lunch_dinner";
}

/** 규칙 1 위반: 칸의 끼니에 쓸 수 없는 레시피가 든 칸. */
export function findWrongSlotMeals(week: readonly ReadDay[]): string[] {
  const wrong: string[] = [];
  for (const day of week) {
    for (const slot of ["lunch", "snack", "dinner"] as const) {
      const recipe = day[slot].recipe;
      if (recipe !== null && !fitsSlot(recipe, slot)) {
        wrong.push(`${day.weekday} ${slot}: ${recipe.meal} "${recipe.name}"`);
      }
    }
  }
  return wrong;
}

/** 규칙 2 위반: 이웃한 두 날의 점심·저녁에 같은 이름이 있는 경우 (끼니를 가리지 않는다). */
export function findRepeatedMenus(week: readonly ReadDay[]): string[] {
  const repeated: string[] = [];
  for (let day = 0; day + 1 < week.length; day++) {
    const tomorrow = menuNamesOf(week[day + 1]);
    for (const name of menuNamesOf(week[day])) {
      if (tomorrow.includes(name)) {
        repeated.push(`${week[day].weekday}→${week[day + 1].weekday}: ${name}`);
      }
    }
  }
  return repeated;
}

/** 규칙 3 위반: 점심과 저녁의 주 단백질이 같은 날. */
export function findSameProteinDays(week: readonly ReadDay[]): string[] {
  return week
    .filter(
      (day) =>
        day.lunch.recipe !== null &&
        day.dinner.recipe !== null &&
        day.lunch.recipe.mainProtein === day.dinner.recipe.mainProtein,
    )
    .map((day) => `${day.weekday}: ${day.lunch.recipe?.mainProtein}`);
}

/** 규칙 4: 한 주 점심·저녁의 주 단백질 분류별 횟수. 안 나온 분류는 0이다. */
export function countWeekProteins(
  week: readonly ReadDay[],
): Record<MainProtein, number> {
  const counts: Record<MainProtein, number> = {
    beef: 0,
    pork: 0,
    chicken: 0,
    seafood: 0,
    tofu: 0,
  };
  for (const day of week) {
    for (const meal of [day.lunch, day.dinner]) {
      const protein = meal.recipe?.mainProtein ?? null;
      if (protein !== null) counts[protein] += 1;
    }
  }
  return counts;
}

/** 요일로 하루를 찾는다. */
export function dayOf(week: readonly ReadDay[], weekday: Weekday): ReadDay {
  const found = week.find((day) => day.weekday === weekday);
  if (found === undefined) throw new Error(`없는 요일: ${weekday}`);
  return found;
}

/** 규칙 9: 한 주 점심·저녁의 메뉴 이름별 횟수. 점심과 저녁의 같은 이름은 합쳐 센다. 간식은 세지 않는다. */
export function countWeekMenus(week: readonly ReadDay[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const day of week) {
    for (const name of menuNamesOf(day)) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  return counts;
}

/** 규칙 9 위반: 한 주에 3번 이상 나온 메뉴 이름과 그 횟수. */
export function findOverusedMenus(week: readonly ReadDay[]): string[] {
  return [...countWeekMenus(week)]
    .filter(([, count]) => count > 2)
    .map(([name, count]) => `${name}: ${count}번`);
}

/** 규칙 9를 넘긴 정도: 메뉴마다 2번을 넘긴 횟수의 합. 같은 메뉴가 4번이면 2다. */
export function countRepeatExcess(week: readonly ReadDay[]): number {
  let excess = 0;
  for (const count of countWeekMenus(week).values()) {
    excess += Math.max(0, count - 2);
  }
  return excess;
}
