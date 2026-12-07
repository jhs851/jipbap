/**
 * 몸 정보 입력 화면의 입력 값 (docs/design-v3/18-body-profile.md 48.3). 순수 함수만 둔다.
 * - 숫자 칸은 입력한 글자 그대로 두고, 보낼 때 JSON 숫자로 바꾼다 (서버는 글자 "75.0"을 invalid로 본다)
 * - 소수 칸은 첫째 자리까지만 받는다 (api-v3 8.6 "화면은 첫째 자리까지만"). 정수 칸은 숫자만
 * - 몸무게 칸은 오늘 직접 기록이 있을 때만 채운다 (Q-D317-1 A, 48.3 "몸무게 칸")
 * - 기초대사량을 넣어 성별·키 묶음이 사라져도 저장된 성별·키·키 출처는 그대로 보낸다 (48.3 표 아래)
 * - 키 칸을 바꾸면(지우고 같은 값을 다시 쳐도) 출처는 직접(manual), 바꾸지 않았으면 저장된 출처 그대로 (48.3 "건강 앱 키")
 */
import type {
  BodyActivity,
  BodyGoalKind,
  BodyProfileReadView,
  BodySex,
  BodyValueSource,
  WeightRecordView,
} from "../../../domain/body-profile.ts";
import {
  type BodyFieldError,
  type BodyProfileField,
  parseBodyProfileInput,
} from "../../../domain/body-profile-input.ts";
import { formatTenths } from "./body-profile-format";
import type { BodyProfileBody } from "./body-profile-requests";

export type BodyInputDraft = {
  birthYear: string;
  weightKg: string;
  skeletalMuscleKg: string;
  bmrKcal: string;
  /** 잰 날 (기초대사량에 값이 있을 때만 쓴다). 처음은 오늘 */
  bmrMeasuredOn: string;
  sex: BodySex | null;
  heightCm: string;
  /** 불러온 뒤 키 칸을 고쳤는가 */
  heightEdited: boolean;
  /** 저장된 키 출처 (키를 고치지 않았으면 그대로 보낸다) */
  savedHeightSource: BodyValueSource | null;
  /** 빈 키 칸을 건강 앱의 키로 채웠으면 그 키를 기록한 날 (design-v3 51.6). 고치지 않고 저장하면 건강 앱 값 */
  healthHeightOn: string | null;
  activity: BodyActivity | null;
  strengthTraining: boolean | null;
  goalKind: BodyGoalKind | null;
  goalAmountKg: string;
  goalWeeks: string;
};

function text(value: number | null): string {
  return value === null ? "" : String(value);
}

function tenthsText(value: number | null): string {
  return value === null ? "" : formatTenths(value);
}

/**
 * 처음 값 (48.3 표 "처음 값 (새로 / 고칠 때)"). records는 오늘 직접 기록의 골격근량을 찾는 데만 쓴다 (없으면 비움).
 */
export function draftFromRead(
  read: BodyProfileReadView | null,
  records: readonly WeightRecordView[],
  today: string,
): BodyInputDraft {
  const profile = read?.profile ?? null;
  const todayManual = records.find(
    (record) => record.date === today && record.source === "manual",
  );
  const current = read?.currentWeight ?? null;
  const todayWeight =
    current !== null && current.date === today && current.source === "manual"
      ? current.weightKg
      : (todayManual?.weightKg ?? null);
  return {
    birthYear: text(profile?.birthYear ?? null),
    weightKg: tenthsText(todayWeight),
    skeletalMuscleKg: tenthsText(todayManual?.skeletalMuscleKg ?? null),
    bmrKcal: text(profile?.bmrKcal ?? null),
    bmrMeasuredOn: profile?.bmrMeasuredOn ?? today,
    sex: profile?.sex ?? null,
    heightCm: tenthsText(profile?.heightCm ?? null),
    heightEdited: false,
    savedHeightSource: profile?.heightSource ?? null,
    healthHeightOn: null,
    activity: profile?.activity ?? null,
    strengthTraining: profile?.strengthTraining ?? null,
    goalKind: profile?.goalKind ?? null,
    goalAmountKg:
      profile?.goalKind === "maintain"
        ? ""
        : tenthsText(profile?.goalAmountKg ?? null),
    goalWeeks:
      profile?.goalKind === "maintain" ? "" : text(profile?.goalWeeks ?? null),
  };
}

