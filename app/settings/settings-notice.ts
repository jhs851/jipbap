/**
 * 설정 화면의 문구 (docs/design.md 5.3, 5.5, 1.9). 오류 코드로 문구를 고른다 (docs/api.md 7장, 19장).
 */
import type { SettingsErrorCode, SettingsField } from "@/domain/settings-input";
import type { SetStapleIngredientResult } from "@/domain/staple-settings";
import type { UnexpectedFailure } from "@/domain/write-result";
import {
  OTHER_REFUSAL_NOTICE,
  type PlanNotice,
  SAVE_FAILED_NOTICE,
} from "../(plan)/plan-notice";

/** 저장 완료 (5.3). 값을 다시 고치기 시작하면 사라진다 */
export const SETTINGS_SAVED_NOTICE: PlanNotice = {
  tone: "done",
  text: "저장했습니다.",
};

/** 입력이 잘못돼 거절됐을 때 버튼 아래의 실패 알림 (5.3) */
export const SETTINGS_INVALID_NOTICE: PlanNotice = {
  tone: "failure",
  text: "입력을 확인해 주세요.",
};

/** 5.3 표에 없는 조합(화면에서는 고를 수 없는 치팅 요일 등). 4.4 표의 "위 표에 없는 오류 코드" 문구 */
const UNKNOWN_FIELD_ERROR = "이 항목을 확인해 주세요.";

const FIELD_ERROR_TEXTS: Partial<
  Record<SettingsField, Partial<Record<SettingsErrorCode, string>>>
> = {
  dailyKcal: {
    required: "칼로리를 입력해 주세요.",
    not_integer: "칼로리는 숫자만 입력해 주세요.",
    out_of_range: "칼로리는 1,000~5,000 kcal 사이로 입력해 주세요.",
  },
  dailyProteinG: {
    required: "단백질을 입력해 주세요.",
    not_integer: "단백질은 숫자만 입력해 주세요.",
    out_of_range: "단백질은 30~400 g 사이로 입력해 주세요.",
  },
  cheatSlot: {
    invalid_choice: "치팅밀 끼니는 점심이나 저녁만 고를 수 있습니다.",
  },
};

/** 항목 바로 아래에 보일 문구 (5.3의 표) */
export function fieldErrorText(
  field: SettingsField,
  code: SettingsErrorCode,
): string {
  return FIELD_ERROR_TEXTS[field]?.[code] ?? UNKNOWN_FIELD_ERROR;
}

/**
 * 상시 재고 추가·해제가 거절되거나 실패했을 때 그 자리(추가 줄 아래, 품목 줄 아래)에 보일 문구. 성공이면 null.
 * 5.5에 없는 거절(not_removable 등)은 "지금은 할 수 없는 동작입니다…"로 보인다 (docs/api.md 19장).
 */
export function stapleNoticeOf(
  result: SetStapleIngredientResult | UnexpectedFailure,
): PlanNotice | null {
  if (result.ok) return null;
  return result.reason === "unexpected"
    ? SAVE_FAILED_NOTICE
    : OTHER_REFUSAL_NOTICE;
}
