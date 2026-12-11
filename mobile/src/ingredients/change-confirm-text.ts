/**
 * 바뀌는 것 확인 화면(design-v3 58.4)의 문장 묶음: 지우기(58.5)와 단위 바꾸기(58.6-3)가 같은 모양으로 채운다.
 * 숫자는 서버 미리 보기 값 그대로다 (앱이 계산하지 않는다).
 */
import type { IngredientUnit } from "../../../domain/ingredient.ts";
import type {
  IngredientDeletePreview,
  RecipeImpact,
  UnitChangePreview,
} from "../../../domain/ingredient-manage.ts";
import { formatNumber } from "../plan/plan-format";
import { formatAmount } from "../shopping/shopping-format";
import { OBJECT, TOPIC, withParticle } from "../text/korean-particle";
import {
  lineValueOf,
  nutritionText,
  packSizeText,
  unitWithRo,
} from "./ingredient-format";
import { keptSentence, shoppingRemovedSentence } from "./ingredient-messages";
import type { PendingIngredientChange } from "./pending-ingredient-change";

export type ConfirmText = {
  /** 막대의 작은 제목 */
  title: string;
  question: string;
  summary: string[];
  notices: string[];
  impactHeader: string;
  keptHeader: string;
  /** ★17 칸의 둘째 줄 */
  keptLine: string;
  /** 단위 바꾸기만: 레시피 영향 칸에 `간장 15 g → 분량 빔` 줄을 둔다 */
  showLineChange: boolean;
  last: string;
  button: string;
  busy: string;
};

const CONSEQUENCE =
  "바뀐 영양 값으로 새로 짜기와 하루 판정이 달라집니다. 이미 확정한 주의 하루 판정 숫자도 바뀝니다. 식단에 들어간 메뉴는 그대로입니다.";
/** 다시 계산 알림의 뒤 문장 (58.4 "다시 계산 알림") */
const RECALC_BOTH_WAYS =
  "지금 값이 재료를 더한 값과 달랐던 레시피는 오르거나 내릴 수 있습니다. 레시피마다 아래에 오름·내림을 적었습니다.";
const ZERO_FOOTER =
  "'0으로 계산'에 적힌 재료는 영양 값이 없거나 분량이 없거나 비어 있어 0으로 더하므로, 그만큼 실제보다 낮게 계산됩니다.";
const ESTIMATE_FOOTER = "다시 계산하면 탄수·지방 추정 표시는 없어집니다.";

/** 레시피 영향 묶음 꼬리말 (58.4 4번): 칸에 '0으로 계산' 줄이 하나라도 있으면 첫 문장을 둔다 */
export function impactFooter(recipes: readonly RecipeImpact[]): string {
  return recipes.some((recipe) => recipe.zeroIngredients.length > 0)
    ? `${ZERO_FOOTER} ${ESTIMATE_FOOTER}`
    : ESTIMATE_FOOTER;
}

const count = (value: number) => formatNumber(value);

function keptHeader(recipes: readonly RecipeImpact[]): string {
  return `영양 값을 그대로 두는 레시피 ${count(recipes.length)}`;
}

/** 함께 지워지는 것 (58.5 요약 5번 줄, 이 순서). 경고창에서는 상시 재고를 따로 말하므로 뺀다 */
export function alsoDeletedItems(
  preview: IngredientDeletePreview,
  withStaple: boolean,
): string[] {
  const { coupangProduct, staple, haveAtHome } = preview.alsoDeleted;
  return [
    ...(coupangProduct ? ["저장한 쿠팡 상품"] : []),
    ...(withStaple && staple ? ["상시 재고"] : []),
    ...(haveAtHome ? ["장보기의 '집에 있음' 표시"] : []),
  ];
}

