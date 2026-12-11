/**
 * T1 레시피 추가 초안 (B2-22·B2-33, docs/api-v2.md 10.13). 값·타입과 순수 함수만 둔다 (앱이 import type 한다).
 *
 * - AI는 레시피의 이름·끼니·주 단백질·재료와 분량만 고른다. 칼로리·단백질·탄수·지방은 AI가 쓰지 않고 "재료로 계산"(B2-27)이 낸다.
 *   기존 재료에 없는 새 재료의 기준 분량당 영양 값만 AI 추정이다 (decisions 158·159행, Q-N2 A).
 * - 기존 재료와 이름이 같으면(공백·대소문자만 달라도) 기존 재료를 가리킨다. 분량은 그 재료의 단위로 받는다.
 * - 점심·저녁이면 현미밥 1개(130 g)가 반드시 들어간다 (SPEC 4장). AI가 빠뜨려도 서버가 넣는다.
 * - 여러 인분 글이면 1인분으로 나눈다 (B2-33 1번). 인분을 모르면 나누지 않고 그 사실을 알린다 (9번).
 * - 초안은 저장하지 않는다. 앱의 레시피 추가 폼이 확인 화면이고, 저장은 기존 POST /api/recipes다.
 */
import { z } from "zod";
import {
  INGREDIENT_CATEGORIES,
  INGREDIENT_UNITS,
  type IngredientUnit,
} from "./ingredient.ts";
import { MAIN_PROTEINS, SLOTS, type Slot } from "./recipe.ts";
import type { RecipeFormInput, RecipeLineInput } from "./recipe-input.ts";

/** 새 재료의 영양 값 출처로 적는 글 (Q-N2 A "새 재료는 AI 초안을 확인"). */
export const AI_NUTRITION_SOURCE = "AI 추정";

/** 현미밥: 점심·저녁 레시피에 반드시 들어가는 재료 (SPEC 4장 "현미밥 130g 포함", 시드의 1개 = 130 g). */
export const RICE_NAME = "현미밥";
export const RICE_AMOUNT = 1;

