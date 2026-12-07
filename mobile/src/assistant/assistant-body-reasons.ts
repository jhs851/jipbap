/**
 * 몸 정보 사유 문구 (docs/design-v3/20-talk-body.md 50.4, 47.5). 앞자리는 줄 이름: 몸 정보 저장·몸무게 기록이면
 * `몸 정보 저장:`·`몸무게 기록:`, 하루 기준이면 앞자리 없이(문장이 하루 기준을 말한다).
 * 몸 정보 사유가 아니면 null (설정·식단 문구로 넘긴다).
 */
import type { AssistantProposalNote } from "../../../domain/assistant-action.ts";
import type {
  BodyFieldErrorCode,
  BodyProfileField,
  WeightRecordField,
} from "../../../domain/body-profile-input.ts";
import {
  fieldErrorText,
  formatStandard,
} from "../body-profile/body-profile-format";
import { recordFieldErrorText } from "../weight-records/weight-record-format";
import {
  ageOutOfRangeText,
  BODY_CONSENT_REQUIRED,
  BODY_REASON_PREFIX,
  NO_BODY_PROFILE,
  NO_CURRENT_WEIGHT,
  RECOMMENDATION_CHANGED_LINE,
  RECOMMENDATION_OUT_OF_RANGE,
  STALE_WEIGHT,
  standardAlreadySetText,
} from "./assistant-body-messages";

type BodyReasonSubject = {
  actionType?: AssistantProposalNote["actionType"];
  fieldErrors?: AssistantProposalNote["fieldErrors"];
  currentValues?: AssistantProposalNote["currentValues"];
  /** 적용 거절이면 그 줄의 바뀐 뒤 목표 종류 (양 칸 required의 빼고/늘리고, 50.3). 목록 사유는 모름 */
  goalKind?: "lose" | "gain" | "maintain" | null;
};

const BODY_ACTION_TYPES = new Set<string>([
  "update_body_profile",
  "save_body_profile",
  "record_weight",
  "recalculate_daily_standard",
  "apply_daily_standard",
]);

/** 몸 정보 할 일의 사유인가 (actionType으로 가른다) */
export function isBodyReason(subject: BodyReasonSubject): boolean {
  return (
    subject.actionType != null && BODY_ACTION_TYPES.has(subject.actionType)
  );
}

function prefixOf(actionType: BodyReasonSubject["actionType"]): string | null {
  if (actionType == null || !(actionType in BODY_REASON_PREFIX)) return null;
  return BODY_REASON_PREFIX[actionType as keyof typeof BODY_REASON_PREFIX];
}

function withPrefix(prefix: string | null, text: string): string {
  return prefix === null ? text : `${prefix}: ${text}`;
}

function currentNumber(
  subject: BodyReasonSubject,
  field: string,
): number | null {
  const value = subject.currentValues?.find(
    (item) => item.field === field,
  )?.value;
  return typeof value === "number" ? value : null;
}

function fieldErrorLines(subject: BodyReasonSubject, today: string): string {
  const errors = subject.fieldErrors ?? [];
  const isRecord = subject.actionType === "record_weight";
  return errors
    .map((error) => {
      const code = error.code as BodyFieldErrorCode;
      return isRecord
        ? recordFieldErrorText(error.field as WeightRecordField, code)
        : fieldErrorText(error.field as BodyProfileField, code, {
            today,
            goalKind: subject.goalKind ?? null,
          });
    })
    .join("\n");
}

export function bodyReasonMessage(
  reason: string,
  subject: BodyReasonSubject,
  today: string,
): string | null {
  const prefix = prefixOf(subject.actionType);
  switch (reason) {
    case "body_consent_required":
      return BODY_CONSENT_REQUIRED;
    case "no_body_profile":
      return NO_BODY_PROFILE;
    case "no_current_weight":
      return NO_CURRENT_WEIGHT;
    case "stale_weight":
      return STALE_WEIGHT;
    case "age_out_of_range":
      return ageOutOfRangeText(currentNumber(subject, "age"));
    case "recommendation_out_of_range":
      return RECOMMENDATION_OUT_OF_RANGE;
    case "recommendation_changed":
      return RECOMMENDATION_CHANGED_LINE;
  }
  if (!isBodyReason(subject)) return null;
  switch (reason) {
    case "already_set": {
      const kcal = currentNumber(subject, "dailyKcal");
      const protein = currentNumber(subject, "dailyProteinG");
      if (kcal === null || protein === null) return null;
      return standardAlreadySetText(formatStandard(kcal, protein));
    }
    case "invalid_input": {
      const lines = fieldErrorLines(subject, today);
      if (lines === "") return null;
      // 여러 칸이면 칸마다 한 줄, 줄마다 앞자리
      return lines
        .split("\n")
        .map((line) => withPrefix(prefix, line))
        .join("\n");
    }
    default:
      return null;
  }
}

/** 사유 칸 단추 (50.4): 몸 정보 화면 열기 · 설정 화면으로 가기. 없으면 null */
export function bodyReasonAction(
  reason: string,
): "body_profile" | "settings" | null {
  switch (reason) {
    case "body_consent_required":
    case "no_body_profile":
    case "no_current_weight":
      return "body_profile";
    case "age_out_of_range":
      return "settings";
    default:
      return null;
  }
}
