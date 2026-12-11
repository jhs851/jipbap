/**
 * 대화의 몸 정보 줄 셋의 제목과 자세한 줄 (docs/design-v3/20-talk-body.md 50.1). 서버가 미리 본 "전 → 후"(`preview.fields`,
 * 바뀐 칸만)와 하루 기준 줄의 계산 정보(`outcome.standard`)를 글로 옮길 뿐 다시 계산하지 않는다.
 * 목표 날짜만은 바뀐 칸에 없을 수 있어(정한 날이 이미 오늘) 서버와 같은 domain 함수로 채운다.
 */
import type {
  AssistantProposalLine,
  AssistantProposalNote,
} from "../../../domain/assistant-action.ts";
import type {
  BodyAction,
  BodyProfileSaveBody,
  BodyStandardPreview,
} from "../../../domain/assistant-body-action.ts";
import type { FieldChange } from "../../../domain/assistant-settings-action.ts";
import type { BodyGoalKind } from "../../../domain/body-profile.ts";
import { goalTargetOf } from "../../../domain/daily-standard.ts";
import {
  formatBodyDate,
  formatKcal,
  formatStandard,
  formatTenths,
} from "../body-profile/body-profile-format";
import {
  ACTIVITY_OPTIONS,
  BMR_NOT_ENTERED,
  belowBmrText,
  CALCULATED_VALUE,
  ENTERED_VALUE,
  GOAL_LABELS,
  LABEL,
  SEX_LABELS,
  STRENGTH_LABELS,
  WARNING_TEXT,
} from "../body-profile/body-profile-messages";
import {
  bodyFatClearedText,
  NO_WEIGHT_VALUE,
  SOURCE_LABEL,
} from "../weight-records/weight-record-messages";
import {
  APPLY_STANDARD_TITLE,
  BELOW_BMR_LINE,
  GOAL_REACHED_LINE,
  GOAL_RESET,
  GOAL_RESET_FROM_TODAY,
  NEW_RECORD,
  NUMBERS_SHOWN_TO_USER_ONLY,
  OUT_OF_RANGE_GOAL_NOTICE,
  REMEASURE_LINE,
  RISK_FOOTNOTE,
  SAVE_PROFILE_TITLE,
  TODAY_HEALTH_REPLACED,
} from "./assistant-body-messages";

type Value = FieldChange["before"];

export type BodyLineContent = {
  title: string;
  details: string[];
  /** 칸 안 알림 줄(warn): 계산 경고, 관찰 1의 무리한 목표 */
  warnings: string[];
  /** 경고 바로 아래 4의 footnote (무리한 목표 상담 권함) */
  warningNote: string | null;
  /** 칸 맨 아래 footnote들: 숫자를 AI에게 보내지 않음, 의학 조언 문구 (줄을 빼도 보인다) */
  footnotes: string[];
};

type Fields = (name: string) => FieldChange | undefined;

function fieldsOf(line: AssistantProposalLine): Fields {
  const fields = line.preview.fields ?? [];
  return (name) => fields.find((field) => field.field === name);
}

function num(value: Value): number | null {
  return typeof value === "number" ? value : null;
}

function str(value: Value): string | null {
  return typeof value === "string" ? value : null;
}

/** 몸 정보 줄인가 */
export function isBodyLine(line: AssistantProposalLine): boolean {
  const type = line.preview.action.type;
  return (
    type === "save_body_profile" ||
    type === "record_weight" ||
    type === "apply_daily_standard"
  );
}

/** 하루 기준 바꾸기 줄인가 (묶음 꼬리말, 경고창) */
export function isStandardLine(line: AssistantProposalLine): boolean {
  return line.preview.action.type === "apply_daily_standard";
}

/** 하루 기준 줄의 계산 정보. 거절된 줄이면 null */
export function standardOf(
  line: AssistantProposalLine,
): BodyStandardPreview | null {
  const outcome = line.preview.outcome;
  return outcome.ok && "standard" in outcome ? outcome.standard : null;
}

