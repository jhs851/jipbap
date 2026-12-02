/**
 * 확장 목록의 표시용 글자 (design-v2 20.3·20.4, 표기는 1.13·3.3). 앱 장보기 탭과 같은 표기다
 * (앱 mobile/src/shopping/shopping-format.ts, mobile/src/plan/plan-format.ts). F2-28 2번 "구매량이 앱과 같다"를 지키려고 같은 규칙을 쓴다.
 * 값은 서버가 준 그대로 쓰고 다시 계산하지 않는다. 날짜 계산은 domain/date.ts를 쓴다 (docs/api-v2.md 2.5).
 */
import { addDays, weekdayOf } from "../../../domain/date.ts";
import type {
  IngredientCategory,
  IngredientUnit,
} from "../../../domain/ingredient.ts";
import type { Purchase } from "../../../domain/purchase.ts";
import type { Weekday } from "../../../domain/settings.ts";
import type { ShoppingListView } from "../../../domain/shopping-list-view.ts";
import type { ShoppingSummary } from "./shopping-summary.ts";

export const CATEGORY_LABELS: Record<IngredientCategory, string> = {
  protein: "단백질",
  carb: "탄수화물",
  veg_seasoning: "채소·양념",
};

const WEEKDAY_SHORT: Record<Weekday, string> = {
  mon: "월",
  tue: "화",
  wed: "수",
  thu: "목",
  fri: "금",
  sat: "토",
  sun: "일",
};

function formatNumber(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** 소수는 필요한 자리까지만 (`3.5모`). 서버 값은 소수 둘째 자리까지다 */
function formatDecimal(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const [whole = "0", fraction] = String(rounded).split(".");
  const grouped = formatNumber(Number(whole));
  return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}

/** 분량 없는 살 것 줄의 오른쪽 글자 (design-v3 40.5) */
export const NO_AMOUNT = "분량 없음";

/** 수량: g·ml만 띄운다 (`530 g`, `90 ml`, `4모`, `12개`, `20쪽`. ml은 리터로 바꾸지 않는다, design-v3 41.4) */
export function formatAmount(amount: number, unit: IngredientUnit): string {
  const number = formatDecimal(amount);
  return unit === "g" || unit === "ml"
    ? `${number} ${unit}`
    : `${number}${unit}`;
}

/** 살 양: 판이 있으면 `10구 1판 + 15구 1판`, 없으면 수량 */
export function formatPurchase(
  purchase: Purchase,
  unit: IngredientUnit,
): string {
  if (purchase.packs === null) return formatAmount(purchase.amount, unit);
  return purchase.packs
    .map((pack) => `${pack.size}구 ${pack.count}판`)
    .join(" + ");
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

function splitDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
}

function formatRangeEnd(date: string, withYear: boolean): string {
  const { year, month, day } = splitDate(date);
  const label = `${month}.${day}(${WEEKDAY_SHORT[weekdayOf(date)]})`;
  return withYear ? `${year}.${label}` : label;
}

/** 주의 날짜 범위 `11.30(월) ~ 12.6(일)`. 시작일이나 종료일의 연도가 올해와 다르면 양쪽에 연도 (1.13). */
export function formatWeekRange(weekStart: string, today: string): string {
  const weekEnd = addDays(weekStart, 6);
  const thisYear = splitDate(today).year;
  const withYear =
    splitDate(weekStart).year !== thisYear ||
    splitDate(weekEnd).year !== thisYear;
  return `${formatRangeEnd(weekStart, withYear)} ~ ${formatRangeEnd(weekEnd, withYear)}`;
}

/** 주 줄 (20.3 2번): `{주 라벨} · {날짜 범위} · 확정됨`. 확정 식단이 없으면 `· 확정됨` 없음, 지난 주면 끝에 `· 보기 전용`. */
export function formatWeekLine(view: ShoppingListView): string {
  const parts = [
    formatWeekLabel(view.weeksFromToday),
    formatWeekRange(view.weekStart, view.today),
  ];
  if (view.list !== null) parts.push("확정됨");
  if (view.period === "past") parts.push("보기 전용");
  return parts.join(" · ");
}

/** 개수 줄 (20.3 3번) */
export function formatCounts(summary: ShoppingSummary): string {
  return `살 것 ${summary.buy} · 재고 확인 ${summary.stock} · 집에 있음 ${summary.home}`;
}

/** 쿠팡 검색 주소의 검색어 (20.4 둘째 줄 "검색: …"). 서버가 만든 주소의 q 값이다. */
export function searchQueryOf(coupangUrl: string): string {
  try {
    return new URL(coupangUrl).searchParams.get("q") ?? "";
  } catch {
    return "";
  }
}
