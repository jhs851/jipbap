/**
 * 화면이 보여줄 주와 고른 요일을 정한다 (B-20, N2·N6·F5·N8).
 *
 * 규칙은 하나다. 주소에 실린 값은 "그 값을 고른 날"이 오늘과 같을 때만 따른다.
 * - 같은 날 안에서는 다시 로드돼도 보던 주와 고른 요일이 유지된다 (N6, N8).
 * - 날짜가 바뀐 뒤 돌아오면 오늘이 속한 주와 오늘이 보인다 (F5, N2).
 *
 * 주소의 값은 누구나 바꿔 넣을 수 있다. 형식이 틀렸거나 없는 날짜면 오류를 내지 않고 오늘 쪽으로 돌린다.
 * "고른 날" 값이 없거나 틀리면 같은 날에 골랐다고 확인할 수 없으므로 날짜가 바뀐 것으로 본다.
 * 오늘(today)은 be 함수가 만든 값이라 믿는다 (domain/today.ts의 todayInKorea, 서버에서는 data/today.ts의 getToday).
 */
import { isDateString, isSupportedDate, weekStartOf } from "./date.ts";

/** 주소에서 읽은 값. 없으면 null이나 undefined다. 글자가 아닌 값(같은 이름이 여러 번 실린 경우의 배열 등)도 받는다. */
type UrlValue = unknown;

export type ResolveWeekToShowInput = {
  /** 주소에 실린 주. 월요일이 아니어도 그 날짜가 속한 주로 맞춘다. */
  weekInUrl: UrlValue;
  /** 그 주를 고른 날 (그때의 한국 날짜). */
  pickedOn: UrlValue;
  /** 오늘 (한국 날짜, YYYY-MM-DD). */
  today: string;
};

function isPickedToday(pickedOn: UrlValue, today: string): boolean {
  return isDateString(pickedOn) && pickedOn === today;
}

/** 보여줄 주의 월요일을 돌려준다. */
export function resolveWeekToShow(input: ResolveWeekToShowInput): string {
  const { weekInUrl, pickedOn, today } = input;
  // 다룰 수 없는 아주 먼 주(BUG2-04)도 주소가 틀린 것처럼 오늘 주로 돌아간다
  if (!isSupportedDate(weekInUrl) || !isPickedToday(pickedOn, today)) {
    return weekStartOf(today);
  }
  return weekStartOf(weekInUrl);
}

export type ResolveDayToShowInput = {
  /** 보여줄 주의 월요일 (resolveWeekToShow의 결과). */
  weekStart: string;
  /** 주소에 실린 "고른 요일"의 날짜. */
  dayInUrl: UrlValue;
  /** 그 요일을 고른 날. */
  pickedOn: UrlValue;
  today: string;
};

/**
 * 골라져 있을 날짜를 돌려준다 (N8, docs/design.md 1.2).
 * 주소의 날짜가 오늘 고른 것이고 보여줄 주 안에 있으면 그 날짜다.
 * 아니면 그 주의 기본 요일이다: 이번 주는 오늘, 다른 주는 월요일.
 */
export function resolveDayToShow(input: ResolveDayToShowInput): string {
  const { weekStart, dayInUrl, pickedOn, today } = input;
  const isInWeek = (date: string) => weekStartOf(date) === weekStart;
  if (
    isDateString(dayInUrl) &&
    isPickedToday(pickedOn, today) &&
    isInWeek(dayInUrl)
  ) {
    return dayInUrl;
  }
  return isInWeek(today) ? today : weekStart;
}
