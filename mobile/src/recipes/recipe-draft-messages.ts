/**
 * 말로 시키기 레시피 초안 폼의 문구 (docs/design-v2.md 19.3, 15.6). 명세의 굵은 글자 그대로다.
 */

import type { Slot } from "../../../domain/recipe.ts";
import { SLOT_LABELS } from "./recipe-format";

export const AI_DRAFT_NOTICE =
  "AI가 만든 초안입니다. 주 단백질, 재료와 분량을 확인하고 고쳐서 저장해 주세요.";
export function excludedNotice(names: readonly string[]): string {
  return `싫어하는 재료라 뺐습니다: ${names.join(", ")}`;
}
export function dividedNotice(servings: number): string {
  return `${servings}인분 레시피를 1인분으로 나눴습니다. 분량을 확인해 주세요.`;
}
export const UNKNOWN_SERVINGS_NOTICE =
  "몇 인분인지 알 수 없어 분량을 그대로 두었습니다. 1인분이 맞는지 확인해 주세요.";
/** 영양 묶음 결과 줄 1''번 (design-v3 58.7-8 2번, v2 15.3). kcal은 쉼표 표기 글자 */
export function largeForOneMealNotice(kcal: string): string {
  return `한 끼 분량보다 많을 수 있음: ${kcal} kcal. 여러 인분의 분량이 그대로 들어왔을 수 있습니다. 재료 분량이 1인분인지 확인해 주세요.`;
}
export function sameNameNotice(name: string, slot: Slot): string {
  return `같은 이름의 레시피가 이미 있습니다: ${name} (${SLOT_LABELS[slot]}). 그대로 저장하면 하나 더 생깁니다.`;
}
export function unitMismatchNotice(names: readonly string[]): string {
  return `분량을 비운 재료가 있습니다: ${names.join(", ")}. 글의 단위가 앱의 단위와 달라 넣지 못했습니다. 분량을 넣어 주세요.`;
}
/** 그 재료 묶음의 분량 칸 아래 (19.3 4') */
export function unitMismatchHint(unit: string): string {
  return `분량을 넣어 주세요. 이 재료는 ${unit} 단위입니다.`;
}
/** 19.3 4'' (22.5-1): 만드는 법이 한도에서 잘렸을 때. 숫자는 be의 한도 */
export function stepsTruncatedNotice(maxLength: string): string {
  return `만드는 법이 길어 ${maxLength}자에서 잘랐습니다. 끝부분을 확인해 주세요.`;
}
export const OPEN_SAME_NAME = "그 레시피 열기";
export const SKIPPED_OTHERS_NOTICE =
  "레시피 초안만 만들었습니다. 같은 글의 다른 할 일과 두 번째 뒤의 링크는 하지 않았습니다. 따로 보내 주세요.";
/** 칸 라벨 뒤 알약 (주 단백질, 영양 네 칸) */
export const AI_ESTIMATE_PILL = "AI 추정";
export const AI_NUTRITION_FOOTER =
  "재료와 분량은 AI가 골랐고, 네 칸은 그 재료로 계산했습니다.";
/** 새 재료의 AI 추정 영양 값 (15.6) */
export const AI_INGREDIENT_NOTICE =
  "AI가 추정한 값입니다. 확인하고 고쳐 주세요.";
