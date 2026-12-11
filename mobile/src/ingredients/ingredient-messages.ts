/**
 * 재료 관리의 고정 문구와 짧은 문장 (design-v3 58.1~58.6). 확인 화면의 문장 묶음은 change-confirm-text.ts.
 */
import { formatNumber } from "../plan/plan-format";
import { OBJECT, SUBJECT, TOPIC, withParticle } from "../text/korean-particle";

export const MANAGE_TITLE = "재료 관리";
export const INGREDIENT_TITLE = "재료";

/** 설정 입구 (58.1) */
export const ENTRY_HEADER = "재료";
export const ENTRY_FOOTER = "재료를 지우거나 단위를 바꿀 수 있습니다.";

/** 재료 관리 목록 (58.2). 최종 문구 (a950b91, 말로 시키기 새 재료 57장 포함) */
export const MANAGE_GUIDE =
  "재료를 누르면 쓰는 레시피를 보고, 단위를 바꾸거나 지울 수 있습니다. 새 재료는 설정의 상시 재고 묶음, 레시피 폼, 말로 시키기에서 만듭니다.";
export const MANAGE_EMPTY_TITLE = "재료가 없습니다";
export const MANAGE_EMPTY_BODY =
  "레시피 폼, 설정의 상시 재고 묶음, 말로 시키기에서 새 재료를 만들 수 있습니다.";

/** 재료 화면 (58.3) */
export const TRASH_USE_LINE = "휴지통에 있어 되살린 뒤 고칠 수 있습니다.";
export const NO_RECIPE_USE = "쓰는 레시피가 없습니다.";
export const UNIT_HELP =
  "액체(간장·식초·기름·물엿)는 ml, 가루·장(설탕·소금·고춧가루·고추장)은 g로 넣어 주세요.";
export const UNIT_FOOTER =
  "단위를 바꾸면 이 재료를 쓰는 레시피의 분량이 비워집니다. 바꾸기 전에 바뀌는 것을 보여 드립니다.";
export const DELETE_LABEL = "재료 지우기";
export const DELETE_FOOTER =
  "지우면 쓰는 레시피에서 이 재료 줄이 빠지고 레시피 영양 값이 다시 계산됩니다. 지우기 전에 바뀌는 것을 보여 드립니다.";
export const DELETE_FOOTER_FIXED =
  " 기본 품목도 지울 수 있습니다. 상시 재고 해제는 할 수 없습니다.";
export const NOT_FOUND_TITLE = "재료를 찾을 수 없습니다";
export const ALREADY_DELETED = "이미 지워진 재료입니다.";
export const CHECKING = "확인하는 중…";
export const PREVIEW_FAILED =
  "바뀌는 것을 확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
export const CANNOT_NOW =
  "지금은 할 수 없는 동작입니다. 화면을 다시 연 뒤 다시 시도해 주세요.";
export const CURRENT_UNIT = "지금 단위";

export function recipesHeader(count: number | null): string {
  return count === null ? "쓰는 레시피" : `쓰는 레시피 ${formatNumber(count)}`;
}

/** 쓰는 레시피 묶음 꼬리말 (58.3-1, 분량 빔 칸이 있을 때) */
export function blankUseFooter(name: string, nutritionEmpty: boolean): string {
  const base = `채우기 전까지 분량 빔 레시피의 영양 값은 ${name} 몫만큼 낮을 수 있습니다. 레시피를 눌러 분량을 채우면 레시피 폼이 영양 칸을 다시 계산합니다.`;
  return nutritionEmpty
    ? `${base} ${name}의 영양 값이 비어 있어 채워도 영양 계산에는 들어가지 않습니다.`
    : base;
}

/** 지우기 성공 (58.5 결과 표, 재료 관리 목록 맨 위 완료 알림 줄) */
export function deletedNotice(
  name: string,
  recalculatedCount: number,
  keptCount: number,
): string {
  return [
    `${withParticle(name, OBJECT)} 지웠습니다.`,
    ...(recalculatedCount > 0
      ? [
          `레시피 ${formatNumber(recalculatedCount)}개의 영양 값을 다시 계산했습니다.`,
        ]
      : []),
    ...(keptCount > 0 ? [keptSentence(keptCount)] : []),
  ].join(" ");
}

export function keptSentence(keptCount: number): string {
  return `레시피 ${formatNumber(keptCount)}개는 영양 값을 그대로 두었습니다.`;
}

/** 지우기 거절: 그사이 이 재료만 든 레시피가 생김 (58.5) */
export function onlyIngredientFailure(
  name: string,
  recipeNames: readonly string[],
): string {
  return `${name}만 든 레시피가 있어 지우지 못했습니다: ${recipeNames.join(", ")}. 그 레시피에 다른 재료를 넣거나 삭제한 뒤 다시 지워 주세요.`;
}

/** 경고창 "지울 수 없음" (★12, 58.5) */
export function blockedAlert(
  name: string,
  blockedBy: readonly { name: string; inTrash: boolean }[],
): { title: string; message: string } {
  const names = blockedBy.map((recipe) => recipe.name).join(", ");
  const trash = blockedBy.some((recipe) => recipe.inTrash)
    ? " 휴지통에 있는 레시피는 되살려 재료를 넣거나, 휴지통에서 완전히 삭제해 주세요."
    : "";
  return {
    title: `${withParticle(name, TOPIC)} 지울 수 없습니다`,
    message: `${name}만 든 레시피가 있습니다: ${names}. 레시피에는 재료가 하나 이상 있어야 합니다. 그 레시피에 다른 재료를 넣거나 레시피를 삭제한 뒤 다시 지워 주세요.${trash}`,
  };
}

/** 경고창 "쓰는 레시피 없음"의 지우기 (58.5) */
export function deleteNoUseAlert(
  name: string,
  staple: boolean,
  alsoDeleted: readonly string[],
): { title: string; message: string } {
  return {
    title: `${withParticle(name, OBJECT)} 지울까요?`,
    message: [
      "쓰는 레시피가 없습니다.",
      ...(staple
        ? ["설정의 상시 재고와 장보기의 '재고 확인'에서도 사라집니다."]
        : []),
      ...(alsoDeleted.length > 0
        ? [`함께 지워지는 것: ${alsoDeleted.join(", ")}.`]
        : []),
      "되돌릴 수 없습니다.",
    ].join(" "),
  };
}

/** 장보기에서 빠진다는 문장 (58.5 요약 2·2'번 줄) */
export function shoppingRemovedSentence(name: string, staple: boolean): string {
  const lastWeek = "지난 주 장보기도 지금 레시피로 다시 세므로 빠집니다.";
  return staple
    ? `설정의 상시 재고와 장보기의 '재고 확인'에서 ${withParticle(name, SUBJECT)} 사라집니다. ${lastWeek}`
    : `장보기에서 ${withParticle(name, SUBJECT)} 빠집니다. ${lastWeek}`;
}
