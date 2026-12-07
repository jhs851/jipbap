import type { Href } from "expo-router";

/**
 * 몸무게 기록 화면(49.2)과 넣기·고치기 화면(49.3)의 주소. 둘 다 설정 탭 Stack에서 밀어 들어간다.
 * 넣기·고치기의 `via` (49.4 다시 계산 길):
 * - recalc: 몸 정보 화면의 오래된 몸무게 경고창 **몸무게 넣기**. 저장하면 이 화면 대신 추천 기준 화면
 * - recommendation: 추천 기준 화면의 몸무게 없음 **몸무게 넣기**. 저장하면 그 화면으로 돌아가 다시 읽는다
 */
export const WEIGHT_RECORDS_PATH = "/settings/weight-records" as Href;

export type WeightEntryVia = "recalc" | "recommendation";

export function addWeightHref(via?: WeightEntryVia): Href {
  return (
    via === undefined
      ? "/settings/weight-entry"
      : `/settings/weight-entry?via=${via}`
  ) as Href;
}

export function editWeightHref(date: string): Href {
  return `/settings/weight-entry?date=${date}` as Href;
}
