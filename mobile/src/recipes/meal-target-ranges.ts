/**
 * 끼니별 목표 범위 (SPEC 2장 "끼니별 목표 범위", docs/design-v2.md 22.4 B-3).
 * 고정 참고값이다 (설정에서 바꾸지 않는다). 레시피 폼에서 벗어나면 경고만 하고 저장은 막지 않는다.
 *
 * 범위 값과 판정은 be B2-40에서 서버가 주기로 했다. 서버 값이 오기 전까지 이 한 곳에 SPEC 값을 둔다.
 * 서버 값이 오면 이 파일의 값과 판정을 서버 것으로 바꾼다 (부르는 곳은 isOutsideTargetRange·targetRangeMessage뿐).
 */
import type { Slot } from "../../../domain/recipe.ts";
import { formatNumber, SLOT_LABELS } from "../plan/plan-format";

export type TargetRangeField = "kcal" | "proteinG";

type Range = { min: number; max: number };

export const MEAL_TARGET_RANGES: Record<
  Slot,
  Record<TargetRangeField, Range>
> = {
  lunch: { kcal: { min: 620, max: 780 }, proteinG: { min: 45, max: 65 } },
  snack: { kcal: { min: 190, max: 340 }, proteinG: { min: 25, max: 50 } },
  dinner: { kcal: { min: 625, max: 755 }, proteinG: { min: 48, max: 65 } },
};

/** 0 이상의 정수 글자만 판정한다. 비었거나 숫자가 아니면 판정하지 않는다 (그건 저장 때 입력 오류) */
function parseWhole(value: string): number | null {
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : null;
}

/** 양 끝은 범위 안이다 (점심 620·780 kcal는 경고 없음, 619·781은 경고. B2-40 2번) */
export function isOutsideTargetRange(
  slot: Slot | "",
  field: TargetRangeField,
  value: string,
): boolean {
  if (slot === "") return false;
  const parsed = parseWhole(value);
  if (parsed === null) return false;
  const { min, max } = MEAL_TARGET_RANGES[slot][field];
  return parsed < min || parsed > max;
}

/** 22.4의 문구: `점심 목표 범위 620~780 kcal를 벗어납니다. 저장은 됩니다.` */
export function targetRangeMessage(
  slot: Slot,
  field: TargetRangeField,
): string {
  const { min, max } = MEAL_TARGET_RANGES[slot][field];
  const range = `${formatNumber(min)}~${formatNumber(max)}`;
  return field === "kcal"
    ? `${SLOT_LABELS[slot]} 목표 범위 ${range} kcal를 벗어납니다. 저장은 됩니다.`
    : `${SLOT_LABELS[slot]} 목표 단백질 ${range} g을 벗어납니다. 저장은 됩니다.`;
}
