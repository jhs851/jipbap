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

/** 설정의 지금 기준: `기준 1,800 kcal · 단백질 165 g` (2.5, 22.1) */
export function formatStandard(dailyKcal: number, dailyProteinG: number) {
  return `기준 ${formatKcal(dailyKcal)} · 단백질 ${formatNumber(dailyProteinG)} g`;
}

/** 영양소 한 값: `탄수 168 g` / 모르면 `탄수 값 없음` (13.1, Q41) */
function formatGrams(name: string, grams: number | null): string {
  return grams === null
    ? `${name} 값 없음`
    : `${name} ${formatNumber(grams)} g`;
}

/**
 * 탄수·단백질·지방 줄의 세 덩어리 (22.1 C-1). 단백질이 가운데다.
 * 값이 없는 영양소는 그 자리만 `값 없음`이고 다른 자리를 밀어내지 않는다.
 */
export function macroParts(
  carbG: number | null,
  proteinG: number,
  fatG: number | null,
): string[] {
  return [
    formatGrams("탄수", carbG),
    formatGrams("단백질", proteinG),
    formatGrams("지방", fatG),
  ];
}

/** `탄수 168 g · 단백질 150 g · 지방 61 g` (22.1) */
export function formatMacros(
  carbG: number | null,
  proteinG: number,
  fatG: number | null,
): string {
  return macroParts(carbG, proteinG, fatG).join(" · ");
}

/**
 * 화면에 놓을 탄수·단백질·지방 줄. 덩어리 안의 빈칸은 줄을 바꾸지 않는 빈칸으로 바꿔
 * 줄이 넘치면 `·` 다음에서만 바뀌게 한다 (22.1 줄 바꿈).
 */
export function macroLineForDisplay(parts: readonly string[]): string {
  return parts.map((part) => part.replaceAll(" ", "\u00A0")).join(" · ");
}

/** 설정의 탄수·지방 참고값: `참고 탄수 150 g · 지방 50 g` (22.1) */
export function formatCarbFatReference(dailyCarbG: number, dailyFatG: number) {
  return `참고 탄수 ${formatNumber(dailyCarbG)} g · 지방 ${formatNumber(dailyFatG)} g`;
}

/** 레시피 폼 칸의 "추정" 알약과 VoiceOver 글자 (13.1, 13.4. 22.1이 바꾸지 않는 곳) */
export const ESTIMATED_READER = "추정값";

/** 탄수·단백질·지방 줄 옆 알약 (22.1): 단백질은 추정이 아니라서 무엇이 추정인지 글자로 가른다 */
export const CARB_FAT_ESTIMATED_LABEL = "탄수·지방 추정";
export const CARB_FAT_ESTIMATED_READER = "탄수와 지방은 추정값";

/** 화면의 가운뎃점을 VoiceOver 이름에서는 쉼표로 바꾼다 (1.13). */
export function forReader(text: string): string {
  return text.replaceAll(" · ", ", ").replaceAll("·", ", ");
}
