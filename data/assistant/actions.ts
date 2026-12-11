import "server-only";

/**
 * T1 할 일 줄을 기존 data/ 함수로 돌리고, 저장하지 않고 미리 돌려 보기 (B2-18, docs/api-v2.md 10.6). 서버 전용이다.
 *
 * - runAssistantAction: 할 일 한 줄 = 기존 쓰기 함수 하나 (saveMealOut, saveMealSwap, releaseMealOut, regenerateWeekPlan,
 *   confirmWeekPlan, saveShoppingCheck, saveMealRating·clearMealRating). 식단을 저장하는 길은 이 함수들뿐이다 (2번).
 *   B2-21의 적용도 이 함수를 같은 트랜잭션 안에서 줄마다 부른다.
 * - previewAssistantActions: 줄들을 차례로 **트랜잭션 하나 안에서 실제로 돌린 뒤 되돌린다**(rollback). 그래서 거절 사유와
 *   바뀐 결과가 적용할 때와 같은 함수에서 나오고, DB에는 아무것도 남지 않는다 (3번).
 *   줄마다 앞뒤 상태(주 스냅숏)를 읽어 바뀌는 칸·하루 합계·장보기 변화를 낸다. 앞 줄이 거절되면 그 줄은 아무것도 바꾸지 않은
 *   것이고 다음 줄은 그 상태에서 돈다.
 * - 기존 함수는 안에서 트랜잭션을 연다. 바깥 트랜잭션 안에서 부르면 Drizzle이 savepoint로 바꾼다 (설치된 drizzle-orm 0.45.4의
 *   PgliteTransaction·NodePgTransaction.transaction). 식단 쓰기 잠금(pg_advisory_xact_lock)은 같은 연결에서 다시 잡아도 된다.
 */
import { randomInt } from "node:crypto";
import { getDb } from "../../db/client.ts";
import type { Database } from "../../db/database.ts";
import type { UserId } from "../../domain/account.ts";
import {
  type AssistantAction,
  type AssistantActionOutcome,
  type AssistantActionPreview,
  type AssistantActionRequest,
  basisPartOf,
  diffWeekSnapshots,
  isRecipeTrashAction,
  isSettingsAction,
  type RecipeTrashAction,
  type WeekAction,
  weekStartOfAction,
} from "../../domain/assistant-action.ts";
import {
  type BodyAction,
  isBodyAction,
} from "../../domain/assistant-body-action.ts";
import {
  type IngredientChatAction,
  isIngredientChatAction,
} from "../../domain/assistant-ingredient-action.ts";
import type { SettingsAction } from "../../domain/assistant-settings-action.ts";
import {
  diffFields,
  normalizeEntityName,
} from "../../domain/assistant-settings-action.ts";
import { isDateString, isWeekStart, weekStartOf } from "../../domain/date.ts";
import type { Slot } from "../../domain/recipe.ts";
import { placeLeftover } from "../leftover.ts";
import { releaseMealOut, saveMealOut, saveMealSwap } from "../meal-change.ts";
import { clearMealRating, saveMealRating } from "../meal-rating.ts";
import { rememberMealOut } from "../remembered-meals.ts";
import {
  getShoppingListViewForApp,
  saveShoppingCheck,
} from "../shopping-list.ts";
import {
  confirmWeekPlan,
  getWeekPlanView,
  regenerateWeekPlan,
} from "../week-plan.ts";
import { loadSavedWeek, lockPlanWrites } from "../week-store.ts";
import {
  isBodyRequest,
  loadBodyState,
  resolveBodyRequest,
  runBodyAction,
} from "./body-actions.ts";
import {
  loadIngredientChatState,
  resolveNewIngredient,
  resolveNewIngredientDependent,
  runIngredientChatAction,
} from "./ingredient-actions.ts";
import {
  isSettingsRequest,
  loadSettingsState,
  resolveSettingsRequest,
  runSettingsAction,
} from "./settings-actions.ts";
import {
  loadTrashState,
  resolveHideRequest,
  runTrashAction,
} from "./trash-actions.ts";
import { loadWeekSnapshot } from "./week-snapshot.ts";

/** 난수 시드의 범위 (data/week-plan.ts와 같은 32비트 부호 없는 정수). */
const SEED_RANGE = 2 ** 32;

/** 새로 짜기 줄에 실을 시드. 미리 보기와 적용이 같은 시드를 써야 같은 메뉴가 나온다 (B2-18 5번). */
export function newRegenerateSeed(): number {
  return randomInt(SEED_RANGE);
}

