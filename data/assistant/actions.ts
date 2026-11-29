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
import {
  type AssistantAction,
  type AssistantActionOutcome,
  diffWeekSnapshots,
  type WeekChange,
  weekStartOfAction,
} from "../../domain/assistant-action.ts";
import { isWeekStart } from "../../domain/date.ts";
import { releaseMealOut, saveMealOut, saveMealSwap } from "../meal-change.ts";
import { clearMealRating, saveMealRating } from "../meal-rating.ts";
import {
  getShoppingListViewForApp,
  saveShoppingCheck,
} from "../shopping-list.ts";
import { confirmWeekPlan, regenerateWeekPlan } from "../week-plan.ts";
import { lockPlanWrites } from "../week-store.ts";
import { loadWeekSnapshot } from "./week-snapshot.ts";

/** 난수 시드의 범위 (data/week-plan.ts와 같은 32비트 부호 없는 정수). */
const SEED_RANGE = 2 ** 32;

/** 새로 짜기 줄에 실을 시드. 미리 보기와 적용이 같은 시드를 써야 같은 메뉴가 나온다 (B2-18 5번). */
export function newRegenerateSeed(): number {
  return randomInt(SEED_RANGE);
}

export type RunActionOptions = {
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
  weekStart: string,
  ingredientId: number,
  today: string,
): Promise<boolean | null> {
  const view = await getShoppingListViewForApp(weekStart, tx, { today });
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
  const at = { today: options.today };
  switch (action.type) {
    case "mark_meal_out": {
      if (action.kind === null && options.mode === "apply") {
        return { ok: false, reason: "out_kind_not_chosen" };
      }
      const kind = action.kind ?? "eat_out";
      return saveMealOut(
        { date: action.date, slot: action.slot, kind },
        tx,
        at,
      );
    }
    case "swap_meal":
      return saveMealSwap(
        { date: action.date, slot: action.slot, recipeId: action.recipeId },
        tx,
        at,
      );
    case "release_meal_out":
      return releaseMealOut({ date: action.date, slot: action.slot }, tx, at);
    case "regenerate_week":
      return regenerateWeekPlan(action.weekStart, tx, {
        today: options.today,
        seed: action.seed,
      });
    case "confirm_week":
      return confirmWeekPlan(action.weekStart, tx, at);
    case "set_shopping_check": {
      const input = {
        weekStart: action.weekStart,
        ingredientId: action.ingredientId,
        haveAtHome: action.haveAtHome,
      };
      if (isWeekStart(action.weekStart)) {
        const onList = await isOnShoppingList(
          tx,
          action.weekStart,
          action.ingredientId,
          options.today,
        );
        if (onList === false) {
          return { ok: false, reason: "not_on_shopping_list" };
        }
      }
      return saveShoppingCheck(input, tx, at);
    }
    case "rate_meal":
      if (action.rating === null) {
        return clearMealRating(
          { date: action.date, slot: action.slot },
          tx,
          at,
        );
      }
      return saveMealRating(
        { date: action.date, slot: action.slot, rating: action.rating },
        tx,
        at,
      );
  }
}

/** 할 일 한 줄을 미리 돌려 본 결과. 거절된 줄은 change가 null이다. */
export type AssistantActionPreview = {
  action: AssistantAction;
  outcome: AssistantActionOutcome;
  /** 이 줄 때문에 바뀐 주들 (이 줄 바로 앞 상태와 비교). 바뀐 것이 없으면 빈 배열. */
  change: readonly WeekChange[] | null;
};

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
  actions: readonly AssistantAction[],
  options: { today: string },
  db: Database = getDb(),
): Promise<AssistantActionPreview[]> {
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
      await lockPlanWrites(tx);
      const snapshotAll = () =>
        Promise.all(
          weekStarts.map((weekStart) => loadWeekSnapshot(tx, weekStart)),
        );
      let before = await snapshotAll();
      const previews: AssistantActionPreview[] = [];
      for (const action of actions) {
        const outcome = await runAssistantAction(tx, action, {
          today: options.today,
          mode: "preview",
        });
        if (!outcome.ok) {
          previews.push({ action, outcome, change: null });
          continue;
        }
        const after = await snapshotAll();
        const change = before
          .map((snapshot, index) =>
            diffWeekSnapshots(snapshot, after[index] ?? snapshot),
          )
          .filter((week) => week !== null);
        previews.push({ action, outcome, change });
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
