/**
 * 대화의 몸 정보 줄 시험 자료 (design-v3 50장, api-v3 8.14). 오늘 2026-12-07, 계산 예 가(2,140·150).
 * fields는 서버처럼 바뀐 칸만 싣는다(diffFields).
 */
import type { AssistantProposalLine } from "../../../../domain/assistant-action.ts";
import type {
  BodyAction,
  BodyActionOutcome,
  BodyProfileSaveBody,
  BodyStandardPreview,
} from "../../../../domain/assistant-body-action.ts";
import type { FieldChange } from "../../../../domain/assistant-settings-action.ts";

export const BODY_TODAY = "2026-12-07";
export const DISCLAIMER =
  "이 기준은 일반적인 식으로 계산한 어림값이며 의학적 조언이 아닙니다.";

export function bodyLine(
  id: string,
  action: BodyAction,
  fields: FieldChange[],
  outcome: BodyActionOutcome = { ok: true },
): AssistantProposalLine {
  return {
    id,
    notices: [],
    preview: {
      action,
      outcome,
      change: null,
      basis: { before: `${id}-before`, after: `${id}-after` },
      fields,
    },
  } as AssistantProposalLine;
}

/** 계산 예 가: 1991 남 175.0, 75.0, 앉아서 지냄, 근력 운동 함, 감량 5 kg · 13주 */
export const GA_INPUT: BodyProfileSaveBody = {
  birthYear: 1991,
  sex: "male",
  heightCm: 175,
  heightSource: "manual",
  weightKg: 75,
  skeletalMuscleKg: null,
  bmrKcal: null,
  bmrMeasuredOn: null,
  activity: "sedentary",
  strengthTraining: true,
  goalKind: "lose",
  goalAmountKg: 5,
  goalWeeks: 13,
};

/** 계산 예 가를 처음 넣는 몸 정보 저장 줄 */
export const FIRST_SAVE_LINE = bodyLine(
  "save",
  { type: "save_body_profile", input: GA_INPUT },
  [
    { field: "birthYear", before: null, after: 1991 },
    { field: "sex", before: null, after: "male" },
    { field: "heightCm", before: null, after: 175 },
    { field: "heightSource", before: null, after: "manual" },
    { field: "activity", before: null, after: "sedentary" },
    { field: "strengthTraining", before: null, after: true },
    { field: "goalKind", before: null, after: "lose" },
    { field: "goalAmountKg", before: null, after: 5 },
    { field: "goalWeeks", before: null, after: 13 },
    { field: "goalSetOn", before: null, after: BODY_TODAY },
    { field: "goalTargetWeightKg", before: null, after: 70 },
    { field: "goalTargetDate", before: null, after: "2027-03-08" },
    { field: "weightKg", before: null, after: 75 },
    { field: "weightSource", before: null, after: "manual" },
  ],
  { ok: true },
);

export function standardPreview(
  parts: Partial<BodyStandardPreview> = {},
): BodyStandardPreview {
  return {
    bmrSource: "calculated",
    warnings: [],
    goalReached: false,
    remeasureBmr: false,
    disclaimer: DISCLAIMER,
    numbersShownToUserOnly: false,
    ...parts,
  };
}

/** 하루 기준 1,800·165 → 2,140·150 */
export function standardLine(
  parts: Partial<BodyStandardPreview> = {},
  id = "standard",
): AssistantProposalLine {
  return bodyLine(
    id,
    { type: "apply_daily_standard", kcal: 2140, proteinG: 150 },
    [
      { field: "dailyKcal", before: 1800, after: 2140 },
      { field: "dailyProteinG", before: 165, after: 150 },
    ],
    { ok: true, standard: standardPreview(parts) },
  );
}

/** "오늘 72.4킬로" (그날 건강 앱 73.6 · 체지방률 21.4) */
export const RECORD_LINE = bodyLine(
  "record",
  {
    type: "record_weight",
    date: BODY_TODAY,
    weightKg: 72.4,
    skeletalMuscleKg: null,
  },
  [
    { field: "weightKg", before: 73.6, after: 72.4 },
    { field: "bodyFatPct", before: 21.4, after: null },
    { field: "source", before: "health", after: "manual" },
  ],
);
