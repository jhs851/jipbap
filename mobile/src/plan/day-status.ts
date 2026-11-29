/**
 * 서버가 준 하루 판정(DayVerdict)을 화면의 표시로 옮긴다 (docs/design-v2.md 1.9).
 * 판정은 하지 않는다. status와 reasons를 읽어 어느 글자를 보일지만 고른다.
 */
import type { DayVerdict } from "../../../domain/day-verdict.ts";
import type { ColorToken } from "../theme/tokens";

export type DayStatusKind =
  | "met"
  | "kcal_low"
  | "kcal_high"
  | "protein_low"
  | "kcal_low_protein_low"
  | "kcal_high_protein_low"
  | "excluded";

export function dayStatusKindOf(verdict: DayVerdict): DayStatusKind {
  if (verdict.status === "met") return "met";
  if (verdict.status === "excluded") return "excluded";
  const hasProteinLow = verdict.reasons.includes("protein_low");
  if (verdict.reasons.includes("kcal_low")) {
    return hasProteinLow ? "kcal_low_protein_low" : "kcal_low";
  }
  if (verdict.reasons.includes("kcal_high")) {
    return hasProteinLow ? "kcal_high_protein_low" : "kcal_high";
  }
  return "protein_low";
}

/** 글자를 다 적는 곳 (고른 하루 요약). 기호까지 포함한다. */
export const DAY_STATUS_FULL: Record<DayStatusKind, string> = {
  met: "✓ 기준 충족",
  kcal_low: "! 칼로리 부족",
  kcal_high: "! 칼로리 초과",
  protein_low: "! 단백질 부족",
  kcal_low_protein_low: "! 칼로리 부족 · 단백질 부족",
  kcal_high_protein_low: "! 칼로리 초과 · 단백질 부족",
  excluded: "– 판정 제외 · 치팅·외식·스킵이 있는 날",
};

/** 자리가 좁은 곳 (요일 줄, 초안 훑어보기). 식단이 없는 날은 `–`. */
export const DAY_STATUS_SHORT: Record<DayStatusKind, string> = {
  met: "✓",
  kcal_low: "칼↓",
  kcal_high: "칼↑",
  protein_low: "단↓",
  kcal_low_protein_low: "칼단",
  kcal_high_protein_low: "칼단",
  excluded: "제외",
};

export const NO_PLAN_SHORT = "–";

/**
 * VoiceOver 이름 맨 앞에 넣는 "보이는 상태 글자" (1.9, v1 1.8). 기호는 빼고 글자만이다.
 * 기호뿐인 칸(✓, –)은 null.
 */
export const DAY_STATUS_SHORT_LETTERS: Record<DayStatusKind, string | null> = {
  met: null,
  kcal_low: "칼",
  kcal_high: "칼",
  protein_low: "단",
  kcal_low_protein_low: "칼단",
  kcal_high_protein_low: "칼단",
  excluded: "제외",
};

/** VoiceOver의 상태 문장 (v1 1.8). */
export const DAY_STATUS_READER: Record<DayStatusKind, string> = {
  met: "기준 충족",
  kcal_low: "칼로리 부족",
  kcal_high: "칼로리 초과",
  protein_low: "단백질 부족",
  kcal_low_protein_low: "칼로리 부족, 단백질 부족",
  kcal_high_protein_low: "칼로리 초과, 단백질 부족",
  excluded: "판정 제외",
};

export const NO_PLAN_READER = "식단 없음";

/** 상태의 색 (1.9 표). 고른 요일 칸 안에서는 쓰는 쪽이 onAccent로 바꾼다. */
export function dayStatusColor(kind: DayStatusKind | null): ColorToken {
  if (kind === null || kind === "excluded") return "inkMuted";
  return kind === "met" ? "ok" : "warn";
}
