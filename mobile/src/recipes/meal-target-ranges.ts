/**
 * 끼니별 목표 범위 경고의 판정과 문구 (docs/design-v2.md 22.4 B-3).
 * 범위 값은 서버가 준다 (GET /api/recipes의 view.targetRanges, api-v2 5.3 B2-40, SPEC 2장 고정값. 양 끝은 범위 안).
 * 앱은 값을 따로 들고 있지 않는다. 범위를 받기 전이면 판정하지 않는다 (경고 없음, 저장은 늘 된다).
 */
import type {
  MealTargetRanges,
  TargetRangeField,
} from "../../../domain/meal-target-range.ts";
import type { Slot } from "../../../domain/recipe.ts";
import { formatNumber, SLOT_LABELS } from "../plan/plan-format";

export type { TargetRangeField };

/** 0 이상의 정수 글자만 판정한다. 비었거나 숫자가 아니면 판정하지 않는다 (그건 저장 때 입력 오류) */
function parseWhole(value: string): number | null {
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : null;
}

/** 양 끝은 범위 안이다 (점심 620·780 kcal는 경고 없음, 619·781은 경고. B2-40 2번) */
export function isOutsideTargetRange(
  ranges: MealTargetRanges | null,
  slot: Slot | "",
  field: TargetRangeField,
  value: string,
): boolean {
  if (ranges === null || slot === "") return false;
  const parsed = parseWhole(value);
  if (parsed === null) return false;
  const { min, max } = ranges[slot][field];
  return parsed < min || parsed > max;
}

/** 22.4의 문구: `점심 목표 범위 620~780 kcal를 벗어납니다. 저장은 됩니다.` */
export function targetRangeMessage(
  ranges: MealTargetRanges,
  slot: Slot,
  field: TargetRangeField,
): string {
  const { min, max } = ranges[slot][field];
  const range = `${formatNumber(min)}~${formatNumber(max)}`;
  return field === "kcal"
    ? `${SLOT_LABELS[slot]} 목표 범위 ${range} kcal를 벗어납니다. 저장은 됩니다.`
    : `${SLOT_LABELS[slot]} 목표 단백질 ${range} g을 벗어납니다. 저장은 됩니다.`;
}
