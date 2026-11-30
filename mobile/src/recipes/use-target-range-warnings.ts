import { useState } from "react";
import {
  isOutsideTargetRange,
  type TargetRangeField,
  targetRangeMessage,
} from "./meal-target-ranges";
import type { RecipeDraft } from "./recipe-draft";

const FIELDS: readonly TargetRangeField[] = ["kcal", "proteinG"];
const NONE: Record<TargetRangeField, boolean> = {
  kcal: false,
  proteinG: false,
};

export type TargetRangeWarnings = {
  /** 칸마다 보일 경고 문구 (없으면 그 칸은 경고 없음) */
  messages: Partial<Record<TargetRangeField, string>>;
  /** 그 칸에서 나올 때 검사한다 */
  check: (field: TargetRangeField) => void;
  /** 두 칸을 함께 검사한다: 슬롯을 바꿀 때, 재료로 계산으로 채울 때, AI 초안으로 열 때 */
  checkAll: () => void;
};

/**
 * 레시피 폼의 목표 범위 경고 (docs/design-v2.md 22.4, F2-45).
 * - 입력하는 도중에는 띄우지 않는다. 칸에서 나올 때, 재료로 계산으로 채울 때, 슬롯을 바꿀 때, AI 초안으로 열 때 검사한다.
 * - 값을 범위 안으로 고치거나 비우면 바로 사라지고, 다시 검사할 때까지 나오지 않는다.
 * - 저장은 막지 않는다 (경고창도 없다).
 */
export function useTargetRangeWarnings(
  draft: RecipeDraft | null,
): TargetRangeWarnings {
  const [checked, setChecked] = useState(NONE);
  const slot = draft?.slot ?? "";
  const outside = (field: TargetRangeField) =>
    draft !== null && isOutsideTargetRange(slot, field, draft[field]);
  const kcalOutside = outside("kcal");
  const proteinOutside = outside("proteinG");

  // 범위 안이거나 빈 칸은 검사를 푼다 (그 뒤 다시 벗어나도 칸에서 나오기 전에는 띄우지 않는다).
  // checkAll은 슬롯·계산 값이 들어가기 전에 불릴 수 있어 그린 값으로 거른다 (그리는 중에 고치는 React 방식)
  if ((checked.kcal && !kcalOutside) || (checked.proteinG && !proteinOutside)) {
    setChecked({
      kcal: checked.kcal && kcalOutside,
      proteinG: checked.proteinG && proteinOutside,
    });
  }

  const messages: Partial<Record<TargetRangeField, string>> = {};
  if (slot !== "") {
    for (const field of FIELDS) {
      if (checked[field] && outside(field)) {
        messages[field] = targetRangeMessage(slot, field);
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
