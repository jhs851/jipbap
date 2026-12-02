import { useState } from "react";
import { perMealValue } from "../../../domain/recipe.ts";
import {
  isOutsideTargetRange,
  type TargetRangeField,
  targetRangeMessage,
} from "./meal-target-ranges";
import { mealsOfChoice, type RecipeDraft } from "./recipe-draft";
import { useRecipeList } from "./use-recipe-list";

const FIELDS: readonly TargetRangeField[] = ["kcal", "proteinG"];
const NONE: Record<TargetRangeField, boolean> = {
  kcal: false,
  proteinG: false,
};

export type TargetRangeWarnings = {
  /** 칸마다 보일 경고 문구. 점심·저녁 레시피는 끼니마다 한 줄씩, 점심 → 저녁 순 (없으면 그 칸은 경고 없음, design-v3 37.2) */
  messages: Partial<Record<TargetRangeField, readonly string[]>>;
  /** 그 칸에서 나올 때 검사한다 */
  check: (field: TargetRangeField) => void;
  /** 두 칸을 함께 검사한다: 슬롯을 바꿀 때, 재료로 계산으로 채울 때, AI 초안으로 열 때 */
  checkAll: () => void;
};

/**
 * 레시피 폼의 목표 범위 경고 (docs/design-v2.md 22.4, F2-45).
 * - 입력하는 도중에는 띄우지 않는다. 칸에서 나올 때, 재료로 계산으로 채울 때, 슬롯을 바꿀 때, AI 초안으로 열 때 검사한다.
 * - 값을 범위 안으로 고치거나 비우면 바로 사라지고, 다시 검사할 때까지 나오지 않는다.
 * - 저장은 막지 않는다 (경고창도 없다). 저장 결과의 warnings는 쓰지 않는다 (저장하면 목록으로 돌아가고 목록에는 표시가 없다, 22.4).
 * - 범위는 레시피 목록 응답의 targetRanges(서버 값). 받기 전에는 판정하지 않고, 받으면 이미 검사한 칸을 그 값으로 판정한다.
 */
export function useTargetRangeWarnings(
  draft: RecipeDraft | null,
): TargetRangeWarnings {
  const [checked, setChecked] = useState(NONE);
  // 레시피 탭의 첫 화면(목록)이 읽는 값과 같은 캐시. 폼만 열려 있어도 읽는다
  const ranges = useRecipeList().data?.targetRanges ?? null;
  // 점심·저녁이면 두 범위를 따로 본다 (37.2). 간식은 간식 범위 하나
  const slots = draft === null ? [] : mealsOfChoice(draft.meal);
  // 두 끼 레시피는 한 끼 몫(반, 서버와 같은 규칙)으로 검사한다 (38.1 4번)
  const fieldValue = (field: TargetRangeField) => {
    if (draft === null) return "";
    const text = draft[field].trim();
    if (!draft.twoMeals || draft.meal === "snack" || !/^\d+$/.test(text)) {
      return draft[field];
    }
    return String(perMealValue(Number(text), true));
  };
  const outsideSlots = (field: TargetRangeField) =>
    draft === null
      ? []
      : slots.filter((slot) =>
          isOutsideTargetRange(ranges, slot, field, fieldValue(field)),
        );
  const outside = (field: TargetRangeField) => outsideSlots(field).length > 0;
  const kcalOutside = outside("kcal");
  const proteinOutside = outside("proteinG");

  // 범위 안이거나 빈 칸은 검사를 푼다 (그 뒤 다시 벗어나도 칸에서 나오기 전에는 띄우지 않는다).
  // checkAll은 슬롯·계산 값이 들어가기 전에 불릴 수 있어 그린 값으로 거른다 (그리는 중에 고치는 React 방식)
  // 범위를 아직 받지 못했으면 거르지 않는다 (AI 초안을 먼저 열어도 범위가 오면 경고가 보이게)
  if (
    ranges !== null &&
    ((checked.kcal && !kcalOutside) || (checked.proteinG && !proteinOutside))
  ) {
    setChecked({
      kcal: checked.kcal && kcalOutside,
      proteinG: checked.proteinG && proteinOutside,
    });
  }

  const messages: Partial<Record<TargetRangeField, readonly string[]>> = {};
  if (ranges !== null) {
    for (const field of FIELDS) {
      const hit = checked[field] ? outsideSlots(field) : [];
      if (hit.length > 0) {
        messages[field] = hit.map((slot) =>
          targetRangeMessage(ranges, slot, field),
        );
      }
    }
  }

  return {
    messages,
    check: (field) =>
      setChecked((current) =>
        current[field] ? current : { ...current, [field]: true },
      ),
    checkAll: () => setChecked({ kcal: true, proteinG: true }),
  };
}
