/**
 * 몸무게 기록의 표시용 글자 (docs/design-v3/19-weight-records.md 49.1~49.4, 51.6, v2 1.13).
 * 날짜는 YYYY-MM-DD 문자열을 잘라서 쓴다 (plan-format과 같은 이유).
 */
import type {
  BodyProfileReadView,
  WeightRecordView,
} from "../../../domain/body-profile.ts";
import type {
  BodyFieldErrorCode,
  WeightRecordField,
} from "../../../domain/body-profile-input.ts";
import { weekdayOf } from "../../../domain/date.ts";
import {
  formatBodyDate,
  formatTenths,
} from "../body-profile/body-profile-format";
import { formatDayForReader, WEEKDAY_SHORT } from "../plan/plan-format";
import {
  BODY_FAT_CLEARED,
  bodyFatClearedText,
  DELETE_HEALTH_NOTE,
  DELETE_LAST_NOTE,
  deleteBodyText,
  existingDayText,
  FIELD_ERROR,
  FIELD_ERROR_OTHER,
  HEALTH_EDIT_NOTE,
  NO_WEIGHT_VALUE,
  nextCurrentText,
  SOURCE_LABEL,
} from "./weight-record-messages";

/** 몸무게 기록 화면의 하루 (`12.7(월)`, 달 머리말이 연도를 알려 연도가 없다, 49.2) */
export function formatRecordDay(date: string): string {
  const [, month, day] = date.split("-").map(Number);
  return `${month}.${day}(${WEEKDAY_SHORT[weekdayOf(date)]})`;
}

/** 달 묶음 머리말 (`2026년 12월`) */
export function formatMonthHeader(date: string): string {
  const [year, month] = date.split("-").map(Number);
  return `${year}년 ${month}월`;
}

/** 최신순 기록을 달마다 나눈다 (49.2). 달 안의 순서는 그대로 */
export function groupByMonth(
  records: readonly WeightRecordView[],
): { month: string; records: WeightRecordView[] }[] {
  const groups: { month: string; records: WeightRecordView[] }[] = [];
  for (const record of records) {
    const month = record.date.slice(0, 7);
    const last = groups.at(-1);
    if (last !== undefined && last.month === month) last.records.push(record);
    else groups.push({ month, records: [record] });
  }
  return groups;
}

/**
 * 줄의 값 (49.2 표, 51.6): 직접 `72.4 kg · 골격근량 33.1 kg`, 건강 앱 `73.4 kg · 체지방률 18.2%`,
 * 몸무게 없이 체지방률만 `몸무게 없음 · 체지방률 18.2%`
 */
export function recordValueText(record: WeightRecordView): string {
  const parts = [
    record.weightKg === null
      ? NO_WEIGHT_VALUE
      : `${formatTenths(record.weightKg)} kg`,
  ];
  if (record.skeletalMuscleKg !== null) {
    parts.push(`골격근량 ${formatTenths(record.skeletalMuscleKg)} kg`);
  }
  if (record.bodyFatPct !== null) {
    parts.push(`체지방률 ${formatTenths(record.bodyFatPct)}%`);
  }
  return parts.join(" · ");
}

/** 줄의 VoiceOver 이름 (49.2): "12월 5일 토요일, 73.4킬로그램, 체지방률 18.2퍼센트, 건강 앱" */
export function recordReaderText(record: WeightRecordView): string {
  const parts = [formatDayForReader(record.date)];
  parts.push(
    record.weightKg === null
      ? NO_WEIGHT_VALUE
      : `${formatTenths(record.weightKg)}킬로그램`,
  );
  if (record.skeletalMuscleKg !== null) {
    parts.push(`골격근량 ${formatTenths(record.skeletalMuscleKg)}킬로그램`);
  }
  if (record.bodyFatPct !== null) {
    parts.push(`체지방률 ${formatTenths(record.bodyFatPct)}퍼센트`);
  }
  parts.push(SOURCE_LABEL[record.source]);
  return parts.join(", ");
}