/**
 * 경고 줄 (50.1 ③ 계산 경고, 50.3 경고창 본문). 서버가 기초대사량 숫자를 주면 `below_bmr`에도 숫자 (design-v3 56.1,
 * 48.4와 같은 문장). 주지 않으면(B3-66 전 서버) 숫자 없는 문장
 */
export function standardWarningTexts(standard: BodyStandardPreview): string[] {
  return standard.warnings.map((warning) => {
    if (warning !== "below_bmr") return WARNING_TEXT[warning];
    return standard.bmrKcal === undefined
      ? BELOW_BMR_LINE
      : belowBmrText(formatKcal(standard.bmrKcal));
  });
}

/** 3번 자세한 줄: `기초대사량 1,674 kcal · 계산값(어림)`, 숫자가 없으면 `기초대사량: 계산값(어림)` (56.1) */
function bmrDetail(standard: BodyStandardPreview): string {
  const source =
    standard.bmrSource === "entered" ? ENTERED_VALUE : CALCULATED_VALUE;
  return standard.bmrKcal === undefined
    ? `${LABEL.bmr}: ${source}`
    : `${LABEL.bmr} ${formatKcal(standard.bmrKcal)} kcal · ${source}`;
}

function dayText(date: string, today: string): string {
  return date === today ? "오늘" : formatBodyDate(date, today);
}

function weightText(value: number | null): string {
  return value === null ? NO_WEIGHT_VALUE : formatTenths(value);
}

type Goal = {
  kind: BodyGoalKind | null;
  amountKg: number | null;
  weeks: number | null;
};

function goalSummary(goal: Goal): string {
  if (goal.kind === null) return BMR_NOT_ENTERED;
  if (goal.kind === "maintain" || goal.amountKg === null || goal.weeks === null)
    return GOAL_LABELS.maintain;
  return `${GOAL_LABELS[goal.kind]} ${formatTenths(goal.amountKg)} kg · ${goal.weeks}주`;
}

function bmrText(
  kcal: number | null,
  measuredOn: string | null,
  today: string,
) {
  if (kcal === null || measuredOn === null) return BMR_NOT_ENTERED;
  return `${formatKcal(kcal)} kcal · ${formatBodyDate(measuredOn, today)} 잰 값`;
}

function heightText(cm: number | null, source: Value): string {
  if (cm === null) return BMR_NOT_ENTERED;
  return source === "health"
    ? `${formatTenths(cm)} cm (건강 앱)`
    : `${formatTenths(cm)} cm`;
}

function activityText(value: Value): string {
  return ACTIVITY_OPTIONS.find((option) => option.value === value)?.title ?? "";
}

function strengthText(value: Value): string {
  return value === true ? STRENGTH_LABELS.yes : STRENGTH_LABELS.no;
}

/** 저장 뒤 목표 날짜·몸무게 (`2027.3.8(월)까지 70.0 kg`). 유지면 null */
function goalTargetText(
  input: BodyProfileSaveBody,
  field: Fields,
  today: string,
): string | null {
  const { goalKind, goalAmountKg, goalWeeks, weightKg } = input;
  if (
    goalKind === null ||
    goalKind === "maintain" ||
    goalAmountKg === null ||
    goalWeeks === null ||
    weightKg === null
  ) {
    return null;
  }
  // 목표를 바꾸면 정한 날이 오늘이 된다 (api-v3 8.5). 바뀐 칸에 있으면 그 값, 없으면 서버와 같은 계산
  const computed = goalTargetOf(
    { kind: goalKind, amountKg: goalAmountKg, weeks: goalWeeks },
    weightKg,
    str(field("goalSetOn")?.after ?? null) ?? today,
  );
  const date =
    str(field("goalTargetDate")?.after ?? null) ?? computed.targetDate;
  const kg =
    num(field("goalTargetWeightKg")?.after ?? null) ?? computed.targetWeightKg;
  return `${formatBodyDate(date, today)}까지 ${formatTenths(kg)} kg`;
}

