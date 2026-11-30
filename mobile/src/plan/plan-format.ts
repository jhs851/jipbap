/**
 * 식단 화면의 표시용 글자 (docs/design-v2.md 1.13 = v1 docs/design.md 1.11).
 * 날짜는 YYYY-MM-DD 문자열을 잘라서 쓴다. Date로 바꾸지 않는다 (폰 시간대에 따라 하루가 밀린다).
 * 요일·며칠 뒤 계산은 be의 domain/date.ts를 쓴다 (docs/api-v2.md 2.5: 앱이 그대로 가져다 써도 된다).
 */
import { addDays, weekdayOf } from "../../../domain/date.ts";
import type { MealRating } from "../../../domain/meal-rating.ts";
import type { Slot } from "../../../domain/recipe.ts";
import type { Weekday } from "../../../domain/settings.ts";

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

/** 먹은 뒤 평가의 글자 (12.2, 12.3) */
export const RATING_LABELS: Record<MealRating, string> = {
  again: "또 먹을래",
  meh: "별로",
};

function splitDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
}

/** 세 자리마다 쉼표 (`1,685`). Intl에 기대지 않는다. */
export function formatNumber(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** `12.2(수)`, 연도를 붙이면 `2026.12.28(월)` */
function formatRangeEnd(date: string, withYear: boolean) {
  const { year, month, day } = splitDate(date);
  const label = `${month}.${day}(${WEEKDAY_SHORT[weekdayOf(date)]})`;
  return withYear ? `${year}.${label}` : label;
}

/** 주의 날짜 범위. 시작일이나 종료일의 연도가 올해와 다르면 양쪽에 연도를 붙인다. */
export function formatWeekRange(weekStart: string, today: string): string {
  const weekEnd = addDays(weekStart, 6);
  const thisYear = splitDate(today).year;
  const withYear =
    splitDate(weekStart).year !== thisYear ||
    splitDate(weekEnd).year !== thisYear;
  return `${formatRangeEnd(weekStart, withYear)} ~ ${formatRangeEnd(weekEnd, withYear)}`;
}

/** 주 라벨. weeksFromToday는 서버가 준 값이다 (이번 주 0, 다음 주 1, 지난주 -1). */
export function formatWeekLabel(weeksFromToday: number): string {
  if (weeksFromToday === 0) return "이번 주";
  if (weeksFromToday === 1) return "다음 주";
  if (weeksFromToday === -1) return "지난주";
  return weeksFromToday > 0
    ? `${weeksFromToday}주 뒤`
    : `${-weeksFromToday}주 전`;
}

/** 하루: `수 12.2` */
export function formatDayShort(date: string): string {
  const { month, day } = splitDate(date);
  return `${WEEKDAY_SHORT[weekdayOf(date)]} ${month}.${day}`;
}

/** 읽기용 날짜: `12월 2일 수요일` */
export function formatDayForReader(date: string): string {
  const { month, day } = splitDate(date);
  return `${month}월 ${day}일 ${WEEKDAY_SHORT[weekdayOf(date)]}요일`;
}

export function dayOfMonth(date: string): number {
  return splitDate(date).day;
}

export function formatKcal(kcal: number): string {
  return `${formatNumber(kcal)} kcal`;
}

/** `1,765 kcal · 단백질 150 g` */
export function formatNutrition(kcal: number, proteinG: number): string {
  return `${formatKcal(kcal)} · 단백질 ${formatNumber(proteinG)} g`;
}

/** 설정의 지금 기준: `기준 1,800 kcal · 165 g` (2.5) */
export function formatStandard(dailyKcal: number, dailyProteinG: number) {
  return `기준 ${formatKcal(dailyKcal)} · ${formatNumber(dailyProteinG)} g`;
}

/** 탄수·지방 한 값: `탄수 168 g` / 모르면 `탄수 값 없음` (13.1, Q41) */
function formatGrams(name: string, grams: number | null): string {
  return grams === null
    ? `${name} 값 없음`
    : `${name} ${formatNumber(grams)} g`;
}

/** 탄수·지방 줄: `탄수 168 g · 지방 61 g` (13.2, 13.3). 둘 다 없으면 bothMissing 글자 */
export function formatCarbFat(
  carbG: number | null,
  fatG: number | null,
  bothMissing: string,
): string {
  if (carbG === null && fatG === null) return bothMissing;
  return `${formatGrams("탄수", carbG)} · ${formatGrams("지방", fatG)}`;
}

/** 설정의 탄수·지방 참고값: `참고 150 g · 50 g` (13.2) */
export function formatCarbFatReference(dailyCarbG: number, dailyFatG: number) {
  return `참고 ${formatNumber(dailyCarbG)} g · ${formatNumber(dailyFatG)} g`;
}

/** "추정" 알약의 VoiceOver 글자 (13.1) */
export const ESTIMATED_READER = "추정값";

/** 화면의 가운뎃점을 VoiceOver 이름에서는 쉼표로 바꾼다 (1.13). */
export function forReader(text: string): string {
  return text.replaceAll(" · ", ", ").replaceAll("·", ", ");
}
