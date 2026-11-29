import type { WeekToShowSuccess } from "../../../domain/api-responses.ts";
import { requestApi } from "../api/request-api";
import type { StoredViewedWeek } from "./viewed-week-storage";

/**
 * 보여줄 주와 고를 요일을 서버에 묻는다 (`GET /api/week-to-show`, docs/api-v2.md 3장).
 * 같은 날 고른 값이면 그대로, 날짜가 바뀌었으면 오늘이 속한 주와 오늘이 온다 (design-v2 1.3).
 * "오늘"은 폰 시계가 아니라 이 응답의 서버 값이다. 실패하면 null.
 */
export async function fetchWeekToShow(
  remembered: StoredViewedWeek | null,
): Promise<WeekToShowSuccess | null> {
  const query =
    remembered === null
      ? ""
      : `?${new URLSearchParams({
          week: remembered.weekStart,
          day: remembered.day,
          pickedOn: remembered.pickedOn,
        }).toString()}`;
  const result = await requestApi<WeekToShowSuccess>(
    `/api/week-to-show${query}`,
  );
  return result.kind === "success" ? result.body : null;
}
