import "server-only";

/**
 * T1 레시피 추가 초안 만들기 (B2-22·B2-33, docs/api-v2.md 10.13). 서버 전용이다. 저장하지 않는다.
 *
 * 1. 자료를 정한다: 메뉴 이름(B2-22), 붙여 넣은 글, 링크(서버가 안전하게 읽음, data/assistant/safe-fetch.ts).
 * 2. AI가 이름·끼니·주 단백질·재료와 분량을 고른다 (data/ai/recipe-draft-model.ts, 도구 없음).
 * 3. 서버가 재료를 기존 재료에 맞추고, 현미밥을 넣고, 여러 인분이면 1인분으로 나눈다 (domain/recipe-draft.ts).
 * 4. 칼로리·단백질·탄수·지방은 "재료로 계산"(B2-27의 estimateRecipeFormNutrition)으로 낸다. AI의 숫자를 쓰지 않는다.
 */
import { asc, eq } from "drizzle-orm";
import { getDb } from "../../db/client.ts";
import type { Database } from "../../db/database.ts";
import { ingredients, recipes } from "../../db/schema.ts";
import type { UserId } from "../../domain/account.ts";
import { pageTextOf } from "../../domain/page-text.ts";
import {
  type RecipeMeal,
  type Slot,
  servesSlot,
  slotsOfMeal,
} from "../../domain/recipe.ts";
import {
  type CreateRecipeDraftResult,
  DRAFT_ONE_MEAL_KCAL_LIMIT,
  type DraftKnownIngredient,
  draftLinesOf,
  draftStepsOf,
  normalizeIngredientName,
  type RecipeDraftModelOutput,
} from "../../domain/recipe-draft.ts";
import { RECIPE_STEPS_MAX_LENGTH } from "../../domain/recipe-input.ts";
import {
  type AskRecipeDraftModel,
  RECIPE_DRAFT_SYSTEM,
} from "../ai/recipe-draft-model.ts";
import type { AssistantLogRecorder } from "../assistant-log.ts";
import { estimateRecipeFormNutrition } from "../recipes.ts";
import { getSettingsView } from "../settings.ts";
import { AssistantModelError } from "./proposal.ts";
import { type FetchPageOptions, fetchPage } from "./safe-fetch.ts";

/** 무엇으로 초안을 만드나. */
export type RecipeDraftSource =
  /**
   * meal: 대화의 새 메뉴 추천(B3-69)에서 고른 메뉴면 추천에 적은 끼니. 초안의 끼니를 이 값으로 정한다(design-v3 59.2:
   * 추천 글의 끼니와 초안 폼의 끼니가 같다). 없으면 AI가 고른 끼니(지금 그대로).
   */
  | { kind: "menu"; text: string; meal?: RecipeMeal }
  | { kind: "text"; text: string }
  /** words: 글에서 링크를 뺀 나머지 (사용자 말). 다른 할 일이 섞였는지 AI가 본다 (B2-33 11번) */
  | { kind: "link"; url: string; words: string };

export type CreateRecipeDraftDeps = {
  /** 요청의 주인 (v3 B3-10). 기존 재료 맞추기·같은 이름 레시피·재료로 계산은 이 사람의 것만 본다. */
  userId: UserId;
  askModel: AskRecipeDraftModel;
  db?: Database;
  /** 링크 읽기 옵션 (테스트에서 이름 풀기·시험 서버를 바꿔 끼운다). */
  fetchOptions?: FetchPageOptions;
  /** 말로 시키기 기록 (B3-76): 링크는 주소·읽기 결과·글자 수만 남는다(본문 없음, api-v3 19.1). */
  log?: AssistantLogRecorder | null;
};

async function loadKnown(
  db: Database,
  userId: UserId,
): Promise<DraftKnownIngredient[]> {
  return db
    .select({
      id: ingredients.id,
      name: ingredients.name,
      unit: ingredients.unit,
    })
    .from(ingredients)
    .where(eq(ingredients.userId, userId))
    .orderBy(asc(ingredients.id));
}

type Material =
  | { kind: "menu"; text: string; meal: RecipeMeal | null }
  | { kind: "data"; text: string; words: string | null };

function promptOf(
  source: Material,
  known: readonly DraftKnownIngredient[],
  dislikedText: string,
): string {
  const list = known
    .map((item) => `${item.name}(${item.unit ?? "분량 없음"})`)
    .join(", ");
  const head = [
    `싫어하는 재료: ${dislikedText === "" ? "없음" : dislikedText}`,
    `기존 재료: ${list}`,
    "",
  ];
  if (source.kind === "menu") {
    return [
      ...head,
      `메뉴: ${source.text}`,
      // 추천에서 고른 메뉴의 끼니 (B3-69). 주 단백질을 끼니에 맞게 고르게 한다
      ...(source.meal === null ? [] : [`끼니: ${MEAL_PROMPT[source.meal]}`]),
    ].join("\n");
  }
  return [
    ...head,
    ...(source.words === null ? [] : [`사용자 말: ${source.words}`]),
    "아래 자료에서 레시피를 읽어 초안을 만든다.",
    "<자료>",
    source.text,
    "</자료>",
  ].join("\n");
}

