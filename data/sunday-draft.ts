import "server-only";

import { randomInt } from "node:crypto";
/**
 * v2 P1 일요일 초안 예약 작업 (B2-15, domain/sunday-draft.ts). 서버 전용이다.
 *
 * 흐름 (한 번 실행 = 다음 주 초안 하나):
 * 1. 다음 주 식단이 이미 있으면 아무것도 하지 않는다 (v2 Q29, B2-15 3·4·5번).
 * 2. 싫어하는 재료 판정(AI)을 부른다 (v2 Q32). DB 트랜잭션 밖에서 부른다 (AI 호출은 길 수 있다).
 *    문장이 비어 있으면 부르지 않고 빼는 것 없이 만든다. 판정이 없거나(서버에 AI 키가 없음) 실패하면
 *    빼는 것 없이 만들고 judge_failed를 남긴다 (172행, B2-15 9번).
 * 3. 트랜잭션 안에서 다시 "이미 있는가"를 보고(그사이 심바가 손으로 짰을 수 있다, 12번), 평가를 반영해(B2-14) 생성하고 초안으로 저장한다.
 *    뺀 풀로 생성이 거절되면 빼지 않은 풀로 다시 만들고 too_few_recipes를 남긴다 (194행, 10번).
 *    빼지 않은 풀로도 거절되면 아무것도 저장하지 않는다 (다음 주는 "식단 없음", 8번).
 * 남긴 이유는 식단(weekly_plans.disliked_not_excluded)에 있어 앱용 API로 그 주를 읽으면 온다 (4.1의 plan.dislikedNotExcluded).
 *
 * Vercel 예약 실행은 실패해도 다시 부르지 않고, 드물게 두 번 부를 수 있다. 1번 덕분에 두 번 불러도 초안은 하나다.
 * 실패하면 다음 주는 "식단 없음"으로 남고 심바가 새로 짜기로 만들 수 있다 (B2-15 8번).
 *
 * v3 B3-09: 한 번 실행은 한 사용자의 초안이다 (첫 인자). 그 사람의 식단·레시피·평가·기억만 쓴다.
 * 예약 작업이 누구에게 돌지는 findSundayDraftUsers가 정한다 (B3-17): 승인된 사용자 전원이고,
 * 사람마다 AI 켜짐·AI 첫 사용 동의가 있을 때만 판정기를 넘긴다.
 */
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import {
  authUsers,
  ingredients,
  recipeIngredients,
  recipes,
} from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import {
  type GenerateRefusal,
  generateWeekPlan,
} from "../domain/generate-week-plan.ts";
import type { MealRef } from "../domain/plan.ts";
import {
  type DislikedJudgeRecipe,
  type DislikedRecipeJudge,
  excludeRecipes,
  sundayDraftWeekOf,
} from "../domain/sunday-draft.ts";
import { hasCurrentAiConsent } from "./ai-consent.ts";
import { getMenuRatingHistory } from "./meal-rating.ts";
import { loadRememberedForNewPlan } from "./remembered-meals.ts";
import { getSettings, getSettingsView } from "./settings.ts";
import { getToday } from "./today.ts";
import {
  loadRecentMenuCounts,
  loadRecipePool,
  loadSavedWeek,
  loadWeekBoundary,
  lockPlanWrites,
  replaceWeekItems,
  setDislikedNotExcluded,
} from "./week-store.ts";

export type SundayDraftDeps = {
  /** 싫어하는 재료 판정. 서버에 AI 키가 없으면 생략한다 (그때 문장이 있으면 judge_failed). */
  judgeDisliked?: DislikedRecipeJudge;
};

/** 테스트에서만 넘기는 값. */
export type SundayDraftOverrides = {
  today?: string;
  seed?: number;
};

/**
 * 싫어하는 재료를 빼지 못한 사실과 이유 (실행 결과, 예약 작업 로그). 식단에는 reason만 남는다.
 * too_few_recipes는 뺀 풀로 생성이 거절된 사유(refusal)와 빼려던 레시피(skippedRecipeIds)를 함께 준다.
 */
