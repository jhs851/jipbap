import "server-only";

/**
 * 대화의 새 메뉴 추천 (v3 묶음 바 B3-69, B-2, design-v3 59장, docs/api-v3.md 14.4). 서버 전용이다. 저장하지 않는다.
 *
 * 1. 대화 AI가 propose_new_menus 도구로 후보(이름, 끼니, 이유 한 줄, 주재료)를 낸다. 도구 설명이 먼저 read_meal_ratings로 평가를
 *    읽게 한다(B3-69 2번: 평가가 좋았던 메뉴의 재료·조리법을 참고하고, 별로였던 메뉴와 비슷한 것은 피한다).
 * 2. 서버가 거른다 (filterMenuCandidates): 이름·이유 꼴, 지금 레시피(휴지통 포함)와 같은 이름, 같은 대화에서 이미 보인 추천,
 *    후보끼리 같은 이름, 이유의 숫자·의학 표현(59.1).
 * 3. 싫어하는 재료 문장이 있으면 일요일 초안과 같은 판정(DISLIKED_JUDGE_SYSTEM)으로 후보를 한 번 더 거른다. 판정이 실패하면 빼지
 *    않는다(일요일 초안과 같은 규칙, decisions 172행). 대화 AI도 문맥의 싫어하는 재료 문장을 보고 고른다.
 * 4. 앞에서부터 3개(★7). 1개 이상이면 되묻기 글(formatMenuRecommendation), 0개면 답(NO_MENU_RECOMMENDATION_TEXT).
 */
import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../../db/database.ts";
import { recipes } from "../../db/schema.ts";
import type { UserId } from "../../domain/account.ts";
import { normalizeEntityName } from "../../domain/assistant-settings-action.ts";
import {
  MENU_CANDIDATE_MAX,
  MENU_RECOMMENDATION_COUNT,
  menuNameOf,
  menuReasonOf,
  parseRecommendedMenus,
  type RecommendedMenu,
  reasonProblemOf,
} from "../../domain/menu-recommendation.ts";
import { RECIPE_MEALS } from "../../domain/recipe.ts";
import {
  type AskJudgeModel,
  createDislikedRecipeJudge,
} from "../ai/disliked-judge.ts";
import { getSettingsView } from "../settings.ts";

export const MENU_TOOL_NAME = "propose_new_menus";

const MenuInput = z
  .object({
    menus: z
      .array(
        z
          .object({
            name: z
              .string()
              .describe(
                "레시피 이름 꼴의 메뉴 이름 (예: 두부 버섯 덮밥, 닭가슴살 카레 + 밥). 밥을 곁들이면 '+ 밥'",
              ),
            meal: z
              .enum(RECIPE_MEALS)
              .describe(
                "lunch_dinner: 점심·저녁 둘 다, lunch: 점심만, dinner: 저녁만, snack: 간식",
              ),
            reason: z
              .string()
              .describe(
                "고른 이유 한 줄(50자 안팎, 합니다체). 숫자와 건강 효과·의학 표현을 쓰지 않는다",
              ),
            ingredients: z
              .array(z.string())
              .describe("주재료 이름들 (싫어하는 재료 판정에 쓴다)"),
          })
          .strict(),
      )
      .describe(`좋은 순서로 3~${MENU_CANDIDATE_MAX}개`),
  })
  .strict();

/** 추천 도구의 Claude 정의. 되묻기를 그릴 줄 아는 요청(features에 conversation)에만 도구 목록 맨 뒤에 붙인다. */
export function menuRecommendationTool(): Anthropic.Tool {
  return {
    name: MENU_TOOL_NAME,
    description: [
      "새 메뉴를 추천해 달라·안 먹어 본 메뉴가 뭐 있을까·뭐 새로 만들어 볼까처럼 레시피에 없는 새 메뉴를 묻는 말에 부른다(레시피를 추가해 달라는 말은 propose_recipe_draft).",
      "먼저 read_meal_ratings로 평가를 읽고, 그다음 응답에서 이 도구만 부른다(다른 할 일 도구와 함께 부르지 않는다).",
      `후보는 좋은 순서로 3~${MENU_CANDIDATE_MAX}개다. 문맥의 레시피·휴지통과 같은 이름, 앞서 이 대화에서 추천한 메뉴, 싫어하는 재료 문장에 걸리는 재료가 든 메뉴는 넣지 않는다.`,
      "평가가 좋았던(again) 메뉴의 재료·조리법을 참고하고, 별로였던(meh) 메뉴와 비슷한 것은 피한다. 지금 레시피에 적은 끼니와 조리법이 겹치지 않게 고른다.",
      "끼니(meal)를 메뉴마다 정한다. 사용자가 끼니를 말했으면(저녁 메뉴 추천해 줘) 그 끼니에 쓸 수 있는 메뉴만 낸다.",
      "reason은 무엇을 근거로 골랐는지 한 줄이다(예: 두부 평가가 좋아 두부를 덮밥으로 먹어 보는 메뉴입니다. / 닭은 구이만 있어 다른 조리법으로 골랐습니다.). 숫자(칼로리·단백질·g·%)를 쓰지 않는다. 살·체중·혈당·면역·질환·효과·건강에 좋음 같은 건강 효과·의학 표현과 몸 정보를 근거로 쓰지 않는다. '좋아하시는' 대신 '평가가 좋았던'처럼 기록에 있는 사실만 쓴다.",
      "서버가 거른 뒤 앞에서부터 3개를 사용자에게 번호와 함께 보인다(되묻기 글은 서버가 짓는다). 사용자가 번호·이름으로 고르면(2번으로, 카레로) 다음 응답에서 propose_recipe_draft(source menu, menu에 고른 메뉴 이름 그대로)를 부른다. '다른 걸로'면 앞서 보인 메뉴와 겹치지 않게 이 도구를 다시 부른다.",
    ].join(" "),
    input_schema: zodOutputFormat(MenuInput)
      .schema as Anthropic.Tool.InputSchema,
    strict: false,
  };
}

