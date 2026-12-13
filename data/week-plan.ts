import "server-only";

/**
 * 주간 식단 불러오기, 새로 짜기, 확정 (B-13). 서버 전용이다.
 *
 * - 쓰기 함수 하나가 사용자 동작 하나이고 DB 트랜잭션 하나다 (R7). 전부 저장되거나 전부 저장되지 않는다.
 * - 규칙에 따른 거절은 값으로 돌려준다. 예외는 DB 연결 실패 같은 예상 못 한 오류뿐이다.
 * - 과거 주는 보기 전용이다 (N1). "오늘"은 서버가 구한다 (data/today.ts).
 * - 테스트는 db에 메모리 DB를, overrides에 오늘과 난수 시드를 넘긴다. 앱에서는 둘 다 생략한다.
 * - 첫 인자는 요청의 주인(UserId, 입구 검사가 만든 값)이다. 그 사람의 식단·레시피·평가만 읽고 바꾼다 (v3 B3-09).
 *   설정은 아직 한 줄뿐이라 사용자 조건 없이 읽는다 (B3-11에서 사용자마다로 바꾼다).
 */
import { randomInt } from "node:crypto";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import type { UserId } from "../domain/account.ts";
import { isWeekStart } from "../domain/date.ts";
import { generateWeekPlan } from "../domain/generate-week-plan.ts";
import type { FixedMeal } from "../domain/plan.ts";
import type {
  ConfirmWeekPlanResult,
  RegenerateWeekPlanResult,
} from "../domain/plan-change.ts";
import { weekPeriodOf } from "../domain/week-period.ts";
import {
  buildWeekPlanView,
  type WeekPlanView,
} from "../domain/week-plan-view.ts";
import { getMenuRatingHistory, loadMealRatings } from "./meal-rating.ts";
import { loadRememberedForNewPlan } from "./remembered-meals.ts";
import { getSettings, getSettingsView } from "./settings.ts";
import { getToday } from "./today.ts";
import {
  loadRecipeCarbFat,
  loadRecentMenuCounts,
  loadRecipePool,
  loadSavedWeek,
  loadWeekBoundary,
  lockPlanWrites,
  replaceWeekItems,
  setDislikedNotExcluded,
  setWeekStatus,
} from "./week-store.ts";

/** 테스트에서만 넘기는 값. */
export type WeekPlanOverrides = {
  /** 오늘 (YYYY-MM-DD). 생략하면 서버의 오늘이다. */
  today?: string;
  /** 식단 생성의 난수 시드. 생략하면 매번 새로 뽑는다. */
  seed?: number;
};

/** 난수 시드의 범위 (32비트 부호 없는 정수). */
const SEED_RANGE = 2 ** 32;

/**
 * 한 주를 화면용으로 불러온다. 식단이 없는 주는 오류가 아니라 plan이 null인 결과다 (B-13 8번).
 * weekStart는 월요일이어야 한다 (domain/week-to-show.ts의 resolveWeekToShow가 돌려준 값을 넘긴다).
 * 월요일이 아니면 넘긴 쪽의 실수이므로 오류를 던진다.
 */
