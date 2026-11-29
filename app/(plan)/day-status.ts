/**
 * be가 준 하루 판정(DayVerdict)을 화면의 표시 종류로 옮긴다 (docs/design.md 1.8).
 * 판정은 하지 않는다. status와 reasons를 그대로 읽어 어느 문구를 보일지만 고른다.
 */
import type { DayVerdict } from "@/domain/day-verdict";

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

/** 고른 하루 요약의 상태 문구에서 기호 뒤의 글자 (1.8의 첫 열) */
export const DAY_STATUS_TEXT: Record<DayStatusKind, string> = {
  met: "기준 충족",
  kcal_low: "칼로리 부족",
  kcal_high: "칼로리 초과",
  protein_low: "단백질 부족",
  kcal_low_protein_low: "칼로리 부족 · 단백질 부족",
  kcal_high_protein_low: "칼로리 초과 · 단백질 부족",
  excluded: "판정 제외 · 치팅·외식·스킵이 있는 날",
};

/**
 * 요일 칸에 보이는 상태 글자 (1.8의 둘째 열). 기호(✓, –, 화살표)는 빼고 글자만이다.
 * 스크린리더 이름의 맨 앞에 보이는 글자로 넣는다 (WCAG 2.5.3). 기호뿐인 칸은 null.
 */
export const DAY_STATUS_SHORT_TEXT: Record<DayStatusKind, string | null> = {
  met: null,
  kcal_low: "칼",
  kcal_high: "칼",
  protein_low: "단",
  kcal_low_protein_low: "칼단",
  kcal_high_protein_low: "칼단",
  excluded: "제외",
};

/** 요일 칸의 스크린리더 문장에 넣는 상태 (1.8의 예: "화 1 단, 12월 1일 화요일, 단백질 부족") */
export const DAY_STATUS_READER_TEXT: Record<DayStatusKind, string> = {
  met: "기준 충족",
  kcal_low: "칼로리 부족",
  kcal_high: "칼로리 초과",
  protein_low: "단백질 부족",
  kcal_low_protein_low: "칼로리 부족, 단백질 부족",
  kcal_high_protein_low: "칼로리 초과, 단백질 부족",
  excluded: "판정 제외",
};