/** 후보 하나 (도구 입력을 고친 것). */
export type MenuCandidate = RecommendedMenu & { ingredients: string[] };

/** 도구 입력을 후보 목록으로. 모양이 틀리면 null. 이름·이유를 한 줄로 고치고 앞에서부터 MENU_CANDIDATE_MAX개만. */
export function menuCandidatesOf(input: unknown): MenuCandidate[] | null {
  const parsed = MenuInput.safeParse(input);
  if (!parsed.success) return null;
  return parsed.data.menus.slice(0, MENU_CANDIDATE_MAX).flatMap((menu) => {
    const name = menuNameOf(menu.name);
    if (name === null) return [];
    return [
      {
        name,
        meal: menu.meal,
        reason: menuReasonOf(menu.reason),
        ingredients: menu.ingredients
          .map((item) => item.trim())
          .filter((item) => item !== ""),
      },
    ];
  });
}

/** 같은 대화의 앞 턴들에서 보인 추천 (서버가 지은 되묻기 글을 다시 읽는다). 앞 턴부터 순서대로. */
export function shownMenusOf(
  shownTexts: readonly string[],
): ReturnType<typeof parseRecommendedMenus> {
  return shownTexts.flatMap(parseRecommendedMenus);
}

/**
 * 판정 없이 거를 수 있는 것을 거른다 (순수 함수). taken은 지금 레시피(휴지통 포함) 이름과 이 대화에서 이미 보인 추천 이름.
 * 이유가 걸리면 그 메뉴를 뺀다(이유 없이 보이지 않는다).
 */
export function filterMenuCandidates(
  candidates: readonly MenuCandidate[],
  taken: readonly string[],
): MenuCandidate[] {
  const seen = new Set(taken.map(normalizeEntityName));
  const kept: MenuCandidate[] = [];
  for (const candidate of candidates) {
    const key = normalizeEntityName(candidate.name);
    if (seen.has(key)) continue;
    if (reasonProblemOf(candidate.reason) !== null) continue;
    seen.add(key);
    kept.push(candidate);
  }
  return kept;
}

export type RecommendMenusDeps = {
  db: Database;
  userId: UserId;
  /** 싫어하는 재료 판정의 AI 호출 (일요일 판정과 같은 지시문). */
  askJudge: AskJudgeModel;
};

/**
 * 후보를 걸러 보일 추천(최대 3개)을 낸다. judged: 싫어하는 재료 판정을 했는지
 * (skipped: 문장이 비었거나 거를 후보가 없음, failed: 판정 실패 — 빼지 않았다).
 */
export async function recommendNewMenus(
  candidates: readonly MenuCandidate[],
  shownBefore: readonly string[],
  deps: RecommendMenusDeps,
): Promise<{
  menus: RecommendedMenu[];
  judged: "ok" | "failed" | "skipped";
}> {
  // 지금 레시피 전부 (휴지통 포함, B3-69 1번). 완전히 지운 레시피는 표에 없다
  const names = (
    await deps.db
      .select({ name: recipes.name })
      .from(recipes)
      .where(eq(recipes.userId, deps.userId))
  ).map((row) => row.name);
  const kept = filterMenuCandidates(candidates, [...names, ...shownBefore]);
  const { dislikedIngredients } = await getSettingsView(deps.userId, deps.db);
  let judged: "ok" | "failed" | "skipped" = "skipped";
  let passed = kept;
  if (dislikedIngredients.trim() !== "" && kept.length > 0) {
    const judge = createDislikedRecipeJudge(deps.askJudge);
    let result: Awaited<ReturnType<typeof judge>>;
    try {
      result = await judge({
        dislikedText: dislikedIngredients,
        recipes: kept.map((menu, index) => ({
          id: index + 1,
          name: menu.name,
          meal: menu.meal,
          ingredientNames: menu.ingredients,
        })),
      });
    } catch {
      // 호출 실패·시간 초과도 판정 실패다 (빼지 않는다)
      result = { ok: false };
    }
    if (result.ok) {
      judged = "ok";
      const excluded = new Set(result.excludedRecipeIds);
      passed = kept.filter((_, index) => !excluded.has(index + 1));
    } else {
      judged = "failed";
    }
  }
  return {
    menus: passed
      .slice(0, MENU_RECOMMENDATION_COUNT)
      .map(({ name, meal, reason }) => ({ name, meal, reason })),
    judged,
  };
}