export type RunActionOptions = {
  /** 요청의 주인 (v3 B3-09). 식단·장보기·평가·기억 줄은 이 사람의 데이터에만 돈다. */
  userId: UserId;
  /** 앱용 API의 오늘 (getTodayForApi). */
  today: string;
  /**
   * preview: 미리 보기. 외식·스킵을 고르지 않은 줄(kind null)은 외식으로 계산한다.
   * apply: 적용. 고르지 않은 줄은 out_kind_not_chosen으로 거절한다 (v2 Q43 B).
   */
  mode: "preview" | "apply";
};

/** 그 주의 장보기 목록에 그 품목이 있는가. 확정된 목록이 없으면 null(판단은 saveShoppingCheck에 맡긴다). */
async function isOnShoppingList(
  tx: Database,
  userId: UserId,
  weekStart: string,
  ingredientId: number,
  today: string,
): Promise<boolean | null> {
  const view = await getShoppingListViewForApp(userId, weekStart, tx, {
    today,
  });
  if (view.list === null) return null;
  return view.list.categories.some((group) =>
    group.items.some((item) => item.ingredientId === ingredientId),
  );
}

/**
 * 할 일 한 줄을 기존 쓰기 함수로 돌린다. tx는 바깥 트랜잭션이다 (미리 보기면 끝에 되돌리고, 적용이면 커밋한다).
 * 결과는 그 함수의 결과 그대로다. 거절은 값으로 오고, 예상 못 한 오류는 예외다.
 */
export async function runAssistantAction(
  tx: Database,
  action: AssistantAction,
  options: RunActionOptions,
): Promise<AssistantActionOutcome> {
  if (isSettingsAction(action)) {
    return runSettingsAction(tx, options.userId, action);
  }
  if (isRecipeTrashAction(action)) {
    return runTrashAction(tx, options.userId, action);
  }
  if (isBodyAction(action)) {
    return runBodyAction(tx, options.userId, action, options.today);
  }
  if (isIngredientChatAction(action)) {
    return runIngredientChatAction(tx, options.userId, action);
  }
  const at = { today: options.today };
  const { userId } = options;
  switch (action.type) {
    case "mark_meal_out": {
      if (action.kind === null && options.mode === "apply") {
        return { ok: false, reason: "out_kind_not_chosen" };
      }
      const kind = action.kind ?? "eat_out";
      return saveMealOut(
        userId,
        { date: action.date, slot: action.slot, kind },
        tx,
        at,
      );
    }
    case "swap_meal":
      return saveMealSwap(
        userId,
        { date: action.date, slot: action.slot, recipeId: action.recipeId },
        tx,
        at,
      );
    case "release_meal_out":
      return releaseMealOut(
        userId,
        { date: action.date, slot: action.slot },
        tx,
        at,
      );
    case "regenerate_week":
      return regenerateWeekPlan(
        userId,
        action.weekStart,
        tx,
        { today: options.today, seed: action.seed },
        { keepPastDays: action.keepPastDays },
      );
    case "confirm_week":
      return confirmWeekPlan(userId, action.weekStart, tx, at);
    case "set_shopping_check": {
      const input = {
        weekStart: action.weekStart,
        ingredientId: action.ingredientId,
        haveAtHome: action.haveAtHome,
      };
      if (isWeekStart(action.weekStart)) {
        const onList = await isOnShoppingList(
          tx,
          userId,
          action.weekStart,
          action.ingredientId,
          options.today,
        );
        if (onList === false) {
          return { ok: false, reason: "not_on_shopping_list" };
        }
      }
      return saveShoppingCheck(userId, input, tx, at);
    }
    case "remember_meal_out": {
      if (action.kind === null && options.mode === "apply") {
        return { ok: false, reason: "out_kind_not_chosen" };
      }
      return rememberMealOut(
        userId,
        {
          date: action.date,
          slot: action.slot,
          kind: action.kind ?? "eat_out",
        },
        tx,
        at,
      );
    }
    case "place_leftover":
      return placeLeftover(
        userId,
        {
          date: action.date,
          slot: action.slot,
          targetDate: action.targetDate,
          targetSlot: action.targetSlot,
        },
        tx,
        at,
      );
    case "rate_meal":
      if (action.rating === null) {
        return clearMealRating(
          userId,
          { date: action.date, slot: action.slot },
          tx,
          at,
        );
      }
      return saveMealRating(
        userId,
        { date: action.date, slot: action.slot, rating: action.rating },
        tx,
        at,
      );
  }
}

type Resolved =
  | { ok: true; action: AssistantAction }
  | { ok: false; outcome: Extract<AssistantActionOutcome, { ok: false }> };