export type DislikedNotExcluded =
  | { reason: "judge_failed" }
  | {
      reason: "too_few_recipes";
      refusal: GenerateRefusal;
      skippedRecipeIds: readonly number[];
    };

export type SundayDraftResult =
  | {
      ok: true;
      created: true;
      weekStart: string;
      missedDayCount: number;
      /** 판정을 했는가 (판정이 ok를 돌려줌). false면 문장이 비었거나 판정이 실패했다. */
      judged: boolean;
      /** 실제로 뺀 레시피. 10번처럼 빼지 않고 만들었으면 빈 배열이다. */
      excludedRecipeIds: readonly number[];
      /** 싫어하는 재료를 빼지 못했으면 그 이유 (B2-15 9·10번). 뺄 것이 없었거나 뺐으면 null. */
      dislikedNotExcluded: DislikedNotExcluded | null;
      /** 외식·스킵으로 반영한 기억해 둔 일정의 수 (B2-32). */
      rememberedApplied: number;
      /** 치팅 칸이라 반영하지 못한 기억 (B2-32 3번). 기억에는 이유가 달려 남는다. */
      rememberedUnapplied: readonly MealRef[];
    }
  | {
      ok: true;
      created: false;
      weekStart: string;
      /** 이미 식단이 있다 (Q29, 12번). */
      reason: "already_exists";
    }
  | { ok: false; weekStart: string; reason: GenerateRefusal };

const SEED_RANGE = 2 ** 32;

async function loadJudgeRecipes(
  tx: Database,
  userId: UserId,
): Promise<DislikedJudgeRecipe[]> {
  const pool = (await loadRecipePool(tx, userId)).filter(
    (recipe) => recipe.isActive,
  );
  const lines = await tx
    .select({ recipeId: recipeIngredients.recipeId, name: ingredients.name })
    .from(recipeIngredients)
    .innerJoin(recipes, eq(recipes.id, recipeIngredients.recipeId))
    .innerJoin(ingredients, eq(ingredients.id, recipeIngredients.ingredientId))
    .where(eq(recipes.userId, userId));
  return pool.map((recipe) => ({
    id: recipe.id,
    name: recipe.name,
    meal: recipe.meal,
    ingredientNames: lines
      .filter((line) => line.recipeId === recipe.id)
      .map((line) => line.name),
  }));
}

type Judgment =
  | { kind: "none" }
  | { kind: "excluded"; ids: readonly number[] }
  | { kind: "failed" };

async function judge(
  db: Database,
  userId: UserId,
  deps: SundayDraftDeps,
): Promise<Judgment> {
  const { dislikedIngredients } = await getSettingsView(userId, db);
  if (dislikedIngredients.trim() === "") return { kind: "none" };
  // 문장은 있는데 판정할 수 없다 (서버에 AI 키가 없음): 판정 실패와 같다 (B2-15 9번)
  if (deps.judgeDisliked === undefined) return { kind: "failed" };
  try {
    const result = await deps.judgeDisliked({
      dislikedText: dislikedIngredients,
      recipes: await loadJudgeRecipes(db, userId),
    });
    return result.ok
      ? { kind: "excluded", ids: result.excludedRecipeIds }
      : { kind: "failed" };
  } catch (error) {
    console.error("[일요일 초안] 싫어하는 재료 판정이 실패했습니다", error);
    return { kind: "failed" };
  }
}