/** 오늘 몸무게 줄 (늘 있다) + 건강 앱 줄이었으면 설명 줄 */
function todayWeightLines(input: BodyProfileSaveBody, field: Fields): string[] {
  const after = input.weightKg ?? 0;
  const weight = field("weightKg");
  const source = field("weightSource");
  const skeletal =
    input.skeletalMuscleKg === null
      ? ""
      : ` · 골격근량 ${formatTenths(input.skeletalMuscleKg)} kg`;
  const existed = source !== undefined ? source.before !== null : true;
  const before = num(weight?.before ?? null);
  const line = !existed
    ? `오늘 몸무게 ${formatTenths(after)} kg${skeletal} (${NEW_RECORD})`
    : weight !== undefined && before !== null
      ? `오늘 몸무게 ${formatTenths(before)} → ${formatTenths(after)} kg${skeletal}`
      : `오늘 몸무게 ${formatTenths(after)} kg${skeletal}`;
  return source?.before === "health" ? [line, TODAY_HEALTH_REPLACED] : [line];
}

function firstProfileDetails(
  input: BodyProfileSaveBody,
  field: Fields,
  today: string,
): string[] {
  const basic = [`${input.birthYear}년생`];
  if (input.sex !== null) basic.push(SEX_LABELS[input.sex]);
  if (input.heightCm !== null)
    basic.push(`키 ${heightText(input.heightCm, input.heightSource)}`);
  const goal = goalSummary({
    kind: input.goalKind,
    amountKg: input.goalAmountKg,
    weeks: input.goalWeeks,
  });
  const target = goalTargetText(input, field, today);
  return [
    basic.join(" · "),
    ...(input.bmrKcal === null
      ? []
      : [`기초대사량 ${bmrText(input.bmrKcal, input.bmrMeasuredOn, today)}`]),
    ...todayWeightLines(input, field),
    `활동량 ${activityText(input.activity)} · 근력 운동 ${strengthText(input.strengthTraining)}`,
    target === null ? `목표 ${goal}` : `목표 ${goal} → ${target}`,
  ];
}