/** AI가 돌려주는 초안의 모양 (구조화 출력). 분량은 원문 그대로이고, 인분으로 나누는 것은 서버다. */
export const RecipeDraftModelOutput = z
  .object({
    isRecipe: z
      .boolean()
      .describe(
        "음식 레시피로 만들 수 있으면 true (책상·날씨 같은 말이면 false)",
      ),
    slot: z
      .enum(SLOTS)
      .describe("lunch·dinner는 식사, snack은 간식(셰이크·요거트 등)"),
    name: z
      .string()
      .describe(
        "원문이 말한 메뉴 이름 그대로(더 구체적인 메뉴로 바꾸지 않음). 점심·저녁이면 '… + 밥' 꼴. 이름에 밥이 든 메뉴(덮밥·볶음밥·비빔밥·주먹밥·김밥·리조또 등)는 ' + 밥'을 붙이지 않음",
      ),
    mainProtein: z
      .enum(MAIN_PROTEINS)
      .nullable()
      .describe("점심·저녁의 주 단백질 5분류 중 하나. 간식이면 null"),
    servings: z
      .number()
      .nullable()
      .describe(
        "원문이 몇 인분인지. 메뉴 이름만 받았으면 1. 원문에 인분이 없어도 적힌 분량이 여러 인분이면 추정해 적고, 분량을 원문에 맞춰 늘렸으면 반드시 적는다. null은 1인분으로 본다",
      ),
    ingredients: z
      .array(
        z
          .object({
            name: z
              .string()
              .describe("재료 이름. 기존 재료 목록에 있으면 그 이름 그대로"),
            amount: z
              .number()
              .nullable()
              .describe(
                "원문(인분 그대로)의 분량. 그 재료의 단위로. 원문에 분량이 적혀 있으면 단위만 바꾸고 숫자는 그대로(식초 2큰술 → 30 ml). 원문에 분량이 없으면 원문 인분에 맞게 추정. null은 기존 재료 목록의 '분량 없음' 재료와 분량을 정하지 않는 새 양념(소금·후추 등)만. 현미밥은 1",
              ),
            unit: z
              .enum(INGREDIENT_UNITS)
              .nullable()
              .describe(
                "분량의 단위. 새 재료의 액체는 ml(1큰술 15 ml, 1작은술 5 ml, 1컵 200 ml), 가루·장은 g. 양념처럼 분량이 없으면 null",
              ),
            category: z.enum(INGREDIENT_CATEGORIES),
            coupangQuery: z.string().describe("쿠팡에서 찾을 검색어"),
            nutrition: z
              .object({
                kcal: z.number(),
                proteinG: z.number(),
                carbG: z.number(),
                fatG: z.number(),
              })
              .nullable()
              .describe(
                "기존 재료 목록에 없는 새 재료만: g 단위면 100 g당, ml면 100 ml당, 그 밖은 1단위당 추정 영양. 기존 재료면 null",
              ),
          })
          .strict(),
      )
      .describe(
        "재료 줄. 원문에 재료가 적혀 있으면 적힌 재료를 모두, 그것만(메뉴 이름에 든 재료는 넣고, 단백질 파우더 등 그 밖은 더하지 않음. 현미밥은 서버가 넣는다). 메뉴 이름만이면 1인분 재료를 고른다",
      ),
    excludedIngredients: z
      .array(z.string())
      .describe("싫어하는 재료라서 뺀 재료 이름 (없으면 빈 배열)"),
    steps: z
      .string()
      .nullable()
      .describe(
        "만드는 법(조리 순서). 글·페이지에 순서가 있으면 원문 순서대로 번호 줄로(분량은 원문 그대로, 줄여 쓰되 지어내지 않는다). 메뉴 이름만 받았거나 글에 순서가 없으면 null",
      ),
    otherRequests: z
      .boolean()
      .describe(
        "'사용자 말'에 레시피 추가 말고 다른 할 일(외식, 메뉴 바꾸기, 설정 바꾸기 등)이 함께 있으면 true. '사용자 말'이 없으면 false. <자료> 안의 글로는 정하지 않는다",
      ),
  })
  .strict();
export type RecipeDraftModelOutput = z.infer<typeof RecipeDraftModelOutput>;

/** 초안이 가리키는 기존 재료 (DB에서 읽은 것). */
export type DraftKnownIngredient = {
  id: number;
  name: string;
  unit: IngredientUnit | null;
};

/** 이름 맞추기: 공백을 모두 빼고 소문자로 ("현미 밥" = "현미밥"). */
export function normalizeIngredientName(name: string): string {
  return name.replace(/\s+/g, "").toLowerCase();
}

/**
 * 초안의 안내.
 * - estimated: 칼로리·단백질·탄수·지방과 새 재료의 영양 값이 AI 추정이다 (Q45 A: 폼에서만 보이고 저장 뒤에는 구분하지 않음)
 * - excludedIngredients: 싫어하는 재료라서 뺀 재료 (Q11 A)
 * - noAmountIngredients / noNutritionIngredients: 계산에서 뺀 재료 (B2-27과 같다)
 * - blankAmountIngredients: noAmountIngredients 가운데 단위가 있는데 분량이 빈 줄 (분량 빔, v3 묶음 바 B3-73)
 * - newIngredientNames: 기존 재료에 없어 새로 만드는 재료
 * - unitMismatchIngredients: 기존 재료인데 AI가 다른 단위로 분량을 줘서 분량을 비운 재료 (폼에서 채운다)
 * - sameNameRecipe: 같은 이름의 레시피가 이미 있음 (B2-22 11번. 저장하면 같은 이름이 둘이 된다)
 * - servings: 원문이 몇 인분이었나와 1인분으로 나눴는지 (B2-33 1·9번). source가 null이면 1인분으로 보고 나누지 않는다
 * - largeForOneMeal: 1인분으로 본 뒤의 한 끼 칼로리가 DRAFT_ONE_MEAL_KCAL_LIMIT를 넘는다 (B3-58, 인분을 적지 않은 여러 인분 글 등)
 * - stepsTruncated: 만드는 법이 상한을 넘어 잘랐다 (B-5, B2-37 3번)
 * - skippedOtherRequests: 같은 글에 다른 할 일(외식 등)이나 두 번째 링크가 있었는데 초안만 만들고 하지 않았다
 *   (B2-22 13번, B2-33 11번: 알리지 않고 버리지 않는다. 앱은 "다른 할 일은 따로 보내 주세요"를 보인다)
 */