export async function createSundayDraft(
  userId: UserId,
  deps: SundayDraftDeps,
  db: Database = getDb(),
  overrides: SundayDraftOverrides = {},
): Promise<SundayDraftResult> {
  const today = overrides.today ?? (await getToday());
  const weekStart = sundayDraftWeekOf(today);

  if ((await loadSavedWeek(db, userId, weekStart)) !== null) {
    return { ok: true, created: false, weekStart, reason: "already_exists" };
  }

  const judgment = await judge(db, userId, deps);
  const wantedExclusions = judgment.kind === "excluded" ? judgment.ids : [];
  const seed = overrides.seed ?? randomInt(SEED_RANGE);

  return db.transaction(async (tx): Promise<SundayDraftResult> => {
    await lockPlanWrites(tx, userId);
    // 판정을 기다리는 사이에 심바가 손으로 짰을 수 있다 (12번)
    if ((await loadSavedWeek(tx, userId, weekStart)) !== null) {
      return { ok: true, created: false, weekStart, reason: "already_exists" };
    }
    const settings = await getSettings(userId, tx);
    // 기억해 둔 일정을 외식·스킵으로 둔다 (B2-32, v2 Q30 B)
    const remembered = await loadRememberedForNewPlan(
      tx,
      userId,
      weekStart,
      settings,
    );
    const pool = await loadRecipePool(tx, userId);
    const generateFrom = async (recipes: typeof pool) =>
      generateWeekPlan({
        weekStart,
        recipes,
        settings,
        fixedMeals: remembered.fixedMeals,
        boundary: await loadWeekBoundary(tx, userId, weekStart),
        seed,
        menuRatings: await getMenuRatingHistory(userId, tx),
        // 고르게 쓰기(규칙 10)는 최근 4주에 덜 나온 메뉴부터 넣는다 (B3-83, ★27)
        recentMenuCounts: await loadRecentMenuCounts(tx, userId, weekStart),
      });

    let generated = await generateFrom(excludeRecipes(pool, wantedExclusions));
    let excludedRecipeIds = wantedExclusions;
    let dislikedNotExcluded: DislikedNotExcluded | null =
      judgment.kind === "failed" ? { reason: "judge_failed" } : null;
    if (!generated.ok && wantedExclusions.length > 0) {
      // 빼고 나니 만들 수 없다: 빼지 않은 풀로 다시 만든다 (194행, 10번)
      dislikedNotExcluded = {
        reason: "too_few_recipes",
        refusal: generated.reason,
        skippedRecipeIds: wantedExclusions,
      };
      excludedRecipeIds = [];
      generated = await generateFrom(pool);
    }
    if (!generated.ok) {
      return { ok: false, weekStart, reason: generated.reason };
    }
    await replaceWeekItems(tx, userId, generated.plan);
    await setDislikedNotExcluded(
      tx,
      userId,
      weekStart,
      dislikedNotExcluded?.reason ?? null,
    );
    await remembered.settle();
    return {
      ok: true,
      created: true,
      weekStart,
      missedDayCount: generated.missedDays.length,
      judged: judgment.kind === "excluded",
      excludedRecipeIds,
      dislikedNotExcluded,
      rememberedApplied: remembered.fixedMeals.length,
      rememberedUnapplied: remembered.unapplied,
    };
  });
}

/** 일요일 초안을 만들 사람 한 명과, 그 사람에게 AI 판정(싫어하는 재료)을 불러도 되는지. */
export type SundayDraftUser = {
  userId: UserId;
  /** AI 켜짐이고 지금 문구 버전의 AI 첫 사용 동의가 있음 (B3-17 2·3번). false면 판정기를 넘기지 않는다. */
  aiJudgeAllowed: boolean;
};

/**
 * 일요일 예약 작업이 초안을 만들 사용자 (B3-17 1번): 승인된 사용자 전원, 만든 순서. 신청자·신청서 전 계정은 빠진다.
 * 사람마다 AI 켜짐(user.ai_enabled)과 AI 첫 사용 동의(data/ai-consent.ts의 확인 지점)를 본다.
 * 둘 다일 때만 AI 판정을 부른다. 아니면 판정 없이 만든다(판정 실패와 같은 처리, 팀 기본값).
 */
export async function findSundayDraftUsers(
  db: Database = getDb(),
): Promise<SundayDraftUser[]> {
  const rows = await db
    .select({ id: authUsers.id, aiEnabled: authUsers.aiEnabled })
    .from(authUsers)
    .where(eq(authUsers.status, "approved"))
    .orderBy(asc(authUsers.createdAt), asc(authUsers.id));
  const users: SundayDraftUser[] = [];
  for (const row of rows) {
    const userId = row.id as UserId;
    users.push({
      userId,
      aiJudgeAllowed: row.aiEnabled && (await hasCurrentAiConsent(userId, db)),
    });
  }
  return users;
}