function deleteText(preview: IngredientDeletePreview): ConfirmText {
  const { name, isStaple } = preview.ingredient;
  const recalculated = preview.recipes.length;
  const also = alsoDeletedItems(preview, true);
  const trash =
    preview.trashRecipeCount > 0
      ? `(휴지통 ${count(preview.trashRecipeCount)}개 포함)`
      : "";
  return {
    title: "재료 지우기",
    question: `${withParticle(name, OBJECT)} 지울까요?`,
    summary: [
      `레시피 ${count(preview.recipeCount)}개${trash}에서 ${name} 줄이 빠집니다.`,
      shoppingRemovedSentence(name, isStaple),
      ...(recalculated > 0
        ? [
            `레시피 ${count(recalculated)}개의 영양 값을 남은 재료로 다시 계산해 바꿉니다.`,
            CONSEQUENCE,
          ]
        : []),
      ...(also.length > 0 ? [`함께 지워지는 것: ${also.join(", ")}`] : []),
    ],
    notices:
      recalculated > 0
        ? [
            `다시 계산하면 레시피 영양 값이 남은 재료를 더한 값으로 바뀝니다. ${RECALC_BOTH_WAYS}`,
          ]
        : [],
    impactHeader: `영양 값이 바뀌는 레시피 ${count(recalculated)}`,
    keptHeader: keptHeader(preview.keptRecipes),
    keptLine: `남은 재료로 계산할 수 있는 것이 없어 영양 값을 그대로 두고 ${name} 줄만 뺍니다.`,
    showLineChange: false,
    last: "되돌릴 수 없습니다.",
    button: `${name} 지우기`,
    busy: "지우는 중…",
  };
}

/** 단위 바꾸기의 세 경우 (58.6-3 요약 1·1'·1''번 줄) */
export type UnitCase = "unit" | "toNone" | "fromNone";

export function unitCaseOf(
  from: IngredientUnit | null,
  to: IngredientUnit | null,
): UnitCase {
  if (to === null) return "toNone";
  return from === null ? "fromNone" : "unit";
}

/** 단위 바꾸기의 물음 (58.6-2). 경고창 제목도 같다 */
export function unitQuestion(
  name: string,
  from: IngredientUnit | null,
  to: IngredientUnit | null,
): string {
  if (to === null)
    return `${withParticle(name, OBJECT)} 분량 없는 재료로 바꿀까요?`;
  if (from === null) return `${name}의 단위를 ${unitWithRo(to)} 정할까요?`;
  return `${name}의 단위를 ${from}에서 ${unitWithRo(to)} 바꿀까요?`;
}

/** 비워지는 값 (★5, 58.6-3 요약 5번 줄의 괄호 안 목록). 비울 것이 없으면 빈 목록 */
export function clearedItems(preview: UnitChangePreview): string[] {
  const { nutrition, coupangUnitAmount, packSize } = preview.cleared;
  const from = preview.from;
  return [
    ...(nutrition === null ? [] : [`영양 값(${nutritionText(nutrition)})`]),
    ...(coupangUnitAmount === null || from === null
      ? []
      : [`쿠팡 1개의 양(${formatAmount(coupangUnitAmount, from)})`]),
    ...(packSize === null || packSize.length === 0
      ? []
      : [`묶음 크기(${packSizeText(packSize, from)})`]),
  ];
}

export function clearedSentence(
  name: string,
  items: readonly string[],
): string {
  return `${name}에서 비워지는 값: ${items.join(", ")}`;
}

/** 저장한 쿠팡 상품 안내 (58.6-3 알림 줄). 새 단위가 단위면 두 문장, 분량 없음이고 상시 재고가 아니면 한 문장 */
export function coupangUnitNotice(preview: UnitChangePreview): string | null {
  if (!preview.hasCoupangProduct) return null;
  const { name, isStaple } = preview.ingredient;
  if (preview.to !== null) {
    return `저장한 쿠팡 상품은 남지만 1개의 양이 비어, 다시 넣기 전까지 '모두 담기'가 ${name}의 수량을 채우지 못합니다. 장보기에서 저장한 상품을 열고 '…' > '1개의 양 고치기'로 넣어 주세요.`;
  }
  return isStaple
    ? null
    : "저장한 쿠팡 상품은 남습니다. 분량 없는 재료라 '모두 담기'는 1개를 담습니다.";
}

export function fixedStapleSentence(name: string): string {
  return `${withParticle(name, TOPIC)} 기본 품목에서 빠집니다. 상시 재고에는 남고, 설정에서 해제할 수 있게 됩니다.`;
}

