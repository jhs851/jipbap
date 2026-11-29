import type { MealView } from "@/domain/week-plan-view";
import { SECONDARY_BUTTON } from "../_components/button-class";
import { AlertLine } from "./alert-line";
import { BusyLabel } from "./busy-label";
import { formatNutrition, MEAL_OUT_LABELS, SLOT_LABELS } from "./plan-format";
import type { PlanNotice } from "./plan-notice";

export type MealOutKind = keyof typeof MEAL_OUT_LABELS;

/** 이 카드에서 저장 중인 동작 */
export type MealCardBusy = MealOutKind | "release";

interface MealCardProps {
  meal: MealView;
  /** 이 카드에서 저장 중인 동작. 없으면 null */
  busy: MealCardBusy | null;
  /** 다른 저장이 진행 중이라 버튼을 누를 수 없음 */
  disabled: boolean;
  /** 카드 안, 버튼 아래에 보일 알림 (외식·스킵 표시·해제의 결과, 간식이 함께 바뀐 알림) */
  notices: readonly PlanNotice[];
  onSwap: () => void;
  onMarkOut: (kind: MealOutKind) => void;
  /** 해제하려는 칸의 종류(외식·스킵)를 함께 넘긴다 */
  onRelease: (kind: MealOutKind) => void;
}

const CARD_ACTION = `${SECONDARY_BUTTON} h-11`;

/**
 * 끼니 카드 (docs/design.md 2.4). 네 종류(레시피, 외식, 스킵, 치팅) 모두 높이 124로 같아서
 * 요일을 바꿔도 아래의 날 이동 줄이 같은 자리에 있다. 카드 안 알림이 있을 때만 그만큼 높아진다.
 * 버튼은 바꿀 수 있는 칸(locked가 null)에만 있다. 과거 주는 버튼 줄이 없어 76이다 (2.7).
 *
 * 외식·스킵 표시와 해제는 확인 없이 바로 저장한다 (2.6). 저장하는 동안 누른 버튼의 글자가 바뀌고 카드의 버튼을 누를 수 없다.
 */
export function MealCard({
  meal,
  busy,
  disabled,
  notices,
  onSwap,
  onMarkOut,
  onRelease,
}: MealCardProps) {
  const slot = SLOT_LABELS[meal.slot];
  const canChange = meal.locked === null;
  // 치팅 칸은 바꿀 수 없어도 이번 주·미래 주에서는 셋째 줄에 설명 글자가 있다. 과거 주에는 없다
  const hasThirdRow = canChange || meal.locked === "cheat_cell";
  const isRecipe = meal.kind === "recipe";
  const outKind =
    meal.kind === "eat_out" || meal.kind === "skip" ? meal.kind : null;
  const isDisabled = disabled || busy !== null;

  return (
    <li
      className={`flex flex-col justify-center gap-1 rounded-card border bg-surface px-4 py-3 ${
        hasThirdRow ? "min-h-31" : "min-h-19"
      } ${isRecipe ? "border-line" : "border-line-strong border-dashed"}`}
    >
      <div className="flex h-5 items-center justify-between gap-2 text-caption text-ink-muted tabular-nums">
        <span>{slot}</span>
        <span>
          {meal.kind === "recipe" &&
            formatNutrition(meal.recipe.kcal, meal.recipe.proteinG)}
          {outKind !== null && "장보기에서 빠짐"}
          {meal.kind === "cheat" && "식단에서 제외"}
        </span>
      </div>
      <p
        className={`min-h-7 text-title ${isRecipe ? "text-ink" : "text-ink-muted"}`}
      >
        {meal.kind === "recipe" && meal.recipe.name}
        {outKind !== null && MEAL_OUT_LABELS[outKind]}
        {meal.kind === "cheat" && "치팅밀"}
      </p>
      {canChange && meal.kind === "recipe" && (
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            className={CARD_ACTION}
            disabled={isDisabled}
            onClick={onSwap}
          >
            <span aria-hidden="true">교체</span>
            <span className="sr-only">{slot} 교체</span>
          </button>
          {(["eat_out", "skip"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              className={CARD_ACTION}
              disabled={isDisabled}
              aria-busy={busy === kind}
              onClick={() => onMarkOut(kind)}
            >
              {busy === kind ? (
                <BusyLabel>표시 중…</BusyLabel>
              ) : (
                <>
                  <span aria-hidden="true">{MEAL_OUT_LABELS[kind]}</span>
                  <span className="sr-only">
                    {slot} {MEAL_OUT_LABELS[kind]}으로 표시
                  </span>
                </>
              )}
            </button>
          ))}
        </div>
      )}
      {canChange && outKind !== null && (
        <button
          type="button"
          className={CARD_ACTION}
          disabled={isDisabled}
          aria-busy={busy === "release"}
          onClick={() => onRelease(outKind)}
        >
          {busy === "release" ? (
            <BusyLabel>해제 중…</BusyLabel>
          ) : (
            <>
              <span aria-hidden="true">{MEAL_OUT_LABELS[outKind]} 해제</span>
              <span className="sr-only">
                {slot} {MEAL_OUT_LABELS[outKind]} 해제
              </span>
            </>
          )}
        </button>
      )}
      {hasThirdRow && meal.kind === "cheat" && (
        <p className="flex h-11 items-center text-caption text-ink-muted">
          자유 메뉴입니다. 요일과 끼니는 설정에서 바꿉니다.
        </p>
      )}
      {notices.map((notice) => (
        <AlertLine key={notice.text} tone={notice.tone}>
          {notice.text}
        </AlertLine>
      ))}
    </li>
  );
}
