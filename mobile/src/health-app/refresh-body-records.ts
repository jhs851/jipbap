import type { QueryClient } from "@tanstack/react-query";
import {
  BODY_PROFILE_QUERY_KEY,
  WEIGHT_RECORDS_QUERY_KEY,
} from "../body-profile/body-profile-requests";

/** 건강 앱에서 새 줄을 보낸 뒤: 몸무게 기록 목록과 지금 몸무게를 다시 읽는다 (51.4 끝 "{때}와 몸무게 기록 목록이 바뀐다") */
export function refreshBodyRecords(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: WEIGHT_RECORDS_QUERY_KEY });
  void queryClient.invalidateQueries({ queryKey: BODY_PROFILE_QUERY_KEY });
}