/** "다른 걸로" 교체: 그 칸의 첫 교체 후보 (화면의 교체 시트 맨 위와 같다). */
async function resolveAnySwap(
  tx: Database,
  userId: UserId,
  target: { date: string; slot: Slot },
  today: string,
): Promise<Resolved> {
  if (!isDateString(target.date)) {
    return { ok: false, outcome: { ok: false, reason: "invalid_input" } };
  }
  const view = await getWeekPlanView(userId, weekStartOf(target.date), tx, {
    today,
  });
  if (view.period === "past") {
    return { ok: false, outcome: { ok: false, reason: "past_week" } };
  }
  const meal = view.plan?.days
    .flatMap((day) => day.meals)
    .find((other) => other.date === target.date && other.slot === target.slot);
  if (meal === undefined) {
    return { ok: false, outcome: { ok: false, reason: "no_plan" } };
  }
  if (meal.kind === "cheat") {
    return { ok: false, outcome: { ok: false, reason: "cheat_cell" } };
  }
  if (meal.kind !== "recipe") {
    return { ok: false, outcome: { ok: false, reason: "not_recipe_cell" } };
  }
  const first = meal.swapCandidates[0];
  if (first === undefined) {
    return { ok: false, outcome: { ok: false, reason: "no_candidates" } };
  }
  return {
    ok: true,
    action: {
      type: "swap_meal",
      date: target.date,
      slot: meal.slot,
      recipeId: first.recipe.id,
    },
  };
}

/**
 * 하려는 일을 지금 상태(tx)로 할 일 한 줄로 정한다 (domain/assistant-action.ts의 AssistantActionRequest).
 * B2-21의 적용은 정해진 할 일만 받으므로 이 단계를 거치지 않는다.
 */
async function resolveRequest(
  tx: Database,
  userId: UserId,
  request: AssistantActionRequest,
  today: string,
  createdIngredients: ReadonlyMap<string, string>,
): Promise<Resolved> {
  if (request.type === "new_ingredient") {
    return resolveNewIngredient(tx, userId, request);
  }
  // 같은 목록에서 만든 새 재료를 가리키는 상시 재고·검색어는 이름으로 가리키는 기대는 줄 (B3-64)
  if (
    request.type === "set_staple_by_name" ||
    request.type === "update_ingredient"
  ) {
    const dependent = resolveNewIngredientDependent(
      request,
      createdIngredients,
    );
    if (dependent !== null) return dependent;
  }
  if (isSettingsRequest(request)) {
    return resolveSettingsRequest(tx, userId, request);
  }
  if (request.type === "hide_recipe_by_name") {
    return resolveHideRequest(tx, userId, request);
  }
  if (isBodyRequest(request)) {
    return resolveBodyRequest(tx, userId, request, today);
  }
  if (request.type === "swap_meal") {
    if (request.recipeId !== null) {
      return { ok: true, action: { ...request, recipeId: request.recipeId } };
    }
    return resolveAnySwap(tx, userId, request, today);
  }
  if (request.type === "mark_meal_out" && isDateString(request.date)) {
    const weekStart = weekStartOf(request.date);
    if (
      weekStart > weekStartOf(today) &&
      (await loadSavedWeek(tx, userId, weekStart)) === null
    ) {
      // 식단이 아직 없는 뒤 주: 기억해 두기 (v2 Q30 B). 4주 뒤의 주보다 뒤면 rememberMealOut이 too_far_ahead로 거절한다 (B-7)
      return { ok: true, action: { ...request, type: "remember_meal_out" } };
    }
  }
  return { ok: true, action: request };
}

/** 주가 없고 지금 값으로 비교하는 줄: 설정·레시피(B2-29), 휴지통 숨기기(B3-33), 몸 정보(B3-44), 새 재료(B3-64). */
export function isStateAction(
  action: AssistantAction,
): action is
  | SettingsAction
  | RecipeTrashAction
  | BodyAction
  | IngredientChatAction {
  return (
    isSettingsAction(action) ||
    isRecipeTrashAction(action) ||
    isBodyAction(action) ||
    isIngredientChatAction(action)
  );
}

/** 그 줄이 건드리는 지금 값. today는 몸 정보 저장 줄이 그날 몸무게 기록을 볼 때 쓴다. */
export async function loadStateOf(
  tx: Database,
  userId: UserId,
  action:
    | SettingsAction
    | RecipeTrashAction
    | BodyAction
    | IngredientChatAction,
  today: string,
) {
  if (isBodyAction(action)) return loadBodyState(tx, userId, action, today);
  if (isIngredientChatAction(action)) {
    return loadIngredientChatState(tx, userId, action);
  }
  return isRecipeTrashAction(action)
    ? loadTrashState(tx, userId, action)
    : loadSettingsState(tx, userId, action);
}

