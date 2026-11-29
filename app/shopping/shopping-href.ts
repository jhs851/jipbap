/**
 * 장보기 화면의 주소. 식단 화면과 같은 이름으로 보던 주와 그 주를 고른 날을 싣는다 (N4, F5, plan-href.ts).
 *
 * - `week`: 보던 주의 월요일
 * - `on`: 그 주를 고른 날 (한국 날짜). 오늘과 다르면 서버가 주소의 주를 버리고 오늘이 속한 주를 보인다
 *
 * 주소를 읽고 판단하는 일은 be의 resolveWeekToShow가 한다 (docs/api.md 12장).
 */
import { PLAN_SEARCH_PARAMS } from "../(plan)/plan-href";

type ShoppingHrefInput = {
  week: string;
  pickedOn: string;
};

export function shoppingHref({ week, pickedOn }: ShoppingHrefInput) {
  const params = new URLSearchParams({
    [PLAN_SEARCH_PARAMS.week]: week,
    [PLAN_SEARCH_PARAMS.pickedOn]: pickedOn,
  });
  return `/shopping?${params.toString()}`;
}
