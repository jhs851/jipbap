/**
 * 서버를 읽기 전, 주 줄에 보일 "오늘로 계산한 주" (design-v2 20.8 처음 읽는 중). 한국 시간의 오늘이 든 주의 월요일.
 * 읽기가 끝나면 서버의 값(Q51)으로 바뀐다.
 */
import { weekStartOf } from "../../../domain/date.ts";

export function seoulToday(now: Date): string {
  // en-CA는 YYYY-MM-DD 모양으로 적는다.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function seoulWeekStart(now: Date): string {
  return weekStartOf(seoulToday(now));
}
