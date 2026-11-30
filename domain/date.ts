/**
 * 날짜 계산. 날짜는 어디서나 YYYY-MM-DD 문자열이다 (docs/archive/api.md 2장).
 * 문자열을 UTC 자정으로만 바꿔 계산하고 다시 문자열로 돌려주므로, 실행하는 곳의 시간대에 영향받지 않는다.
 */
import { WEEKDAYS, type Weekday } from "./settings.ts";

const MS_PER_DAY = 86_400_000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function formatUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** YYYY-MM-DD를 UTC 자정의 밀리초로 바꾼다. 모양이 틀리거나 없는 날짜(2월 30일 등)면 오류다. */
function toUtcMs(date: string): number {
  const match = DATE_PATTERN.exec(date);
  if (match === null) {
    throw new Error(`날짜는 YYYY-MM-DD 문자열이어야 한다: "${date}"`);
  }
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (formatUtc(ms) !== date) throw new Error(`없는 날짜다: "${date}"`);
  return ms;
}

/** 있는 날짜를 가리키는 YYYY-MM-DD 문자열인지. 주소처럼 밖에서 온 값을 쓰기 전에 검사한다. */
export function isDateString(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = DATE_PATTERN.exec(value);
  if (match === null) return false;
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return formatUtc(ms) === value;
}

/**
 * 주를 가리키는 값(그 주의 월요일 날짜)인지. 주소처럼 밖에서 온 값을 쓰기 전에 검사한다.
 * 월요일이 아닌 날짜, 없는 날짜, 글자가 아닌 값은 false다 (B2-01 3번: 앱용 API가 주 값 "abc"를 거절할 때 쓴다).
 */
export function isWeekStart(value: unknown): value is string {
  return isSupportedDate(value) && weekdayOf(value) === "mon";
}

/**
 * 다룰 수 있는 날짜인지: 날짜 모양이고, 그 주와 앞뒤 주가 모두 네 자리 연도 안에 든다.
 * 식단은 앞뒤 주를 함께 읽으므로(규칙 2의 주 경계), 9999-12-27 주처럼 다음 주가 10000년이면 DB가 날짜를 받지 못해
 * 500이 났다 (BUG2-04). 그런 주·날짜는 밖에서 온 값을 받을 때 거절한다 (주소면 400 invalid_input).
 */
export function isSupportedDate(value: unknown): value is string {
  if (!isDateString(value)) return false;
  const week = weekStartOf(value);
  return isDateString(addDays(week, -7)) && isDateString(addDays(week, 13));
}

/** 며칠 뒤(음수면 며칠 전)의 날짜. */
export function addDays(date: string, days: number): string {
  return formatUtc(toUtcMs(date) + days * MS_PER_DAY);
}

/** 그 날짜의 요일. */
export function weekdayOf(date: string): Weekday {
  // getUTCDay는 일요일이 0이다. WEEKDAYS는 월요일이 0이다.
  const sundayFirst = new Date(toUtcMs(date)).getUTCDay();
  return WEEKDAYS[(sundayFirst + 6) % 7];
}

/** 그 날짜가 속한 주의 월요일 (B-13 2번). 주는 월요일에 시작한다. */
export function weekStartOf(date: string): string {
  return addDays(date, -WEEKDAYS.indexOf(weekdayOf(date)));
}

/** 두 날짜 사이의 날 수 (to − from). to가 앞이면 음수다. */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / MS_PER_DAY);
}

/** 월요일 날짜를 받아 그 주의 7일(월~일)을 돌려준다. 월요일이 아니면 오류다. */
export function weekDates(weekStart: string): string[] {
  if (weekdayOf(weekStart) !== "mon") {
    throw new Error(`주의 시작은 월요일이어야 한다: "${weekStart}"`);
  }
  return WEEKDAYS.map((_, offset) => addDays(weekStart, offset));
}