/** 소수 칸: 숫자와 점 하나, 소수 첫째 자리까지. 키패드의 쉼표(지역 설정)는 점으로 */
export function limitDecimal(input: string): string {
  const normalized = input.replace(/,/g, ".").replace(/[^0-9.]/g, "");
  const [whole, ...rest] = normalized.split(".");
  if (rest.length === 0) return whole;
  return `${whole}.${rest.join("").slice(0, 1)}`;
}

/** 정수 칸: 숫자만 */
export function limitInteger(input: string): string {
  return input.replace(/[^0-9]/g, "");
}

function numberOf(value: string): number | string | undefined {
  if (value === "") return undefined;
  const parsed = Number(value);
  // 숫자로 읽히지 않으면 글자 그대로 보내 서버가 invalid로 알리게 한다
  return Number.isFinite(parsed) ? parsed : value;
}

/** 빈 키 칸을 건강 앱의 키로 채운다 (51.6). 칸에 값이 있거나 사용자가 고친 뒤면 그대로 (지운 칸을 다시 채우지 않는다) */
export function withHealthHeight(
  draft: BodyInputDraft,
  height: { heightCm: number; date: string },
): BodyInputDraft {
  if (draft.heightCm !== "" || draft.heightEdited) return draft;
  return {
    ...draft,
    heightCm: tenthsText(height.heightCm),
    healthHeightOn: height.date,
  };
}

/** 저장 본문 (`PUT /api/body-profile`, api-v3 8.5). 빈 칸은 빼서 서버가 required로 알린다 */
export function bodyOf(draft: BodyInputDraft): BodyProfileBody {
  const body: BodyProfileBody = {
    birthYear: numberOf(draft.birthYear),
    weightKg: numberOf(draft.weightKg),
    skeletalMuscleKg: numberOf(draft.skeletalMuscleKg),
    sex: draft.sex ?? undefined,
    heightCm: numberOf(draft.heightCm),
    activity: draft.activity ?? undefined,
    strengthTraining: draft.strengthTraining ?? undefined,
    goalKind: draft.goalKind ?? undefined,
  };
  if (draft.heightCm !== "") {
    body.heightSource =
      !draft.heightEdited &&
      (draft.savedHeightSource === "health" || draft.healthHeightOn !== null)
        ? "health"
        : "manual";
  }
  if (draft.bmrKcal !== "") {
    body.bmrKcal = numberOf(draft.bmrKcal);
    body.bmrMeasuredOn = draft.bmrMeasuredOn;
  }
  if (draft.goalKind === "lose" || draft.goalKind === "gain") {
    body.goalAmountKg = numberOf(draft.goalAmountKg);
    body.goalWeeks = numberOf(draft.goalWeeks);
  }
  return Object.fromEntries(
    Object.entries(body).filter(([, value]) => value !== undefined),
  );
}

/**
 * 보내기 전 검사 (api-v3 8.5 "앱이 미리 검사에 써도 됨"). 서버와 같은 함수라 문구가 같다.
 * 통과하면 빈 목록. 서버가 저장 때 다시 검사한다.
 */
export function precheck(
  draft: BodyInputDraft,
  today: string,
): BodyFieldError<BodyProfileField>[] {
  const parsed = parseBodyProfileInput(bodyOf(draft), today);
  return parsed.ok ? [] : parsed.errors;
}

/** 불러온 값에서 바뀐 칸이 있는가 (뒤로 가기의 버리기 경고창, 48.3) */
export function draftChanged(
  draft: BodyInputDraft,
  loaded: BodyInputDraft,
): boolean {
  return JSON.stringify(bodyOf(draft)) !== JSON.stringify(bodyOf(loaded));
}

/** 칸 순서 (맨 위 오류 칸으로 스크롤할 때, 48.3 표의 위에서 아래) */
export const BODY_FIELD_ORDER: readonly BodyProfileField[] = [
  "birthYear",
  "weightKg",
  "skeletalMuscleKg",
  "bmrKcal",
  "bmrMeasuredOn",
  "sex",
  "heightCm",
  "heightSource",
  "activity",
  "strengthTraining",
  "goalKind",
  "goalAmountKg",
  "goalWeeks",
];
