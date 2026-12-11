/**
 * 몸무게 변화 답 (v3 묶음 바 B3-63, C-19, docs/api-v3.md 18장). 순수 함수다(DB·AI·시계 없음, 앱도 import할 수 있다).
 *
 * "이번 달 몸무게 얼마나 빠졌어?" 같은 말에 서버가 몸무게 기록으로 변화를 계산하고 **답 글까지 서버가 짓는다.**
 * AI는 기간(from·to)만 정하고 숫자는 받지 않는다. 그래서
 * - 답의 숫자는 늘 기록으로 계산한 값이다(AI가 숫자를 만들지 않음, B2-30).
 * - 건강 앱 값·직접 기록 최신 10줄보다 오래된 기록도 AI로 가지 않는다(팀 기본값 9, api-v3 8.8 — ② 문구 "최근 몸무게 기록" 그대로).
 *
 * 기간의 시작·끝 규칙 (B3-63 1번):
 * - 기간은 from~to(둘 다 그날 포함). to가 오늘보다 뒤면 오늘까지로 줄인다("이번 달"이면 to가 그달 마지막 날이어도 됨).
 * - 기간 안에서 몸무게가 있는 기록 가운데 **가장 이른 날이 시작, 가장 늦은 날이 끝**이다. 기간 밖의 기록은 쓰지 않는다.
 * - 시작과 끝이 다른 날이어야 비교한다. 기간 안 기록이 없거나 하루뿐이면 숫자 없이 "비교할 수 없음"(2번).
 * - 직접·건강 앱 기록을 모두 쓴다(숫자는 사용자에게만 보인다, 3번 numbersShownToUserOnly 방식). 체지방률만 있는 건강 앱 줄은 몸무게가 없어 쓰지 않는다.
 * - 변화 = 끝 − 시작, 0.1 kg 단위(기록이 0.1 kg 단위라 안에서는 정수 1/10 kg로 셈해 부동소수 오차가 없다).
 */
import type { BodyValueSource } from "./body-profile.ts";
import { isDateString, weekdayOf } from "./date.ts";
import type { Weekday } from "./settings.ts";

export type WeightChangeRecord = {
  date: string;
  weightKg: number | null;
  source: BodyValueSource;
};

export type WeightChangePoint = {
  date: string;
  weightKg: number;
  source: BodyValueSource;
};

export type WeightChange =
  | {
      ok: true;
      from: string;
      to: string;
      start: WeightChangePoint;
      end: WeightChangePoint;
      /** 끝 − 시작 (kg, 0.1 단위). 음수면 줄었다 */
      changeKg: number;
    }
  | {
      ok: false;
      reason: "not_enough_records";
      from: string;
      to: string;
      /** 기간 안 몸무게 기록이 있는 날 (0개 또는 1개) */
      dates: string[];
    };

export type WeightChangePeriodError = {
  ok: false;
  reason: "invalid_input";
  errors: { field: "from" | "to"; code: "invalid" | "after_to" }[];
};

/**
 * AI가 보낸 기간을 검사한다. 날짜 모양이 아니면 invalid, from이 to보다 뒤면 from의 after_to.
 * to가 오늘보다 뒤면 오늘로 줄인다. from이 오늘보다 뒤면(줄인 to보다 뒤) after_to다.
 */
export function weightChangePeriodOf(
  from: unknown,
  to: unknown,
  today: string,
): { ok: true; from: string; to: string } | WeightChangePeriodError {
  const errors: WeightChangePeriodError["errors"] = [];
  if (!isDateString(from)) errors.push({ field: "from", code: "invalid" });
  if (!isDateString(to)) errors.push({ field: "to", code: "invalid" });
  if (errors.length > 0) return { ok: false, reason: "invalid_input", errors };
  const end = (to as string) > today ? today : (to as string);
  if ((from as string) > end) {
    return {
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "from", code: "after_to" }],
    };
  }
  return { ok: true, from: from as string, to: end };
}

/** 기간 안 기록으로 변화를 계산한다. records의 순서는 상관없다. from·to는 weightChangePeriodOf를 거친 값. */
export function weightChangeOf(
  records: readonly WeightChangeRecord[],
  from: string,
  to: string,
): WeightChange {
  const inPeriod = records
    .filter(
      (record): record is WeightChangePoint =>
        record.weightKg !== null && record.date >= from && record.date <= to,
    )
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const start = inPeriod[0];
  const end = inPeriod.at(-1);
  if (start === undefined || end === undefined || start.date === end.date) {
    return {
      ok: false,
      reason: "not_enough_records",
      from,
      to,
      dates: inPeriod.map((record) => record.date),
    };
  }
  const tenths =
    Math.round(end.weightKg * 10) - Math.round(start.weightKg * 10);
  return {
    ok: true,
    from,
    to,
    start: pointOf(start),
    end: pointOf(end),
    changeKg: tenths / 10,
  };
}