/** 식단 줄인가 (주가 있다). */
export function isWeekAction(action: AssistantAction): action is WeekAction {
  return !isStateAction(action);
}

/** 미리 보기를 마치고 트랜잭션을 되돌리기 위해 던지는 값. 바깥으로 나가지 않는다. */
class PreviewRollback extends Error {
  readonly previews: AssistantActionPreview[];
  constructor(previews: AssistantActionPreview[]) {
    super("미리 보기를 되돌린다");
    this.previews = previews;
  }
}

/**
 * 할 일 줄들을 차례로 돌려 보고 되돌린다. DB에는 아무것도 남지 않는다 (B2-18 3번, v2-Q8).
 * 결과는 줄마다 하나이고 순서가 같다. 앞 줄이 성공하면 뒤 줄은 그 결과 위에서 돈다 (확인 화면의 목록을 위에서부터 적용한 것과 같다).
 * 줄의 날짜·주가 틀린 모양이어도 예외가 아니라 그 함수의 invalid_input 거절이다.
 */
export async function previewAssistantActions(
  actions: readonly AssistantActionRequest[],
  options: { today: string; userId: UserId },
  db: Database = getDb(),
): Promise<AssistantActionPreview[]> {
  const { userId } = options;
  const weekStarts = [
    ...new Set(
      actions
        .map((action) => {
          try {
            return weekStartOfAction(action);
          } catch {
            return null;
          }
        })
        .filter((weekStart) => weekStart !== null && isWeekStart(weekStart)),
    ),
  ] as string[];

  try {
    await db.transaction(async (tx) => {
      // 적용과 같은 순서로 식단 쓰기를 한 줄로 세운다. 미리 보는 사이 다른 쓰기가 끼어들지 않는다.
      await lockPlanWrites(tx, userId);
      const snapshotAll = () =>
        Promise.all(
          weekStarts.map((weekStart) =>
            loadWeekSnapshot(tx, userId, weekStart),
          ),
        );
      let before = await snapshotAll();
      const previews: AssistantActionPreview[] = [];
      // 이 목록에서 앞서 만든 새 재료 (공백·대소문자를 뗀 이름 → 만든 이름, B3-64)
      const createdIngredients = new Map<string, string>();
      for (const request of actions) {
        const resolved = await resolveRequest(
          tx,
          userId,
          request,
          options.today,
          createdIngredients,
        );
        if (!resolved.ok) {
          previews.push({
            action: request,
            outcome: resolved.outcome,
            change: null,
            basis: null,
            fields: null,
          });
          continue;
        }
        const { action } = resolved;
        const stateBefore = isStateAction(action)
          ? await loadStateOf(tx, userId, action, options.today)
          : null;
        const outcome = await runAssistantAction(tx, action, {
          userId,
          today: options.today,
          mode: "preview",
        });
        if (!outcome.ok) {
          previews.push({
            action,
            outcome,
            change: null,
            basis: null,
            fields: null,
          });
          continue;
        }
        if (action.type === "create_ingredient") {
          createdIngredients.set(normalizeEntityName(action.name), action.name);
        }
        const after = await snapshotAll();
        const change = before
          .map((snapshot, index) =>
            diffWeekSnapshots(snapshot, after[index] ?? snapshot),
          )
          .filter((week) => week !== null);
        if (isStateAction(action)) {
          const stateAfter = await loadStateOf(
            tx,
            userId,
            action,
            options.today,
          );
          previews.push({
            action,
            outcome,
            change,
            basis: {
              before: JSON.stringify(stateBefore),
              after: JSON.stringify(stateAfter),
            },
            fields: diffFields(stateBefore ?? {}, stateAfter),
          });
          before = after;
          continue;
        }
        if (!isWeekAction(action)) throw new Error("식단 줄이어야 한다");
        const index = weekStarts.indexOf(weekStartOfAction(action) ?? "");
        const weekBefore = before[index];
        const weekAfter = after[index];
        if (weekBefore === undefined || weekAfter === undefined) {
          throw new Error(`미리 본 주가 아니다: ${weekStartOfAction(action)}`);
        }
        previews.push({
          action,
          outcome,
          change,
          basis: {
            before: basisPartOf(action, weekBefore),
            after: basisPartOf(action, weekAfter),
          },
          fields: null,
        });
        before = after;
      }
      throw new PreviewRollback(previews);
    });
  } catch (error) {
    if (error instanceof PreviewRollback) return error.previews;
    throw error;
  }
  throw new Error("미리 보기 트랜잭션이 되돌려지지 않았다");
}
