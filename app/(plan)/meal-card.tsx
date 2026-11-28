import type { MealView } from "@/domain/week-plan-view";
import { SECONDARY_BUTTON } from "../_components/button-class";
import { formatNutrition, SLOT_LABELS } from "./plan-format";

interface MealCardProps {
  meal: MealView;
}

const OUT_LABELS = { eat_out: "외식", skip: "스킵" } as const;

const CARD_ACTION = `${SECONDARY_BUTTON} h-11`;

/**
 * 끼니 카드 (docs/design.md 2.4). 네 종류(레시피, 외식, 스킵, 치팅) 모두 높이 124로 같아서
 * 요일을 바꿔도 아래의 날 이동 줄이 같은 자리에 있다. 버튼은 바꿀 수 있는 칸(locked가 null)에만 있다.
 * 과거 주는 버튼 줄이 없어 76이다 (2.7).
 *
 * 교체(F-04)와 외식·스킵 표시·해제(F-05)는 아직 동작이 붙지 않아 누를 수 없게 둔다.
 */
export function MealCard({ meal }: MealCardProps) {
  const slot = SLOT_LABELS[meal.slot];
  const canChange = meal.locked === null;
  // 치팅 칸은 바꿀 수 없어도 이번 주·미래 주에서는 셋째 줄에 설명 글자가 있다. 과거 주에는 없다
  const hasThirdRow = canChange || meal.locked === "cheat_cell";
  const isRecipe = meal.kind === "recipe";

  return (
    <li
      className={`flex flex-col justify-center gap-1 rounded-card border bg-surface px-4 ${
        hasThirdRow ? "min-h-31" : "min-h-19"
      } ${isRecipe ? "border-line" : "border-line-strong border-dashed"}`}
    >
      <div className="flex h-5 items-center justify-between gap-2 text-caption text-ink-muted tabular-nums">
        <span>{slot}</span>
        <span>
          {meal.kind === "recipe" &&
            formatNutrition(meal.recipe.kcal, meal.recipe.proteinG)}
          {(meal.kind === "eat_out" || meal.kind === "skip") &&
            "장보기에서 빠짐"}
          {meal.kind === "cheat" && "식단에서 제외"}
        </span>
      </div>
      <p
        className={`min-h-7 text-title ${isRecipe ? "text-ink" : "text-ink-muted"}`}
      >
        {meal.kind === "recipe" && meal.recipe.name}
        {(meal.kind === "eat_out" || meal.kind === "skip") &&
          OUT_LABELS[meal.kind]}
        {meal.kind === "cheat" && "치팅밀"}
      </p>
      {hasThirdRow && meal.kind === "recipe" && (
        <div className="grid grid-cols-3 gap-2">
          <button type="button" className={CARD_ACTION} disabled>
            <span aria-hidden="true">교체</span>
            <span className="sr-only">{slot} 교체</span>
          </button>
          <button type="button" className={CARD_ACTION} disabled>
            <span aria-hidden="true">외식</span>
            <span className="sr-only">{slot} 외식으로 표시</span>
          </button>
          <button type="button" className={CARD_ACTION} disabled>
            <span aria-hidden="true">스킵</span>
            <span className="sr-only">{slot} 스킵으로 표시</span>
          </button>
        </div>
      )}
      {hasThirdRow && (meal.kind === "eat_out" || meal.kind === "skip") && (
        <button type="button" className={CARD_ACTION} disabled>
          <span aria-hidden="true">{OUT_LABELS[meal.kind]} 해제</span>
          <span className="sr-only">
            {slot} {OUT_LABELS[meal.kind]} 해제
          </span>
        </button>
      )}
      {hasThirdRow && meal.kind === "cheat" && (
        <p className="flex h-11 items-center text-caption text-ink-muted">
          자유 메뉴입니다. 요일과 끼니는 설정에서 바꿉니다.
        </p>
      )}
    </li>
  );
}
