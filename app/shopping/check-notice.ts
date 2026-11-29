/**
 * "집에 있음" 체크가 거절되거나 실패했을 때 그 카드 안에 보일 문구 (docs/design.md 1.9, 3.5, 3.7, docs/api.md 17장).
 */
import type { SaveShoppingCheckResult } from "@/domain/shopping-check";
import type { UnexpectedFailure } from "@/domain/write-result";
import {
  OTHER_REFUSAL_NOTICE,
  type PlanNotice,
  SAVE_FAILED_NOTICE,
} from "../(plan)/plan-notice";

/** 3.7의 "체크가 규칙에 따라 거절됐을 때". 1.9의 저장 실패 문구와 다른 문장이다 */
const PAST_WEEK_CHECK_NOTICE: PlanNotice = {
  tone: "failure",
  text: "지난 주의 목록은 보기 전용이라 바꿀 수 없습니다.",
};

/** 성공이면 null */
export function checkNoticeOf(
  result: SaveShoppingCheckResult | UnexpectedFailure,
): PlanNotice | null {
  if (result.ok) return null;
  switch (result.reason) {
    case "unexpected":
      return SAVE_FAILED_NOTICE;
    case "past_week":
      return PAST_WEEK_CHECK_NOTICE;
    default:
      return OTHER_REFUSAL_NOTICE;
  }
}
