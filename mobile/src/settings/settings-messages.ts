/**
 * 설정 화면의 문구 (docs/design-v2.md 5.3·5.4·13.7 = v1 docs/design.md 5.3의 항목별 표).
 */
import type { SettingsErrorField } from "./settings-draft";

export const SAVED = "저장했습니다.";
export const INVALID = "입력을 확인해 주세요.";
export const GUIDE =
  "설정을 바꿔도 이미 만든 식단의 메뉴는 그대로입니다. 다음에 새로 짤 때부터 반영됩니다. 하루 합계의 상태 표시는 바뀐 기준으로 바로 다시 판정됩니다.";
export const STANDARD_FOOTER =
  "하루 합계가 칼로리 기준의 90~110%, 단백질 기준의 90% 이상이면 기준 충족입니다.";
export const STAPLE_FOOTER =
  "장보기에서 수량 대신 '재고 확인'으로 나오는 품목입니다. 추가·해제·새 재료 만들기는 바로 저장됩니다. 기본 품목 5개(김치, 다진마늘, 고추장, 올리브유, 소금·후추)는 해제할 수 없습니다.";
export const NOT_REMOVABLE = "기본 품목은 해제할 수 없습니다.";
export const STAPLE_OTHER_REFUSAL =
  "지금은 할 수 없는 동작입니다. 화면을 다시 연 뒤 다시 시도해 주세요.";

const UNKNOWN = "이 항목을 확인해 주세요.";

export const CARB_FAT_FOOTER =
  "식단 화면에 참고로 보입니다. 기준 충족 판정과 식단 짜기에는 쓰지 않습니다.";

export const DISLIKED_FOOTER =
  "일요일 자동 초안은 이 문장에 걸리는 레시피를 빼고 만듭니다. 직접 새로 짤 때는 쓰지 않습니다. 레시피 폼의 재료 아래에도 이 문장이 보입니다.";

const FIELD_ERRORS: Partial<
  Record<SettingsErrorField, Partial<Record<string, string>>>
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
  // 13.5
  dailyCarbG: {
    required: "탄수화물 참고값을 입력해 주세요.",
    not_integer: "탄수화물 참고값은 숫자만 입력해 주세요.",
    out_of_range: "탄수화물 참고값은 30~800 g 사이로 입력해 주세요.",
  },
  // 13.6
  dislikedIngredients: { too_long: "500자까지 입력할 수 있습니다." },
  dailyFatG: {
    required: "지방 참고값을 입력해 주세요.",
    not_integer: "지방 참고값은 숫자만 입력해 주세요.",
    out_of_range: "지방 참고값은 10~300 g 사이로 입력해 주세요.",
  },
};

export function fieldErrorText(
  field: SettingsErrorField,
  code: string,
): string {
  return FIELD_ERRORS[field]?.[code] ?? UNKNOWN;
}