function unitText(preview: UnitChangePreview): ConfirmText {
  const { name, isStaple } = preview.ingredient;
  const { from, to } = preview;
  const kind = unitCaseOf(from, to);
  const total = preview.recipes.length + preview.keptRecipes.length;
  const recalculated = preview.recipes.length;
  const cleared = clearedItems(preview);
  const coupang = coupangUnitNotice(preview);
  const first: Record<UnitCase, string> = {
    unit: `레시피 ${count(total)}개에서 ${name}의 분량이 비워집니다. 단위끼리는 바꿔 셀 수 없어 숫자를 옮기지 않습니다. 레시피마다 새 단위로 채워 주세요. 바꾸기 전 분량은 채울 때 참고로 보입니다.`,
    toNone: `레시피 ${count(total)}개의 ${name} 줄이 분량 없는 줄이 됩니다. 채울 것은 없습니다.`,
    fromNone: `레시피 ${count(total)}개의 ${name} 줄이 모두 분량 빈 줄이 됩니다. 레시피마다 ${to === null ? "" : unitWithRo(to)} 채워 주세요.`,
  };
  const shopping = isStaple
    ? `${withParticle(name, TOPIC)} 상시 재고라 장보기에는 그대로 '재고 확인'으로 나옵니다.`
    : kind === "toNone"
      ? "상시 재고가 아니라서 장보기에는 분량 없이 이름만 나옵니다."
      : `분량을 채울 때까지 그 레시피의 ${withParticle(name, TOPIC)} 장보기 합계에 들어가지 않습니다. 장보기의 ${name} 줄에 분량 빈 레시피가 표시됩니다.`;
  const recalcSentence = `레시피 ${count(recalculated)}개의 영양 값을 다시 계산해 바꿉니다.${kind === "toNone" ? "" : " 분량을 채우면 레시피 폼이 한 번 더 계산합니다."}`;
  // 다시 계산 알림 (58.4): 앞 문장 + 재료 문장 + 뒤 문장
  const zeroSentence: Record<UnitCase, string> = {
    unit: `${withParticle(name, TOPIC)} 분량을 채울 때까지 0으로 더합니다.`,
    toNone: `${withParticle(name, TOPIC)} 분량 없는 재료가 되어 0으로 더합니다.`,
    fromNone: `${withParticle(name, TOPIC)} 분량을 채울 때까지 지금처럼 0으로 더합니다.`,
  };
  const recalcNotice = `다시 계산하면 레시피 영양 값이 재료를 더한 값으로 바뀝니다. ${zeroSentence[kind]} ${RECALC_BOTH_WAYS}`;
  const last: Record<UnitCase, string> = {
    unit: `다시 ${from === null ? "" : unitWithRo(from)} 바꿔도 비워진 분량과 값은 돌아오지 않습니다.`,
    toNone: "다시 단위를 정해도 비워진 분량과 값은 돌아오지 않습니다.",
    fromNone: "되돌려도 넣은 분량은 비워집니다.",
  };
  return {
    title: "단위 바꾸기",
    question: unitQuestion(name, from, to),
    summary: [
      first[kind],
      shopping,
      ...(recalculated > 0 ? [recalcSentence, CONSEQUENCE] : []),
      ...(cleared.length > 0 ? [clearedSentence(name, cleared)] : []),
      ...(to === "ml"
        ? ["ml로 채울 때는 레시피 폼의 +1큰술·+1작은술을 쓸 수 있습니다."]
        : []),
      ...(preview.leavesFixedStaple ? [fixedStapleSentence(name)] : []),
    ],
    notices: [
      ...(recalculated > 0 ? [recalcNotice] : []),
      ...(coupang === null ? [] : [coupang]),
    ],
    impactHeader: `${kind === "toNone" ? "분량이 없어지는 레시피" : "분량이 비워지는 레시피"} ${count(recalculated)}`,
    keptHeader: keptHeader(preview.keptRecipes),
    keptLine: `남은 재료로 계산할 수 있는 것이 없어 영양 값을 그대로 두고 ${name} 줄만 비웁니다.`,
    showLineChange: true,
    last: last[kind],
    button: to === null ? "분량 없음으로 바꾸기" : `${unitWithRo(to)} 바꾸기`,
    busy: "바꾸는 중…",
  };
}

export function confirmTextOf(change: PendingIngredientChange): ConfirmText {
  return change.kind === "delete"
    ? deleteText(change.preview)
    : unitText(change.preview);
}

/** 경고창 (쓰는 레시피 없음, 58.6-4) */
export function unitNoUseAlert(preview: UnitChangePreview): {
  title: string;
  message: string;
  destructive: boolean;
} {
  const { name } = preview.ingredient;
  const cleared = clearedItems(preview);
  const coupang = coupangUnitNotice(preview);
  return {
    title: unitQuestion(name, preview.from, preview.to),
    message: [
      "쓰는 레시피가 없습니다.",
      ...(cleared.length > 0 ? [`${clearedSentence(name, cleared)}.`] : []),
      // 쿠팡 안내는 첫 문장만 (58.6-4)
      ...(coupang === null
        ? []
        : [coupang.split(/(?<=니다\.) /)[0] ?? coupang]),
      ...(preview.leavesFixedStaple ? [fixedStapleSentence(name)] : []),
    ].join(" "),
    destructive: cleared.length > 0,
  };
}

