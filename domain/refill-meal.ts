/**
 * 외식·스킵 표시를 해제할 때 그 칸에 넣을 레시피를 고른다 (Q8, Q5 변경, N11 추천안).
 *
 * 규칙 2·3을 지키는 레시피 가운데 넣은 뒤 그 날의 "벗어난 정도"가 가장 작은 것을 고른다.
 * 기준을 맞추는 레시피가 있으면 그 가운데서 나온다 (벗어난 정도 0).
 * 같으면 간식을 바꾸지 않는 것, 그다음은 풀에서 앞선 것이다. 무작위가 없어서 같은 식단이면 같은 레시피다.
 * 규칙 2·3을 지키는 레시피가 하나도 없으면 null이다 (해제 거절).
 */
import { distanceFromStandard } from "./day-verdict.ts";
import { DAY_SLOTS } from "./plan.ts";
import type { PoolRecipe } from "./recipe.ts";
import { createRecipeLookup } from "./recipe-lookup.ts";
import {
  type FindSwapCandidatesInput,
  findSwapCandidates,
  type SwapCandidate,
} from "./swap-candidates.ts";

/** 후보를 넣은 뒤 그 날의 벗어난 정도. 넣은 뒤에도 판정 제외인 날은 0이다. */
function distanceAfter(
  input: FindSwapCandidatesInput,
  candidate: SwapCandidate,
): number {
  const { plan, target, recipes, standard } = input;
  const findRecipe = createRecipeLookup(recipes);
  const meals: PoolRecipe[] = [];
  for (const slot of DAY_SLOTS) {
    const item = plan.items.find(
      (other) => other.date === target.date && other.slot === slot,
    );
    if (slot === target.slot) {
      meals.push(findRecipe(candidate.recipeId));
    } else if (slot === "snack" && candidate.snackChange !== null) {
      meals.push(findRecipe(candidate.snackChange.toRecipeId));
    } else if (item?.kind === "recipe") {
      meals.push(findRecipe(item.recipeId));
    } else {
      return 0;
    }
  }
  return distanceFromStandard(
    {
      kcal: meals.reduce((sum, recipe) => sum + recipe.kcal, 0),
      proteinG: meals.reduce((sum, recipe) => sum + recipe.proteinG, 0),
    },
    standard,
  );
}

export type ChooseRefillResult =
  /** candidate가 null이면 넣을 수 있는 레시피가 없다. */
  | { ok: true; candidate: SwapCandidate | null }
  | { ok: false; reason: "cheat_cell" };

/** target은 외식·스킵 칸이다. */
export function chooseRefill(
  input: FindSwapCandidatesInput,
): ChooseRefillResult {
  const found = findSwapCandidates(input);
  if (!found.ok) return found;

  let best: { candidate: SwapCandidate; distance: number } | null = null;
  for (const candidate of found.candidates) {
    const distance = distanceAfter(input, candidate);
    const isBetter =
      best === null ||
      distance < best.distance ||
      (distance === best.distance &&
        candidate.snackChange === null &&
        best.candidate.snackChange !== null);
    if (isBetter) best = { candidate, distance };
  }
  return { ok: true, candidate: best?.candidate ?? null };
}