function editProfileDetails(
  input: BodyProfileSaveBody,
  field: Fields,
  today: string,
): string[] {
  const lines: string[] = [];
  const before = (name: keyof BodyProfileSaveBody | "goalSetOn"): Value => {
    const change = field(name);
    if (change !== undefined) return change.before;
    return name === "goalSetOn" ? null : input[name];
  };
  const birth = field("birthYear");
  if (birth !== undefined)
    lines.push(`${LABEL.birthYear} ${birth.before} → ${birth.after}년`);
  if (field("bmrKcal") !== undefined || field("bmrMeasuredOn") !== undefined) {
    lines.push(
      `${LABEL.bmr} ${bmrText(num(before("bmrKcal")), str(before("bmrMeasuredOn")), today)} → ${bmrText(input.bmrKcal, input.bmrMeasuredOn, today)}`,
    );
  }
  const sex = field("sex");
  if (sex !== undefined) {
    const label = (value: Value) =>
      value === "male" || value === "female"
        ? SEX_LABELS[value]
        : BMR_NOT_ENTERED;
    lines.push(`${LABEL.sex} ${label(sex.before)} → ${label(sex.after)}`);
  }
  if (field("heightCm") !== undefined || field("heightSource") !== undefined) {
    const was = num(before("heightCm"));
    const wasSource = before("heightSource");
    // 출처가 같으면 단위는 뒤에 한 번 (`키 175.0 → 180.0 cm`)
    lines.push(
      was !== null &&
        input.heightCm !== null &&
        wasSource !== "health" &&
        input.heightSource !== "health"
        ? `${LABEL.height} ${formatTenths(was)} → ${formatTenths(input.heightCm)} cm`
        : `${LABEL.height} ${heightText(was, wasSource)} → ${heightText(input.heightCm, input.heightSource)}`,
    );
  }
  const activity = field("activity");
  if (activity !== undefined)
    lines.push(
      `${LABEL.activity} ${activityText(activity.before)} → ${activityText(activity.after)}`,
    );
  const strength = field("strengthTraining");
  if (strength !== undefined)
    lines.push(
      `${LABEL.strength} ${strengthText(strength.before)} → ${strengthText(strength.after)}`,
    );
  const goalChanged = [
    "goalKind",
    "goalAmountKg",
    "goalWeeks",
    "goalSetOn",
    "goalTargetWeightKg",
    "goalTargetDate",
  ].some((name) => field(name) !== undefined);
  if (goalChanged) {
    const was = goalSummary({
      kind: before("goalKind") as BodyGoalKind | null,
      amountKg: num(before("goalAmountKg")),
      weeks: num(before("goalWeeks")),
    });
    const now = goalSummary({
      kind: input.goalKind,
      amountKg: input.goalAmountKg,
      weeks: input.goalWeeks,
    });
    const target = goalTargetText(input, field, today);
    if (was === now) {
      // 끝난 목표를 같은 값으로 다시 저장: 목표가 오늘부터 새로 정해진다
      lines.push(
        target === null
          ? `${LABEL.goal} ${GOAL_RESET}`
          : `${LABEL.goal} ${GOAL_RESET} → ${target}`,
      );
    } else {
      lines.push(`${LABEL.goal} ${was} → ${now}`);
      if (target !== null) {
        const reset =
          str(field("goalSetOn")?.before ?? null) === null
            ? ""
            : ` · ${GOAL_RESET_FROM_TODAY}`;
        lines.push(`→ ${target}${reset}`);
      }
    }
  }
  return [...lines, ...todayWeightLines(input, field)];
}

function emptyContent(title: string): BodyLineContent {
  return { title, details: [], warnings: [], warningNote: null, footnotes: [] };
}

/**
 * 몸 정보 줄의 글 (50.1). outOfRangeGoal은 관찰 1(50.5): 같은 목록의 사유에 recommendation_out_of_range가 있을 때
 * 몸 정보 저장 줄 칸 맨 아래 알림.
 */
