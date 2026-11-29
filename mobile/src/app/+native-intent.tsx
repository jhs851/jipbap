import { isTodayLink, requestPlanDay } from "../navigation/plan-day-request";

/**
 * 앱 밖에서 들어온 주소를 앱의 화면 주소로 바꾼다 (Expo Router "Customizing links").
 * 위젯 주소(`jipbap://today`, docs/design-v2.md 10.5)는 식단 탭("/")으로 가고, 오늘이 속한 주·오늘을 보이게 부탁한다.
 * 이 함수 안에서 오류를 내지 않는다 (앱이 멈춘다). 모르는 주소는 그대로 넘긴다.
 */
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}): string {
  try {
    if (isTodayLink(path)) {
      requestPlanDay({ kind: "today" });
      return "/";
    }
    return path;
  } catch {
    return "/";
  }
}