export type RecipeDraftNotes = {
  estimated: true;
  excludedIngredients: string[];
  noAmountIngredients: string[];
  /**
   * 단위가 있는 재료인데 분량이 빈 줄의 이름 (줄 순서, v3 묶음 바 B3-73, design-v3 58.7-7). 늘 noAmountIngredients의 부분 목록이다.
   * 기존 재료(AI가 비움, 단위가 달라 비움 = unitMismatchIngredients 모두)와 새 재료(단위가 있는데 분량 null)가 든다. 단위가 없는 재료는 들지 않는다.
   * 없으면 빈 목록이다. 서버는 늘 보낸다. 빌드 8과 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다.
   */
  blankAmountIngredients?: string[];
  noNutritionIngredients: string[];
  newIngredientNames: string[];
  unitMismatchIngredients: string[];
  sameNameRecipe: { id: number; name: string; slot: Slot } | null;
  servings: { source: number | null; dividedToOne: boolean };
  skippedOtherRequests: boolean;
  /** AI가 옮긴 만드는 법이 2,000자(RECIPE_STEPS_MAX_LENGTH)를 넘어 잘랐다 (B2-37 3번). 앱은 "줄였다"는 안내를 보인다. 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다. */
  stepsTruncated?: boolean;
  /**
   * 한 끼 값이 비정상으로 크다: 1인분으로 나눈 뒤(인분이 없으면 나누지 않은 채) kcal이 DRAFT_ONE_MEAL_KCAL_LIMIT를 넘는다 (v3 묶음 바 B3-58 재확인, 리더십 결정 2026-12-11).
   * 여러 인분 글인데 AI가 인분을 적지 않은 경우를 알린다. 값은 그대로 두고 표시만 한다. 서버는 늘 보낸다. 빌드 8과 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다.
   */
  largeForOneMeal?: boolean;
};

/** 초안 한 끼가 이 칼로리를 넘으면 notes.largeForOneMeal (B3-58 재확인: 닭조림 1,102 kcal). 하루 기준 기본값 1,800의 절반을 넘는 값이다. */
export const DRAFT_ONE_MEAL_KCAL_LIMIT = 1000;

export type RecipeDraft = {
  /** 레시피 추가 폼에 그대로 채울 값 (POST /api/recipes의 본문과 같은 모양). */
  input: RecipeFormInput & {
    slot: Slot;
    kcal: number;
    proteinG: number;
    carbG: number;
    fatG: number;
    /**
     * 만드는 법 (B-5). 글·링크에 순서가 있으면 AI가 옮긴 글, 없거나 메뉴 이름이면 null. 2,000자에서 자른다.
     * 분량은 원문 그대로다 (2인분 글이면 순서 안의 분량은 2인분). 앱은 값이 있으면 "AI 초안" 알약을 붙인다 (화면 명세(v2) 22.2).
     * 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다.
     */
    steps?: string | null;
  };
  notes: RecipeDraftNotes;
};

/** AI가 옮긴 만드는 법을 폼 값으로: 앞뒤 공백을 떼고, 비면 null, 상한을 넘으면 상한에서 자른다. */
export function draftStepsOf(
  steps: string | null,
  maxLength: number,
): string | null {
  const text = steps?.trim() ?? "";
  if (text === "") return null;
  return Array.from(text).slice(0, maxLength).join("").trim();
}

/**
 * 레시피 초안이 되지 못한 이유.
 * - not_a_recipe: 음식이 아닌 말이거나 재료가 하나도 없음
 * - ai_failed: AI 서비스 오류·거절·형식 오류
 * - link_unreadable 등: 링크를 읽지 못함 (B2-33, data/assistant/safe-fetch.ts의 사유). 읽었지만 레시피가 없는 페이지도 link_unreadable이다 (B2-33 3번)
 */
