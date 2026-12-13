/**
 * 실제 사용자 풀과 "모양"이 같은 가상 풀 (B3-82, decisions 468행·Q-V3-66 A).
 * 실제 레시피 이름·영양값은 저장소에 두지 않는다. 이름은 지어냈고 값은 모두 바꿨다.
 * 맞춘 성질 (domain/generate-week-plan.b3-82.test.ts 0번이 확인한다):
 * - 점심·저녁 겸용 11개(그중 두 끼 레시피 1개) + 간식 4개, 설정 1,800 kcal / 165 g.
 * - 규칙 3까지 넣어 점심 + 저녁 + 간식 하나로 기준을 통과하는 하루 조합이 7개이고, 거기 쓰이는 레시피가 5개다.
 * - 통과 짝이 모두 같은 해산물이라 규칙 3에만 걸리는 레시피가 하나 있다 (LOOKALIKE_RULE3_BLOCKED).
 * - 나머지 5개는 어떤 조합으로도 기준을 통과하지 못한다.
 * 풀의 kcal·proteinG는 생성이 받는 한 끼 몫이다 (두 끼 레시피는 저장값의 반, domain/recipe.ts perMealValue).
 */
import type { MainProtein, PoolRecipe } from "../recipe.ts";

function main(
  id: number,
  name: string,
  mainProtein: MainProtein,
  kcal: number,
  proteinG: number,
  twoMeals = false,
): PoolRecipe {
  return {
    id,
    name,
    meal: "lunch_dinner",
    mainProtein,
    kcal,
    proteinG,
    isActive: true,
    twoMeals,
  };
}

function snack(
  id: number,
  name: string,
  kcal: number,
  proteinG: number,
): PoolRecipe {
  return {
    id,
    name,
    meal: "snack",
    mainProtein: null,
    kcal,
    proteinG,
    isActive: true,
  };
}

export const LOOKALIKE_POOL: readonly PoolRecipe[] = [
  main(1, "가상 메뉴 A", "chicken", 346, 12),
  main(2, "가상 메뉴 B", "seafood", 509, 67),
  main(3, "가상 메뉴 C", "seafood", 537, 54),
  main(4, "가상 메뉴 D", "pork", 790, 55),
  // 두 끼 레시피: 저장값 968 kcal·57 g의 한 끼 몫
  main(5, "가상 메뉴 E", "pork", 484, 29, true),
  main(6, "가상 메뉴 F", "pork", 872, 36),
  main(7, "가상 메뉴 G", "seafood", 915, 54),
  main(8, "가상 메뉴 H", "seafood", 667, 40),
  main(9, "가상 메뉴 I", "seafood", 556, 63),
  main(10, "가상 메뉴 J", "pork", 677, 37),
  main(11, "가상 메뉴 K", "beef", 1091, 39),
  snack(12, "가상 간식 1", 246, 24),
  snack(13, "가상 간식 2", 211, 25),
  snack(14, "가상 간식 3", 346, 40),
  snack(15, "가상 간식 4", 350, 43),
];

/** 기준을 통과하는 조합에 쓰이는 레시피 (규칙 3 포함). */
export const LOOKALIKE_PASSING_IDS: readonly number[] = [2, 3, 4, 9, 11];

/** 통과 짝이 모두 같은 해산물이라 규칙 3에 걸려 통과 조합에 들지 못하는 레시피. */
export const LOOKALIKE_RULE3_BLOCKED = 7;