function pointOf(record: WeightChangePoint): WeightChangePoint {
  return {
    date: record.date,
    weightKg: record.weightKg,
    source: record.source,
  };
}

/** 답 글의 머리. 대화의 다음 턴에 AI로 다시 보낼 때 이 글을 가리는 데도 쓴다(isWeightChangeAnswer). */
export const WEIGHT_CHANGE_ANSWER_HEAD = "몸무게 변화: ";

/** 다음 턴에 AI에게 "앞 턴에 보인 것"으로 보내는 글 (숫자 없음). */
export const WEIGHT_CHANGE_SHOWN_TO_AI =
  "[몸무게 변화 답을 보였다. 숫자는 사용자에게만 보였고 AI에게는 주지 않는다]";

const WEEKDAY_NAMES: Record<Weekday, string> = {
  mon: "월",
  tue: "화",
  wed: "수",
  thu: "목",
  fri: "금",
  sat: "토",
  sun: "일",
};

/**
 * 한 문장 안의 날들을 앱 표기로 (design-v3 56.7, v2 1.13). `12.1(화)`.
 * 그 가운데 하나라도 올해가 아니면 모두 연도를 붙인다: `2026.12.29(화)`.
 * 문장의 두 날(시작·끝, 또는 기간 from·to)과, 기간 안의 "하루뿐"인 날을 함께 받는다.
 */
function dayText(dates: readonly string[], today: string): string[] {
  const thisYear = today.slice(0, 4);
  const withYear = dates.some((date) => date.slice(0, 4) !== thisYear);
  return dates.map((date) => {
    const [year, month, day] = date.split("-").map(Number);
    const head = withYear ? `${year}.` : "";
    return `${head}${month}.${day}(${WEEKDAY_NAMES[weekdayOf(date)]})`;
  });
}

function kgText(value: number): string {
  return `${value.toFixed(1)} kg`;
}

/**
 * 사용자에게 보이는 답 글 (빌드 8의 답 말풍선 그대로, 문구 design-v3 56.7 확정). 예:
 * - 몸무게 변화: 12.1(화) 75.0 kg → 12.31(목) 73.4 kg, 1.6 kg 줄었습니다.
 * - 몸무게 변화: 12.1(화) 75.0 kg → 12.31(목) 73.7 kg, 1.3 kg 줄었습니다. 12.31(목) 값은 건강 앱에서 가져왔습니다.
 * - 몸무게 변화: 12.25(금) ~ 12.31(목)에는 몸무게 기록이 12.31(목) 하루뿐이라 비교할 수 없습니다.
 * "하루뿐"·건강 앱 문장의 날짜는 앞 문장의 같은 날과 같은 글이다(연도가 붙었으면 붙는다).
 */
export function formatWeightChangeAnswer(
  change: WeightChange,
  today: string,
): string {
  if (!change.ok) {
    const only = change.dates[0];
    const [from, to, onlyText] = dayText(
      only === undefined
        ? [change.from, change.to]
        : [change.from, change.to, only],
      today,
    );
    const period = `${from} ~ ${to}`;
    const body =
      onlyText === undefined
        ? `${period}에는 몸무게 기록이 없어 비교할 수 없습니다.`
        : `${period}에는 몸무게 기록이 ${onlyText} 하루뿐이라 비교할 수 없습니다.`;
    return `${WEIGHT_CHANGE_ANSWER_HEAD}${body}`;
  }
  const { start, end, changeKg } = change;
  const [startDay, endDay] = dayText([start.date, end.date], today);
  const amount = Math.abs(changeKg);
  const verdict =
    changeKg < 0
      ? `${kgText(amount)} 줄었습니다.`
      : changeKg > 0
        ? `${kgText(amount)} 늘었습니다.`
        : "변화가 없습니다.";
  const startHealth = start.source === "health";
  const endHealth = end.source === "health";
  const health =
    startHealth && endHealth
      ? " 두 값 모두 건강 앱에서 가져왔습니다."
      : startHealth
        ? ` ${startDay} 값은 건강 앱에서 가져왔습니다.`
        : endHealth
          ? ` ${endDay} 값은 건강 앱에서 가져왔습니다.`
          : "";
  return `${WEIGHT_CHANGE_ANSWER_HEAD}${startDay} ${kgText(start.weightKg)} → ${endDay} ${kgText(end.weightKg)}, ${verdict}${health}`;
}

/** 서버가 지은 몸무게 변화 답인가. 대화의 다음 턴에 AI로 다시 보낼 때 숫자를 가린다. */
export function isWeightChangeAnswer(text: string): boolean {
  return text.startsWith(WEIGHT_CHANGE_ANSWER_HEAD);
}