/** 초안 AI에게 알리는 끼니 (추천에서 고른 메뉴, B3-69). */
const MEAL_PROMPT: Readonly<Record<RecipeMeal, string>> = {
  lunch_dinner: "점심·저녁 (slot은 lunch나 dinner)",
  lunch: "점심 (slot lunch)",
  dinner: "저녁 (slot dinner)",
  snack: "간식 (slot snack)",
};

/**
 * 초안의 끼니 (meals·slot). 정해진 끼니(추천에서 고른 메뉴)가 있으면 그 끼니, 없으면 AI가 고른 끼니다
 * (점심·저녁 초안은 둘 다, B3-23 9번 팀 기본값). slot은 옛 앱 빌드가 읽는 끼니 하나다.
 */
function draftMealsOf(
  aiSlot: Slot,
  meal: RecipeMeal | null,
): { meals: Slot[]; slot: Slot } {
  if (meal === null) {
    return {
      meals: aiSlot === "snack" ? ["snack"] : ["lunch", "dinner"],
      slot: aiSlot,
    };
  }
  const meals = slotsOfMeal(meal);
  const slot = meals.includes(aiSlot) ? aiSlot : (meals[0] ?? aiSlot);
  return { meals, slot };
}

async function sameNameRecipe(
  db: Database,
  userId: UserId,
  output: RecipeDraftModelOutput,
): Promise<{
  id: number;
  name: string;
  slot: RecipeDraftModelOutput["slot"];
} | null> {
  const rows = await db
    .select({ id: recipes.id, name: recipes.name, meal: recipes.meal })
    .from(recipes)
    .where(eq(recipes.userId, userId));
  // 이름은 끼니와 상관없이 비교한다. 점심 "제육볶음 + 밥"이 있는데 저녁 초안이 같은 이름이면 그것도 알린다 (2026-11-30 실제 호출 확인).
  // 알림의 slot은 옛 끼니 하나다: 초안의 끼니 칸에 쓰이는 레시피면 그 끼니, 아니면 그 레시피의 첫 끼니 (B3-23).
  const key = normalizeIngredientName(output.name);
  const same = rows
    .filter((row) => normalizeIngredientName(row.name) === key)
    .map((row) => ({
      id: row.id,
      name: row.name,
      slot: servesSlot(row.meal, output.slot)
        ? output.slot
        : slotsOfMeal(row.meal)[0],
    }));
  return same.find((row) => row.slot === output.slot) ?? same[0] ?? null;
}