/** 지금 몸무게 칸 (49.1 3번): 라벨 `73.4 kg`, 값 `12.5(토) · 건강 앱`, 오늘이면 `오늘 · 직접` */
export function currentWeightRowOf(
  read: BodyProfileReadView,
  today: string,
): { label: string; value: string; reader: string } | null {
  const current = read.currentWeight;
  if (current === null) return null;
  const source = SOURCE_LABEL[current.source];
  const day =
    current.date === today ? "오늘" : formatBodyDate(current.date, today);
  return {
    label: `${formatTenths(current.weightKg)} kg`,
    value: `${day} · ${source}`,
    reader: `${formatTenths(current.weightKg)}킬로그램, ${current.date === today ? "오늘" : formatDayForReader(current.date)}, ${source}`,
  };
}

/** 그날 기록의 짧은 모양 (`73.4 kg · 건강 앱`, 49.3 넣기 설명 줄) */
export function recordSummaryText(record: WeightRecordView): string {
  const weight =
    record.weightKg === null
      ? NO_WEIGHT_VALUE
      : `${formatTenths(record.weightKg)} kg`;
  return `${weight} · ${SOURCE_LABEL[record.source]}`;
}

/**
 * 넣기에서 고른 날에 이미 기록이 있을 때 묶음 아래 설명 줄 (49.3): **이 날 기록 {73.4 kg · 건강 앱}이 있습니다. …**
 * 건강 앱 줄이면 체지방률이 지워진다는 문장을 더한다. 그날 기록이 없으면 null
 */
export function existingDayNoteOf(
  record: WeightRecordView | undefined,
): string | null {
  if (record === undefined) return null;
  const sentence = existingDayText(recordSummaryText(record));
  return record.source === "health"
    ? `${sentence} ${BODY_FAT_CLEARED}`
    : sentence;
}

/**
 * 고치기에서 건강 앱 줄일 때 묶음 위 설명 줄 (49.3, 51.6). 체지방률이 있으면 **이 날의 체지방률 {18.2}%는 지워집니다.**를 더한다.
 * 직접 줄이면 null
 */
export function healthEditNoteOf(record: WeightRecordView): string | null {
  if (record.source !== "health") return null;
  return record.bodyFatPct === null
    ? HEALTH_EDIT_NOTE
    : `${HEALTH_EDIT_NOTE} ${bodyFatClearedText(formatTenths(record.bodyFatPct))}`;
}

/** 칸 아래 오류 문구 (49.3 표). 모르는 칸·코드는 "이 항목을 확인해 주세요." */
export function recordFieldErrorText(
  field: WeightRecordField,
  code: BodyFieldErrorCode,
): string {
  const byCode: Partial<Record<BodyFieldErrorCode, string>> =
    FIELD_ERROR[field];
  return byCode[code] ?? FIELD_ERROR_OTHER;
}

/**
 * 지우기 경고창 본문 (49.3, 51.6). records는 최신순 목록(지울 줄 포함).
 * - 건강 앱 줄이면 "건강 앱의 기록은 그대로입니다."
 * - 지우는 줄이 지금 몸무게(몸무게가 있는 가장 최근 줄)이고 몸무게가 있는 다른 줄이 있으면 다음 지금 몸무게
 * - 남는 줄이 없으면 다시 계산하려면 새로 넣어야 한다는 문장
 */
export function deleteAlertBody(
  record: WeightRecordView,
  records: readonly WeightRecordView[],
  today: string,
): string {
  const sentences = [
    deleteBodyText(
      formatBodyDate(record.date, today),
      record.weightKg === null
        ? NO_WEIGHT_VALUE
        : `${formatTenths(record.weightKg)} kg`,
    ),
  ];
  if (record.source === "health") sentences.push(DELETE_HEALTH_NOTE);
  const others = records.filter((other) => other.date !== record.date);
  if (others.length === 0) {
    sentences.push(DELETE_LAST_NOTE);
    return sentences.join(" ");
  }
  const withWeight = records.filter((other) => other.weightKg !== null);
  const isCurrent = withWeight[0]?.date === record.date;
  const next = withWeight.find((other) => other.date !== record.date);
  if (isCurrent && next?.weightKg != null) {
    sentences.push(
      nextCurrentText(
        formatBodyDate(next.date, today),
        `${formatTenths(next.weightKg)} kg`,
      ),
    );
  }
  return sentences.join(" ");
}