/** 단위 바꾸기 성공 (58.6-5, 재료 화면 맨 위 완료 알림 줄) */
export function unitChangedNotice(
  from: IngredientUnit | null,
  to: IngredientUnit | null,
  recipeCount: number,
  keptCount: number,
): string {
  const kind = unitCaseOf(from, to);
  const base =
    kind === "toNone"
      ? "분량 없는 재료로 바꿨습니다."
      : recipeCount === 0
        ? `단위를 ${unitWithRo(to as IngredientUnit)} ${kind === "fromNone" ? "정했습니다." : "바꿨습니다."}`
        : kind === "fromNone"
          ? `단위를 ${unitWithRo(to as IngredientUnit)} 정했습니다. 아래 레시피 ${count(recipeCount)}개의 분량을 채워 주세요.`
          : `단위를 ${unitWithRo(to as IngredientUnit)} 바꿨습니다. 아래 레시피 ${count(recipeCount)}개의 분량을 채워 주세요.`;
  return keptCount > 0 ? `${base} ${keptSentence(keptCount)}` : base;
}

/** 오름·내림 표시 (58.4): 보이는 두 숫자를 견준다. 같으면 null ("그대로") */
export type Direction = "(오름)" | "(내림)";

function directionOf(before: number, after: number): Direction | null {
  if (after > before) return "(오름)";
  return after < before ? "(내림)" : null;
}

/** 칼로리·단백질 줄: 글자와 (있으면) 끝의 방향 표시. 방향 표시만 굵게 그린다 */
export type ValueLine = { text: string; direction: Direction | null };

/** 레시피 영향 칸의 줄들 (58.4 표). 두 끼 레시피는 `한 끼 ` (값은 서버 한 끼 몫) */
export function impactLines(
  impact: RecipeImpact,
  ingredientName: string,
  showLineChange: boolean,
): {
  lineChange: string | null;
  kcal: ValueLine;
  protein: ValueLine;
  zero: string | null;
  reader: string;
} {
  const meal = impact.twoMeals ? "한 끼 " : "";
  const before = impact.beforePerMeal;
  const after = impact.afterPerMeal;
  const n = formatNumber;
  const lineChange =
    showLineChange && impact.lineAfter !== null
      ? `${ingredientName} ${lineValueOf(impact.lineBefore)} → ${lineValueOf(impact.lineAfter)}`
      : null;
  const valueLine = (
    label: string,
    unit: string,
    from: number,
    to: number,
  ): { line: ValueLine; reader: string } => {
    const direction = directionOf(from, to);
    if (direction === null) {
      const text = `${meal}${label} ${n(from)} ${unit} 그대로`;
      return { line: { text, direction }, reader: text };
    }
    // VoiceOver: "칼로리 675에서 882 kcal로 오름" (58.4)
    const word = direction === "(오름)" ? "오름" : "내림";
    return {
      line: {
        text: `${meal}${label} ${n(from)} → ${n(to)} ${unit}`,
        direction,
      },
      reader: `${meal}${label} ${n(from)}에서 ${n(to)} ${unit}${unit === "g" ? "으로" : "로"} ${word}`,
    };
  };
  const kcal = valueLine("칼로리", "kcal", before.kcal, after.kcal);
  const protein = valueLine("단백질", "g", before.proteinG, after.proteinG);
  const zero =
    impact.zeroIngredients.length > 0
      ? `0으로 계산: ${impact.zeroIngredients.join(", ")}`
      : null;
  const reader = [
    impact.name,
    ...(impact.twoMeals ? ["두 끼"] : []),
    ...(impact.isActive ? [] : ["비활성"]),
    ...(impact.inTrash ? ["휴지통"] : []),
    ...(lineChange === null
      ? []
      : [`${lineChange.replace(" → ", "에서 ")}으로`]),
    kcal.reader,
    protein.reader,
    ...(zero === null ? [] : ["0으로 계산", ...impact.zeroIngredients]),
  ].join(", ");
  return {
    lineChange,
    kcal: kcal.line,
    protein: protein.line,
    zero,
    reader,
  };
}
