/**
 * 날짜 계산. 날짜는 어디서나 YYYY-MM-DD 문자열이다 (docs/api.md 2장).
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

/** 월요일 날짜를 받아 그 주의 7일(월~일)을 돌려준다. 월요일이 아니면 오류다. */
export function weekDates(weekStart: string): string[] {
  if (weekdayOf(weekStart) !== "mon") {
    throw new Error(`주의 시작은 월요일이어야 한다: "${weekStart}"`);
  }
  return WEEKDAYS.map((_, offset) => addDays(weekStart, offset));
}