export async function getWeekPlanView(
  userId: UserId,
  weekStart: string,
  db: Database = getDb(),
  overrides: Pick<WeekPlanOverrides, "today"> = {},
): Promise<WeekPlanView> {
  if (!isWeekStart(weekStart)) {
    throw new Error(`주의 시작은 월요일 날짜여야 한다: "${weekStart}"`);
  }
  const today = overrides.today ?? (await getToday());

  // 질의 여러 개가 같은 순간의 DB를 보게 한다. 읽는 사이에 다른 요청이 식단을 바꿔도 섞인 결과가 나오지 않는다.
  return db.transaction(
    async (tx) => {
      const saved = await loadSavedWeek(tx, userId, weekStart);
      return buildWeekPlanView({
        weekStart,
        today,
        standard: await getSettings(userId, tx),
        recipes: await loadRecipePool(tx, userId),
        boundary: await loadWeekBoundary(tx, userId, weekStart),
        saved,
        carbFat: {
          standard: await getSettingsView(userId, tx),
          byRecipeId: await loadRecipeCarbFat(tx, userId),
        },
        ratings: saved === null ? [] : await loadMealRatings(tx, saved.planId),
      });
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

/**
 * 새로 짜기. 그 주의 식단을 만들어 초안으로 저장한다. 그 주에 초안이 있으면 새 결과로 바꾼다.
 * - 기존 초안의 외식·스킵 칸은 새 식단에서도 그대로다 (Q8).
 * - 앞 주 일요일과 뒤 주 월요일의 저장된 메뉴를 규칙 2 검사에 넘긴다 (N3).
 * - 과거 주와 확정된 주는 거절한다 (N1, Q6). 레시피가 모자라 만들 수 없으면 그 사유로 거절한다.
 * - options.keepPastDays가 참이면 오늘보다 앞선 날의 칸(먹은 끼니·평가)을 그대로 두고 오늘과 그 뒤만 새로 짠다
 *   (v2 Q61 A: 대화로 예외를 넣은 뒤의 "나머지 새로 짜기", B2-19 13번). 한 주의 규칙에는 그대로 둔 날도 센다.
 *   식단이 없는 주나 미래 주는 그대로 둘 날이 없어 지금과 같다. 화면의 새로 짜기 버튼은 이 옵션을 쓰지 않는다.
 * 거절되면 아무것도 바뀌지 않는다.
 */
export async function regenerateWeekPlan(
  userId: UserId,
  weekStart: unknown,
  db: Database = getDb(),
  overrides: WeekPlanOverrides = {},
  options: { keepPastDays?: boolean } = {},
): Promise<RegenerateWeekPlanResult> {
  if (!isWeekStart(weekStart)) return { ok: false, reason: "invalid_input" };
  const today = overrides.today ?? (await getToday());
  if (weekPeriodOf(weekStart, today) === "past") {
    return { ok: false, reason: "past_week" };
  }
  const seed = overrides.seed ?? randomInt(SEED_RANGE);

  return db.transaction(async (tx) => {
    await lockPlanWrites(tx, userId);
    const saved = await loadSavedWeek(tx, userId, weekStart);
    if (saved?.status === "confirmed") {
      return { ok: false, reason: "confirmed_week" };
    }

    const settings = await getSettings(userId, tx);
    const fixedMeals: FixedMeal[] = [];
    for (const item of saved?.plan.items ?? []) {
      if (item.kind === "eat_out" || item.kind === "skip") {
        fixedMeals.push({ date: item.date, slot: item.slot, kind: item.kind });
      }
    }
    // 그 주를 처음 만들 때는 기억해 둔 일정을 외식·스킵으로 둔다 (B2-32, v2 Q30 B)
    const remembered =
      saved === null
        ? await loadRememberedForNewPlan(tx, userId, weekStart, settings)
        : null;
    fixedMeals.push(...(remembered?.fixedMeals ?? []));
    const keptItems =
      options.keepPastDays === true
        ? (saved?.plan.items ?? []).filter((item) => item.date < today)
        : [];
    const generated = generateWeekPlan({
      weekStart,
      recipes: await loadRecipePool(tx, userId),
      settings,
      fixedMeals,
      boundary: await loadWeekBoundary(tx, userId, weekStart),
      seed,
      // 평가는 우선순위 맨 끝으로 반영한다 (B2-14, v2 Q12·Q53)
      menuRatings: await getMenuRatingHistory(userId, tx),
      keptItems,
      // 고르게 쓰기(규칙 10)는 최근 4주에 덜 나온 메뉴부터 넣는다 (B3-83, ★27)
      recentMenuCounts: await loadRecentMenuCounts(tx, userId, weekStart),
    });
    if (!generated.ok) return generated;

    await replaceWeekItems(tx, userId, generated.plan);
    // 손으로 짠 식단은 일요일 초안이 아니다. "싫어하는 재료를 빼지 못함" 안내를 지운다 (B2-15 9·10번)
    await setDislikedNotExcluded(tx, userId, weekStart, null);
    await remembered?.settle();
    return { ok: true, missedDayCount: generated.missedDays.length };
  });
}

/**
 * 확정. 초안을 확정 상태로 바꾼다. 이미 확정된 주면 그대로 두고 성공으로 답한다.
 * 과거 주와 식단이 없는 주는 거절한다.
 */
export async function confirmWeekPlan(
  userId: UserId,
  weekStart: unknown,
  db: Database = getDb(),
  overrides: Pick<WeekPlanOverrides, "today"> = {},
): Promise<ConfirmWeekPlanResult> {
  if (!isWeekStart(weekStart)) return { ok: false, reason: "invalid_input" };
  const today = overrides.today ?? (await getToday());
  if (weekPeriodOf(weekStart, today) === "past") {
    return { ok: false, reason: "past_week" };
  }

  return db.transaction(async (tx) => {
    await lockPlanWrites(tx, userId);
    const saved = await loadSavedWeek(tx, userId, weekStart);
    if (saved === null) return { ok: false, reason: "no_plan" };
    await setWeekStatus(tx, saved.planId, "confirmed");
    return { ok: true };
  });
}
