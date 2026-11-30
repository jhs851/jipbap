/**
 * 끼니 칸 주소(`/api/meals/{date}/{slot}/...`)의 값을 검사한다 (docs/api-v2.md 4장, 2.3).
 * 날짜가 아닌 칸 날짜(없는 날짜 포함)나 `lunch | snack | dinner`가 아닌 끼니는 null이다. 부르는 쪽이 400 invalid_input으로 돌려준다.
 * 그 칸이 식단에 있는지, 과거 주인지 같은 판단은 data/ 함수가 한다.
 */
import { isSupportedDate } from "../../../../../domain/date.ts";
import type { MealRef } from "../../../../../domain/plan.ts";
import { SLOTS, type Slot } from "../../../../../domain/recipe.ts";

function isSlot(value: string): value is Slot {
  return (SLOTS as readonly string[]).includes(value);
}

export function readMealPath(params: {
  date: string;
  slot: string;
}): MealRef | null {
  const { date, slot } = params;
  // 앞뒤 주가 네 자리 연도를 넘는 아주 먼 날짜도 주소가 틀린 것으로 본다 (BUG2-04)
  if (!isSupportedDate(date) || !isSlot(slot)) return null;
  return { date, slot };
}
