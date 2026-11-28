/**
 * 한 주 21칸 가운데 어느 칸을 레시피로 채우고 어느 칸을 비워 둘지 정한다.
 * 치팅은 설정에서 (규칙 6), 외식·스킵은 입력에서 온다 (규칙 7).
 */
import { weekDates, weekdayOf } from "./date.ts";
import type { FixedMeal, PlanItemKind } from "./plan.ts";
import type { Slot } from "./recipe.ts";
import type { Settings } from "./settings.ts";

/** 하루의 세 칸이 각각 무엇인지. "recipe"는 레시피로 채울 칸이다. */
export type DayLayout = {
  date: string;
  kinds: Record<Slot, PlanItemKind>;
};

/**
 * 7일의 칸 배치를 만든다.
 * 치팅 칸은 외식·스킵 입력이 있어도 치팅으로 남는다 (B-11 4번).
 * 그 주 밖의 날짜가 입력에 있으면 넘긴 쪽의 실수이므로 오류를 던진다.
 */
export function layoutWeek(
  weekStart: string,
  settings: Pick<Settings, "cheatWeekday" | "cheatSlot">,
  fixedMeals: readonly FixedMeal[],
): DayLayout[] {
  const days: DayLayout[] = weekDates(weekStart).map((date) => ({
    date,
    kinds: { lunch: "recipe", snack: "recipe", dinner: "recipe" },
  }));

  for (const fixed of fixedMeals) {
    const day = days.find((candidate) => candidate.date === fixed.date);
    if (day === undefined) {
      throw new Error(
        `고정된 끼니의 날짜가 ${weekStart} 주 밖이다: "${fixed.date}"`,
      );
    }
    day.kinds[fixed.slot] = fixed.kind;
  }

  for (const day of days) {
    if (weekdayOf(day.date) === settings.cheatWeekday) {
      day.kinds[settings.cheatSlot] = "cheat";
    }
  }
  return days;
}