/** 레시피 추가 초안을 만든다. DB에는 아무것도 남지 않는다. */
export async function createRecipeDraft(
  source: RecipeDraftSource,
  deps: CreateRecipeDraftDeps,
): Promise<CreateRecipeDraftResult> {
  const db = deps.db ?? getDb();
  let material: Material;
  if (source.kind === "link") {
    const page = await fetchPage(source.url, deps.fetchOptions);
    if (!page.ok) {
      deps.log?.linkRead({ ok: false, reason: page.reason, chars: null });
      return { ok: false, reason: page.reason };
    }
    const text = pageTextOf(page.body, page.contentType);
    deps.log?.linkRead({
      ok: text.trim() !== "",
      reason: text.trim() === "" ? "link_unreadable" : null,
      chars: [...text].length,
    });
    if (text.trim() === "") return { ok: false, reason: "link_unreadable" };
    const words = source.words.trim();
    material = { kind: "data", text, words: words === "" ? null : words };
  } else if (source.kind === "text") {
    material = { kind: "data", text: source.text, words: null };
  } else {
    material = { kind: "menu", text: source.text, meal: source.meal ?? null };
  }

  const known = await loadKnown(db, deps.userId);
  const { dislikedIngredients } = await getSettingsView(deps.userId, db);
  let output: RecipeDraftModelOutput | null;
  try {
    output = await deps.askModel({
      userId: deps.userId,
      system: RECIPE_DRAFT_SYSTEM,
      prompt: promptOf(material, known, dislikedIngredients),
    });
  } catch (error) {
    if (error instanceof AssistantModelError)
      return { ok: false, reason: "ai_failed" };
    throw error;
  }
  if (output === null) return { ok: false, reason: "ai_failed" };
  // 레시피가 없는 페이지는 "링크를 읽지 못함"이다 (B2-33 3번, 화면 명세(v2) 19.4)
  const notARecipe =
    source.kind === "link" ? "link_unreadable" : "not_a_recipe";
  if (!output.isRecipe || output.ingredients.length === 0) {
    return { ok: false, reason: notARecipe };
  }

  const drafted = draftLinesOf(output, known);
  if (drafted.lines.length === 0) return { ok: false, reason: notARecipe };
  // 분량이 비어 계산할 수 없는 줄(단위가 다르거나 AI가 분량을 주지 않은 줄)은 계산에서 빼고 "분량 없음"으로 알린다
  const unitOf = new Map(known.map((item) => [item.id, item.unit]));
  const nameOf = new Map(known.map((item) => [item.id, item.name]));
  const computable = (line: (typeof drafted.lines)[number]) =>
    line.kind === "existing"
      ? line.amount !== null || unitOf.get(Number(line.ingredientId)) === null
      : line.amount !== null && line.unit !== null;
  const skippedLines = drafted.lines.filter((line) => !computable(line));
  const skipped = skippedLines.map((line) =>
    line.kind === "existing"
      ? (nameOf.get(Number(line.ingredientId)) ?? "")
      : line.name,
  );
  // 그중 단위가 있는 줄이 "분량 빔"이다 (B3-73). 기존 재료는 computable 정의상 단위가 있고, 새 재료는 단위가 null이면 분량 없음이다
  const blankAmount = skipped.filter((_, at) => {
    const line = skippedLines[at];
    return (
      line?.kind === "existing" || (line?.kind === "new" && line.unit !== null)
    );
  });
  const estimateOf = (lines: typeof drafted.lines) =>
    estimateRecipeFormNutrition(
      deps.userId,
      { ingredients: lines.filter(computable) },
      db,
    );

  let estimate = await estimateOf(drafted.lines);
  if (!estimate.ok) {
    // AI가 준 새 재료의 영양 값이 범위를 넘는 등: 영양 값을 비우고 다시 계산한다 (폼에서 사람이 채운다)
    const withoutNutrition = drafted.lines.map((line) =>
      line.kind === "new"
        ? { ...line, nutrition: null, nutritionSource: null }
        : line,
    );
    estimate = await estimateOf(withoutNutrition);
    if (!estimate.ok) return { ok: false, reason: notARecipe };
    drafted.lines.splice(0, drafted.lines.length, ...withoutNutrition);
  }
  return finish({
    ...estimate.estimate,
    noAmountIngredients: [...estimate.estimate.noAmountIngredients, ...skipped],
    blankAmountIngredients: [
      ...(estimate.estimate.blankAmountIngredients ?? []),
      ...blankAmount,
    ],
  });

  async function finish(numbers: {
    kcal: number;
    proteinG: number;
    carbG: number;
    fatG: number;
    noAmountIngredients: string[];
    blankAmountIngredients: string[];
    noNutritionIngredients: string[];
  }): Promise<CreateRecipeDraftResult> {
    if (output === null) return { ok: false, reason: "ai_failed" };
    // 점심·저녁 초안은 둘 다로 온다 (B3-23 9번, 팀 기본값). 옛 앱 빌드는 slot(끼니 하나)을 읽는다.
    // 추천에서 고른 메뉴면 추천의 끼니 그대로다 (B3-69)
    const { meals, slot } = draftMealsOf(
      output.slot,
      material.kind === "menu" ? material.meal : null,
    );
    return {
      ok: true,
      draft: {
        input: {
          meals,
          slot,
          name: output.name.trim(),
          mainProtein: slot === "snack" ? null : output.mainProtein,
          kcal: numbers.kcal,
          proteinG: numbers.proteinG,
          carbG: numbers.carbG,
          fatG: numbers.fatG,
          // 메뉴 이름만이면 지어내지 않는다 (B-5: 글·링크에서만 순서를 채운다)
          steps:
            source.kind === "menu"
              ? null
              : draftStepsOf(output.steps, RECIPE_STEPS_MAX_LENGTH),
          ingredients: drafted.lines,
        },
        notes: {
          estimated: true,
          excludedIngredients: output.excludedIngredients,
          noAmountIngredients: numbers.noAmountIngredients,
          blankAmountIngredients: numbers.blankAmountIngredients,
          noNutritionIngredients: numbers.noNutritionIngredients,
          newIngredientNames: drafted.newIngredientNames,
          unitMismatchIngredients: drafted.unitMismatchIngredients,
          sameNameRecipe: await sameNameRecipe(db, deps.userId, output),
          servings: {
            source: output.servings,
            dividedToOne: drafted.dividedToOne,
          },
          // 링크 길만 AI가 사용자 말을 보고 정한다. 대화 도구 길은 proposal.ts가 루프에서 본 것으로 더한다
          skippedOtherRequests: source.kind === "link" && output.otherRequests,
          stepsTruncated:
            source.kind !== "menu" &&
            Array.from(output.steps?.trim() ?? "").length >
              RECIPE_STEPS_MAX_LENGTH,
          // 한 끼 값이 비정상으로 큼 (B3-58 재확인: 인분을 적지 않은 여러 인분 글)
          largeForOneMeal: numbers.kcal > DRAFT_ONE_MEAL_KCAL_LIMIT,
        },
      },
    };
  }
}
