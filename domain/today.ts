/**
 * "오늘"을 한국 시간(Asia/Seoul) 기준 날짜로 구한다 (S4, B-20 1번).
 *
 * 서버(Vercel)는 UTC로 돌고 폰은 한국 시간이다. 같은 순간이라도 시간대에 따라 날짜가 다르므로
 * "지금 몇 시인가"와 "어느 시간대의 달력으로 읽는가"를 나눠, 달력은 항상 한국 것으로 읽는다.
 * 현재 시각은 인자로 받는다. 이 함수가 시계를 직접 읽지 않아서 서버와 브라우저가 같은 함수를 쓰고 (R3),
 * 테스트는 시각을 정해 넣을 수 있다.
 */

const KOREA_DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** 그 시각의 한국 날짜를 YYYY-MM-DD로 돌려준다. */
export function todayInKorea(now: Date): string {
  const parts = KOREA_DATE_FORMAT.formatToParts(now);
  const read = (type: Intl.DateTimeFormatPartTypes): string => {
    const part = parts.find((candidate) => candidate.type === type);
    if (part === undefined) throw new Error(`날짜에 ${type}가 없다`);
    return part.value;
  };
  return `${read("year")}-${read("month")}-${read("day")}`;
}
