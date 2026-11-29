import "server-only";

import { randomInt } from "node:crypto";
/**
 * v2 P1 일요일 초안 예약 작업 (B2-15, domain/sunday-draft.ts). 서버 전용이다.
 *
 * 흐름 (한 번 실행 = 다음 주 초안 하나):
 * 1. 다음 주 식단이 이미 있으면 아무것도 하지 않는다 (v2 Q29, B2-15 3·4·5번).
 * 2. 싫어하는 재료 판정(AI)을 부른다 (v2 Q32). DB 트랜잭션 밖에서 부른다 (AI 호출은 길 수 있다).
 *    판정이 없거나(B2-17 전) 문장이 비어 있으면 빼는 레시피 없이 만든다.
 * 3. 트랜잭션 안에서 다시 "이미 있는가"를 보고(그사이 심바가 손으로 짰을 수 있다), 평가를 반영해(B2-14) 생성하고 초안으로 저장한다.
 *
 * Vercel 예약 실행은 실패해도 다시 부르지 않고, 드물게 두 번 부를 수 있다. 1번 덕분에 두 번 불러도 초안은 하나다.
 * 실패하면 다음 주는 "식단 없음"으로 남고 심바가 새로 짜기로 만들 수 있다 (B2-15 8번).
 */
import { eq } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { ingredients, recipeIngredients } from "../db/schema.ts";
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
import { getMenuRatingHistory } from "./meal-rating.ts";
import { loadRememberedForNewPlan } from "./remembered-meals.ts";
import { getSettings, getSettingsView } from "./settings.ts";
import { getToday } from "./today.ts";
import {
  loadRecipePool,
  loadSavedWeek,
  loadWeekBoundary,
  lockPlanWrites,
  replaceWeekItems,
} from "./week-store.ts";

/**
 * 판정이 실패했을 때(judge가 ok: false) 어떻게 할지. **리더십 결정 대기** (B2-15 보고).
 * - proceed_without_exclusion: 빼지 않고 만든다 (초안은 생기지만 싫어하는 재료가 든 레시피가 들어갈 수 있다)
 * - skip_draft: 만들지 않는다 (다음 주는 "식단 없음", 심바가 손으로 짠다)
 */
export type WhenJudgeFails = "proceed_without_exclusion" | "skip_draft";

export type SundayDraftDeps = {
  /** 싫어하는 재료 판정. 생략하면 판정하지 않는다 (B2-17 전). */
  judgeDisliked?: DislikedRecipeJudge;
  whenJudgeFails: WhenJudgeFails;
};

/** 테스트에서만 넘기는 값. */
export type SundayDraftOverrides = {
  today?: string;
  seed?: number;
};

export type SundayDraftResult =
  | {
      ok: true;
      created: true;
      weekStart: string;
      missedDayCount: number;
      /** 판정을 했는가. false면 빼는 레시피 없이 만들었다. */
      judged: boolean;
      excludedRecipeIds: readonly number[];
      /** 외식·스킵으로 반영한 기억해 둔 일정의 수 (B2-32). */
      rememberedApplied: number;
      /** 치팅 칸이라 반영하지 못한 기억 (B2-32 3번). 기억에는 이유가 달려 남는다. */
      rememberedUnapplied: readonly MealRef[];
    }
  | {
      ok: true;
      created: false;
      weekStart: string;
      /** already_exists: 이미 식단이 있다 (Q29). judge_failed: 판정이 실패했고 skip_draft였다. */
      reason: "already_exists" | "judge_failed";
    }
  | { ok: false; weekStart: string; reason: GenerateRefusal };

const SEED_RANGE = 2 ** 32;

async function loadJudgeRecipes(tx: Database): Promise<DislikedJudgeRecipe[]> {
  const pool = (await loadRecipePool(tx)).filter((recipe) => recipe.isActive);
  const lines = await tx
    .select({ recipeId: recipeIngredients.recipeId, name: ingredients.name })
    .from(recipeIngredients)
    .innerJoin(ingredients, eq(ingredients.id, recipeIngredients.ingredientId));
  return pool.map((recipe) => ({
    id: recipe.id,
    name: recipe.name,
    slot: recipe.slot,
    ingredientNames: lines
      .filter((line) => line.recipeId === recipe.id)
      .map((line) => line.name),
  }));
}

type Judgment =
  | { kind: "none" }
  | { kind: "excluded"; ids: readonly number[] }
  | { kind: "failed" };

async function judge(db: Database, deps: SundayDraftDeps): Promise<Judgment> {
  if (deps.judgeDisliked === undefined) return { kind: "none" };
  const { dislikedIngredients } = await getSettingsView(db);
  if (dislikedIngredients.trim() === "") return { kind: "none" };
  try {
    const result = await deps.judgeDisliked({
      dislikedText: dislikedIngredients,
      recipes: await loadJudgeRecipes(db),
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
  deps: SundayDraftDeps,
  db: Database = getDb(),
  overrides: SundayDraftOverrides = {},
): Promise<SundayDraftResult> {
  const today = overrides.today ?? (await getToday());
  const weekStart = sundayDraftWeekOf(today);

  if ((await loadSavedWeek(db, weekStart)) !== null) {
    return { ok: true, created: false, weekStart, reason: "already_exists" };
  }

  const judgment = await judge(db, deps);
  if (judgment.kind === "failed" && deps.whenJudgeFails === "skip_draft") {
    return { ok: true, created: false, weekStart, reason: "judge_failed" };
  }
  const excludedRecipeIds = judgment.kind === "excluded" ? judgment.ids : [];
  const seed = overrides.seed ?? randomInt(SEED_RANGE);

  return db.transaction(async (tx): Promise<SundayDraftResult> => {
    await lockPlanWrites(tx);
    // 판정을 기다리는 사이에 심바가 손으로 짰을 수 있다
    if ((await loadSavedWeek(tx, weekStart)) !== null) {
      return { ok: true, created: false, weekStart, reason: "already_exists" };
    }
    const settings = await getSettings(tx);
    // 기억해 둔 일정을 외식·스킵으로 둔다 (B2-32, v2 Q30 B)
    const remembered = await loadRememberedForNewPlan(tx, weekStart, settings);
    const generated = generateWeekPlan({
      weekStart,
      recipes: excludeRecipes(await loadRecipePool(tx), excludedRecipeIds),
      settings,
      fixedMeals: remembered.fixedMeals,
      boundary: await loadWeekBoundary(tx, weekStart),
      seed,
      menuRatings: await getMenuRatingHistory(tx),
    });
    if (!generated.ok) {
      return { ok: false, weekStart, reason: generated.reason };
    }
    await replaceWeekItems(tx, generated.plan);
    await remembered.settle();
    return {
      ok: true,
      created: true,
      weekStart,
      missedDayCount: generated.missedDays.length,
      judged: judgment.kind === "excluded",
      excludedRecipeIds,
      rememberedApplied: remembered.fixedMeals.length,
      rememberedUnapplied: remembered.unapplied,
    };
  });
}