export function bodyLineContent(
  line: AssistantProposalLine,
  action: BodyAction,
  today: string,
  outOfRangeGoal: boolean,
): BodyLineContent {
  const field = fieldsOf(line);
  switch (action.type) {
    case "save_body_profile": {
      const birth = field("birthYear");
      const first = birth !== undefined && birth.before === null;
      return {
        ...emptyContent(SAVE_PROFILE_TITLE),
        details: first
          ? firstProfileDetails(action.input, field, today)
          : editProfileDetails(action.input, field, today),
        warnings: outOfRangeGoal ? [OUT_OF_RANGE_GOAL_NOTICE] : [],
      };
    }
    case "record_weight": {
      const source = field("source");
      const weight = field("weightKg");
      const skeletal = field("skeletalMuscleKg");
      const bodyFat = num(field("bodyFatPct")?.before ?? null);
      const existed = source === undefined || source.before !== null;
      const details: string[] = [];
      if (!existed) details.push(NEW_RECORD);
      else {
        const was = weight === undefined ? action.weightKg : num(weight.before);
        const sourceChange =
          source === undefined
            ? ""
            : ` (${SOURCE_LABEL[source.before as "manual" | "health"]} → ${SOURCE_LABEL[source.after as "manual" | "health"]})`;
        details.push(
          `${weightText(was)} → ${formatTenths(action.weightKg)} kg${sourceChange}`,
        );
      }
      const skeletalAfter = num(skeletal?.after ?? null);
      if (skeletal !== undefined && skeletalAfter !== null) {
        const was = num(skeletal.before);
        details.push(
          was === null
            ? `골격근량 ${formatTenths(skeletalAfter)} kg`
            : `골격근량 ${formatTenths(was)} → ${formatTenths(skeletalAfter)} kg`,
        );
      }
      if (bodyFat !== null)
        details.push(bodyFatClearedText(formatTenths(bodyFat)));
      return {
        ...emptyContent(recordWeightTitle(action.date, action.weightKg, today)),
        details,
      };
    }
    case "apply_daily_standard": {
      const kcal = field("dailyKcal");
      const protein = field("dailyProteinG");
      const standard = standardOf(line);
      const details = [
        kcal === undefined || num(kcal.before) === null
          ? `칼로리 ${formatKcal(action.kcal)} kcal`
          : `칼로리 ${formatKcal(num(kcal.before) ?? 0)} → ${formatKcal(action.kcal)} kcal`,
        protein === undefined || num(protein.before) === null
          ? `단백질 ${action.proteinG} g`
          : `단백질 ${protein.before} → ${action.proteinG} g`,
      ];
      if (standard === null)
        return { ...emptyContent(APPLY_STANDARD_TITLE), details };
      details.push(bmrDetail(standard));
      if (standard.goalReached) details.push(GOAL_REACHED_LINE);
      if (standard.remeasureBmr) details.push(REMEASURE_LINE);
      const warnings = standardWarningTexts(standard);
      return {
        title: APPLY_STANDARD_TITLE,
        details,
        warnings,
        warningNote: warnings.length > 0 ? RISK_FOOTNOTE : null,
        footnotes: [
          ...(standard.numbersShownToUserOnly
            ? [NUMBERS_SHOWN_TO_USER_ONLY]
            : []),
          standard.disclaimer,
        ],
      };
    }
  }
}

function recordWeightTitle(
  date: string,
  weightKg: number,
  today: string,
): string {
  return `몸무게 기록: ${dayText(date, today)} ${formatTenths(weightKg)} kg`;
}

/** 지난 할 일 칸·대화 기록의 제목 한 줄 (50.1 표). 몸 정보 줄이 아니면 null */
export function bodyPastTitle(action: BodyAction, today: string): string {
  switch (action.type) {
    case "save_body_profile":
      return SAVE_PROFILE_TITLE;
    case "record_weight":
      return recordWeightTitle(action.date, action.weightKg, today);
    case "apply_daily_standard":
      return `하루 기준 → ${formatStandard(action.kcal, action.proteinG)}`;
  }
}

/**
 * 관찰 3 (50.5): 몸 정보 저장 줄과 겹치는 몸무게 기록 줄 — 날짜가 오늘이고 몸무게(말했으면 골격근량도)가 저장 줄의 오늘 몸무게와 같다.
 * 그리지 않고 적용에도 보내지 않으며 개수에도 세지 않는다.
 */
export function hiddenBodyLineIds(
  lines: readonly AssistantProposalLine[],
  today: string,
): Set<string> {
  const save = lines.find(
    (line) => line.preview.action.type === "save_body_profile",
  )?.preview.action;
  const hidden = new Set<string>();
  if (save === undefined || save.type !== "save_body_profile") return hidden;
  for (const line of lines) {
    const action = line.preview.action;
    if (action.type !== "record_weight") continue;
    if (
      action.date === today &&
      action.weightKg === save.input.weightKg &&
      (action.skeletalMuscleKg === null ||
        action.skeletalMuscleKg === save.input.skeletalMuscleKg)
    ) {
      hidden.add(line.id);
    }
  }
  return hidden;
}

/** 관찰 1 (50.5): 사유에 recommendation_out_of_range가 있으면 몸 정보 저장 줄은 처음에 체크를 풀어 둔다 */
export function hasOutOfRangeGoal(
  notes: readonly AssistantProposalNote[],
): boolean {
  return notes.some((note) => note.reason === "recommendation_out_of_range");
}
