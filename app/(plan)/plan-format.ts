/**
 * 식단 화면의 표시용 글자 (docs/design.md 1.11). 날짜는 YYYY-MM-DD 문자열을 잘라서 쓴다.
 * Date로 바꾸지 않는다 (서버는 UTC, 폰은 한국 시간이라 하루가 밀린다. docs/api.md 2장).
 * 계산(요일, 며칠 뒤)은 be의 domain/date.ts를 쓴다.
 */
import { addDays, weekdayOf } from "@/domain/date";
import type { Slot } from "@/domain/recipe";
import type { Weekday } from "@/domain/settings";

export const WEEKDAY_SHORT: Record<Weekday, string> = {
  mon: "월",
  tue: "화",
  wed: "수",
  thu: "목",
  fri: "금",
  sat: "토",
  sun: "일",
};

export const SLOT_LABELS: Record<Slot, string> = {
  lunch: "점심",
  snack: "간식",
  dinner: "저녁",
};

const numberFormat = new Intl.NumberFormat("ko-KR");

function splitDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
}

/** `12.2(수)`, 연도를 붙이면 `2026.12.28(월)` */
function formatRangeEnd(date: string, withYear: boolean) {
  const { year, month, day } = splitDate(date);
  const label = `${month}.${day}(${WEEKDAY_SHORT[weekdayOf(date)]})`;
  return withYear ? `${year}.${label}` : label;
}

/** 주의 날짜 범위. 시작일이나 종료일의 연도가 올해와 다르면 양쪽에 연도를 붙인다. */
export function formatWeekRange(weekStart: string, today: string) {
  const weekEnd = addDays(weekStart, 6);
  const thisYear = splitDate(today).year;
  const withYear =
    splitDate(weekStart).year !== thisYear ||
    splitDate(weekEnd).year !== thisYear;
  return `${formatRangeEnd(weekStart, withYear)} ~ ${formatRangeEnd(weekEnd, withYear)}`;
}

/** 주 라벨. weeksFromToday는 be가 준 값이다 (이번 주 0, 다음 주 1, 지난주 -1). */
export function formatWeekLabel(weeksFromToday: number) {
  if (weeksFromToday === 0) return "이번 주";
  if (weeksFromToday === 1) return "다음 주";
  if (weeksFromToday === -1) return "지난주";
  return weeksFromToday > 0
    ? `${weeksFromToday}주 뒤`
    : `${-weeksFromToday}주 전`;
}

/** 하루: `수 12.2` */
export function formatDayShort(date: string) {
  const { month, day } = splitDate(date);
  return `${WEEKDAY_SHORT[weekdayOf(date)]} ${month}.${day}`;
}

/** 스크린리더용 날짜: `12월 2일 수요일` */
export function formatDayForReader(date: string) {
  const { month, day } = splitDate(date);
  return `${month}월 ${day}일 ${WEEKDAY_SHORT[weekdayOf(date)]}요일`;
}

/** 스크린리더용 날짜, 요일 먼저: `수요일 12월 2일` (날 이동 버튼, 2.4) */
export function formatWeekdayFirstForReader(date: string) {
  const { month, day } = splitDate(date);
  return `${WEEKDAY_SHORT[weekdayOf(date)]}요일 ${month}월 ${day}일`;
}

/** 날짜 숫자 */
export function dayOfMonth(date: string) {
  return splitDate(date).day;
}

export function formatKcal(kcal: number) {
  return `${numberFormat.format(kcal)} kcal`;
}

/** `1,765 kcal · 단백질 150 g` */
export function formatNutrition(kcal: number, proteinG: number) {
  return `${formatKcal(kcal)} · 단백질 ${numberFormat.format(proteinG)} g`;
}

/** 설정의 현재 기준: `기준 1,800 kcal · 165 g` (2.4) */
export function formatStandard(dailyKcal: number, dailyProteinG: number) {
  return `기준 ${formatKcal(dailyKcal)} · ${numberFormat.format(dailyProteinG)} g`;
}
