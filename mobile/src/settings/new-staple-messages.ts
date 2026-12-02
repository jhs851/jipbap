/** 설정 새 재료 만들기의 문구 (design-v3 40.1·40.2). */
import type { StapleSettingsView } from "../../../domain/staple-settings.ts";
import { OBJECT, SUBJECT, withParticle } from "../text/korean-particle";

/** 새 재료 이름 상한 (api-v3 6.4, 레시피 이름과 같음) */
export const NEW_STAPLE_NAME_MAX = 40;

export const NEW_STAPLE_GUIDE =
  "분량 없이 상시 재고로 만들어집니다. 장보기에는 '재고 확인'으로 나오고, 레시피에서 고를 수 있습니다.";

export type NewStapleErrors = {
  name?: string;
  category?: string;
  /** 단추 칸 아래 (예상 못 한 오류·오프라인) */
  submit?: string;
};

/** 같은 이름 거절: 앱이 받은 상시 재고 응답에서 그 이름이 어느 쪽에 있는지로 문구를 가른다 (40.1) */
export function nameTakenMessage(name: string, view: StapleSettingsView) {
  const trimmed = name.trim();
  return view.staples.some((item) => item.name === trimmed)
    ? "이미 상시 재고에 있습니다."
    : "이미 있는 재료입니다. 위의 '추가할 품목'에서 골라 주세요.";
}

export function nameErrorText(code: string): string {
  return code === "too_long"
    ? `재료 이름은 ${NEW_STAPLE_NAME_MAX}자까지 넣을 수 있습니다.`
    : "재료 이름을 넣어 주세요.";
}

export const CATEGORY_REQUIRED = "카테고리를 골라 주세요.";

/** 사용자가 만든 분량 없는 재료 해제 확인 창 (40.2) */
export function removeNoAmountTitle(name: string): string {
  return `${withParticle(name, OBJECT)} 상시 재고에서 뺄까요?`;
}

export function removeNoAmountMessage(name: string): string {
  return `빼면 ${withParticle(name, SUBJECT)} 든 레시피가 식단에 있는 주의 장보기에 분량 없이 이름만 나옵니다. 다시 넣으려면 아래 '추가할 품목'에서 고르세요.`;
}
