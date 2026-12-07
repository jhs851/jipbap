/**
 * 몸무게 넣기·고치기 화면의 입력 값 (docs/design-v3/19-weight-records.md 49.3).
 * 칸은 글자로 들고, 보낼 때 숫자로 바꾼다. 검사는 서버와 같은 함수(parseWeightRecordInput)를 먼저 쓴다.
 */
import type { WeightRecordView } from "../../../domain/body-profile.ts";
import {
  type BodyFieldError,
  parseWeightRecordInput,
  type WeightRecordField,
} from "../../../domain/body-profile-input.ts";
import { formatTenths } from "../body-profile/body-profile-format";

export type WeightEntryDraft = {
  /** YYYY-MM-DD. 고치기에서는 바꿀 수 없다 */
  date: string;
  weightKg: string;
  skeletalMuscleKg: string;
};

/**
 * 처음 값: 넣기는 오늘·빈 칸, 고치기는 그 줄의 값.
 * 몸무게 없는 건강 앱 줄이면 몸무게 칸이 비고, 건강 앱 줄의 골격근량은 늘 비운다 (49.3 칸 표).
 */
export function draftOf(
  record: WeightRecordView | null,
  today: string,
): WeightEntryDraft {
  if (record === null) {
    return { date: today, weightKg: "", skeletalMuscleKg: "" };
  }
  return {
    date: record.date,
    weightKg: record.weightKg === null ? "" : formatTenths(record.weightKg),
    skeletalMuscleKg:
      record.source === "manual" && record.skeletalMuscleKg !== null
        ? formatTenths(record.skeletalMuscleKg)
        : "",
  };
}

function numberOf(value: string): number | string | undefined {
  if (value === "") return undefined;
  const parsed = Number(value);
  // 숫자로 읽히지 않으면 글자 그대로 보내 서버가 invalid로 알리게 한다
  return Number.isFinite(parsed) ? parsed : value;
}

/** 저장 본문 (`PUT /api/weight-records/{date}`, api-v3 8.5). 골격근량이 비면 보내지 않는다 */
export function bodyOf(draft: WeightEntryDraft): Record<string, unknown> {
  const body: Record<string, unknown> = { weightKg: numberOf(draft.weightKg) };
  const skeletal = numberOf(draft.skeletalMuscleKg);
  if (skeletal !== undefined) body.skeletalMuscleKg = skeletal;
  return body;
}

/** 보내기 전 검사 (api-v3 8.5 "앱이 미리 검사에 써도 됨"). 통과하면 빈 목록 */
export function precheck(
  draft: WeightEntryDraft,
  today: string,
): BodyFieldError<WeightRecordField>[] {
  const parsed = parseWeightRecordInput(draft.date, bodyOf(draft), today);
  return parsed.ok ? [] : parsed.errors;
}

/** 처음 값에서 바뀐 칸이 있는가 (고치기의 저장 단추, 뒤로 가기의 버리기 경고창) */
export function draftChanged(
  draft: WeightEntryDraft,
  loaded: WeightEntryDraft,
): boolean {
  return (
    draft.date !== loaded.date ||
    draft.weightKg !== loaded.weightKg ||
    draft.skeletalMuscleKg !== loaded.skeletalMuscleKg
  );
}

/** 칸 순서 (맨 위 오류 칸으로 스크롤할 때, 49.3 표의 위에서 아래) */
export const WEIGHT_FIELD_ORDER: readonly WeightRecordField[] = [
  "date",
  "weightKg",
  "skeletalMuscleKg",
];
