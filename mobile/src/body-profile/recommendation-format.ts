/**
 * 추천 기준 화면의 하루 기준 묶음 칸 (docs/design-v3/18-body-profile.md 48.4 A-1). 순수 함수만 둔다.
 * - 칼로리·단백질: 지금과 다르면 `1,800 → 2,140 kcal`(새 값 semibold), 같으면 `2,140 kcal · 지금과 같음`
 * - 저장 불가면 범위 밖 숫자 뒤에 ` · 저장할 수 없는 값`. 음수도 그대로
 * - VoiceOver는 화살표를 읽지 않고 "지금 1,800킬로칼로리에서 추천 2,140킬로칼로리"
 */
import type { BodyProfileView } from "../../../domain/body-profile.ts";
import type { BodyRecommendationView } from "../../../domain/body-recommendation.ts";
import { SETTINGS_LIMITS } from "../../../domain/settings-input.ts";
import {
  formatBodyDate,
  formatKcal,
  formatTenths,
} from "./body-profile-format";
import {
  belowBmrText,
  CALCULATED_VALUE,
  ENTERED_VALUE,
  GOAL_LABELS,
  GOAL_REACHED_VALUE,
  ROW,
  SAME_AS_NOW,
  UNSAVABLE_VALUE,
  WARNING_TEXT,
} from "./body-profile-messages";

/** 값 글자 조각. emphasis면 semibold (새 값) */
export type ValuePart = { text: string; emphasis?: boolean };

export type RecommendationRow = {
  key: "kcal" | "protein" | "bmr" | "weight" | "goal";
  label: string;
  parts: ValuePart[];
  accessibilityLabel: string;
};

type Current = { dailyKcal: number; dailyProteinG: number } | null;

function inRange(value: number, limits: { min: number; max: number }) {
  return value >= limits.min && value <= limits.max;
}

function standardRow(
  key: "kcal" | "protein",
  next: number,
  current: number | null,
): RecommendationRow {
  const label = key === "kcal" ? ROW.kcal : ROW.protein;
  const unit = key === "kcal" ? "kcal" : "g";
  const spokenUnit = key === "kcal" ? "킬로칼로리" : "그램";
  const limits =
    key === "kcal" ? SETTINGS_LIMITS.dailyKcal : SETTINGS_LIMITS.dailyProteinG;
  const nextText = formatKcal(next);
  const unsavable = !inRange(next, limits);
  const suffix = unsavable ? ` · ${UNSAVABLE_VALUE}` : "";
  const spokenSuffix = unsavable ? `, ${UNSAVABLE_VALUE}` : "";
  if (current === null || current === next) {
    const same = current === next ? ` · ${SAME_AS_NOW}` : "";
    return {
      key,
      label,
      parts: [{ text: `${nextText} ${unit}${same}${suffix}` }],
      accessibilityLabel: `${label}, ${nextText}${spokenUnit}${current === next ? `, ${SAME_AS_NOW}` : ""}${spokenSuffix}`,
    };
  }
  const currentText = formatKcal(current);
  return {
    key,
    label,
    parts: [
      { text: `${currentText} → ` },
      { text: nextText, emphasis: true },
      { text: ` ${unit}${suffix}` },
    ],
    accessibilityLabel: `${label}, 지금 ${currentText}${spokenUnit}에서 추천 ${nextText}${spokenUnit}${spokenSuffix}`,
  };
}

function plainRow(
  key: RecommendationRow["key"],
  label: string,
  value: string,
): RecommendationRow {
  return {
    key,
    label,
    parts: [{ text: value }],
    accessibilityLabel: `${label}, ${value}`,
  };
}

/** 넣은 값: `1,450 kcal · 넣은 값 (12.1(월) 잰 값)` / 계산: `1,674 kcal · 계산값(어림)` */
function bmrValueOf(
  view: BodyRecommendationView,
  profile: BodyProfileView | null,
  today: string,
): string {
  const kcal = `${formatKcal(view.bmr.kcal)} kcal`;
  if (view.bmr.source === "calculated") return `${kcal} · ${CALCULATED_VALUE}`;
  const measuredOn = profile?.bmrMeasuredOn ?? null;
  return measuredOn === null
    ? `${kcal} · ${ENTERED_VALUE}`
    : `${kcal} · ${ENTERED_VALUE} (${formatBodyDate(measuredOn, today)} 잰 값)`;
}

/** `유지` / `감량 · 2027.3.8(월)까지 70.0 kg`. goalReached면 `유지로 계산함 (목표가 끝남)` */
function goalValueOf(
  view: BodyRecommendationView,
  profile: BodyProfileView | null,
  today: string,
): string {
  if (view.goalReached) return GOAL_REACHED_VALUE;
  if (
    profile === null ||
    profile.goalKind === "maintain" ||
    profile.goalTargetDate === null ||
    profile.goalTargetWeightKg === null
  ) {
    return GOAL_LABELS.maintain;
  }
  return `${GOAL_LABELS[profile.goalKind]} · ${formatBodyDate(profile.goalTargetDate, today)}까지 ${formatTenths(profile.goalTargetWeightKg)} kg`;
}

export function recommendationRowsOf(
  view: BodyRecommendationView,
  current: Current,
  profile: BodyProfileView | null,
  today: string,
): RecommendationRow[] {
  const weight = view.currentWeight;
  return [
    standardRow("kcal", view.kcal, current?.dailyKcal ?? null),
    standardRow("protein", view.proteinG, current?.dailyProteinG ?? null),
    plainRow("bmr", ROW.bmr, bmrValueOf(view, profile, today)),
    plainRow(
      "weight",
      ROW.weight,
      `${formatTenths(weight.weightKg)} kg · ${formatBodyDate(weight.date, today)} · ${weight.source === "health" ? "건강 앱" : "직접"}`,
    ),
    plainRow("goal", ROW.goal, goalValueOf(view, profile, today)),
  ];
}

/** 칼로리·단백질이 모두 지금과 같은가 (단추 자리의 **닫기**, 48.4 5번) */
export function sameAsCurrent(
  view: BodyRecommendationView,
  current: Current,
): boolean {
  return (
    current !== null &&
    current.dailyKcal === view.kcal &&
    current.dailyProteinG === view.proteinG
  );
}

/** 경고 문구 (48.4 3번). below_bmr은 쓴 기초대사량을 정수로 */
export function warningTextOf(
  warning: BodyRecommendationView["warnings"][number],
  view: BodyRecommendationView,
): string {
  return warning === "below_bmr"
    ? belowBmrText(formatKcal(view.bmr.kcal))
    : WARNING_TEXT[warning];
}