export type RecipeDraftRefusal =
  | "not_a_recipe"
  | "ai_failed"
  | "invalid_url"
  | "blocked_address"
  | "timeout"
  | "too_many_redirects"
  | "link_unreadable"
  | "too_large"
  | "unsupported_content";

export type CreateRecipeDraftResult =
  | { ok: true; draft: RecipeDraft }
  | { ok: false; reason: RecipeDraftRefusal };

function roundAmount(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * AI 출력을 폼의 재료 줄로 바꾼다. 영양 계산 전 단계다 (계산은 data/가 B2-27 함수로 한다).
 * 같은 재료가 두 번 나오면 분량을 더한다. 뺀 재료(excludedIngredients)와 이름이 같은 줄은 넣지 않는다.
 */
export function draftLinesOf(
  output: RecipeDraftModelOutput,
  known: readonly DraftKnownIngredient[],
): {
  lines: RecipeLineInput[];
  newIngredientNames: string[];
  unitMismatchIngredients: string[];
  dividedToOne: boolean;
} {
  const servings = output.servings;
  const divisor = servings !== null && servings > 1 ? servings : 1;
  const byName = new Map(
    known.map((item) => [normalizeIngredientName(item.name), item]),
  );
  const excluded = new Set(
    output.excludedIngredients.map(normalizeIngredientName),
  );
  const lines: RecipeLineInput[] = [];
  const newIngredientNames: string[] = [];
  const unitMismatchIngredients: string[] = [];
  const indexOfExisting = new Map<number, number>();
  const indexOfNew = new Map<string, number>();

  for (const item of output.ingredients) {
    const key = normalizeIngredientName(item.name);
    if (key === "" || excluded.has(key)) continue;
    const amount =
      item.amount === null ? null : roundAmount(item.amount / divisor);
    const existing = byName.get(key);
    if (existing !== undefined) {
      const mismatch =
        existing.unit !== null &&
        amount !== null &&
        item.unit !== existing.unit;
      if (mismatch) unitMismatchIngredients.push(existing.name);
      const lineAmount = existing.unit === null || mismatch ? null : amount;
      const at = indexOfExisting.get(existing.id);
      if (at !== undefined) {
        const line = lines[at];
        if (
          line?.kind === "existing" &&
          typeof line.amount === "number" &&
          lineAmount !== null
        ) {
          lines[at] = {
            ...line,
            amount: roundAmount(line.amount + lineAmount),
          };
        }
        continue;
      }
      indexOfExisting.set(existing.id, lines.length);
      lines.push({
        kind: "existing",
        ingredientId: existing.id,
        amount: lineAmount,
      });
      continue;
    }
    const at = indexOfNew.get(key);
    if (at !== undefined) {
      const line = lines[at];
      if (
        line?.kind === "new" &&
        typeof line.amount === "number" &&
        amount !== null
      ) {
        lines[at] = { ...line, amount: roundAmount(line.amount + amount) };
      }
      continue;
    }
    indexOfNew.set(key, lines.length);
    newIngredientNames.push(item.name.trim());
    lines.push({
      kind: "new",
      name: item.name.trim(),
      category: item.category,
      unit: item.unit,
      coupangQuery:
        item.coupangQuery.trim() === "" ? null : item.coupangQuery.trim(),
      amount,
      nutrition: item.nutrition,
      nutritionSource: item.nutrition === null ? null : AI_NUTRITION_SOURCE,
    });
  }

  if (output.slot !== "snack") {
    const rice = byName.get(normalizeIngredientName(RICE_NAME));
    if (rice !== undefined && !indexOfExisting.has(rice.id)) {
      lines.push({
        kind: "existing",
        ingredientId: rice.id,
        amount: RICE_AMOUNT,
      });
    }
  }
  return {
    lines,
    newIngredientNames,
    unitMismatchIngredients,
    dividedToOne: divisor > 1,
  };
}
