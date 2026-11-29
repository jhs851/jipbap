/**
 * T1 대화 입력의 "할 일" 한 줄과 "적용하면 무엇이 바뀌는지" (B2-18, docs/api-v2.md 10.6).
 *
 * - 할 일(AssistantAction)은 기존 data/ 쓰기 함수 하나의 입력이다. 줄을 저장하는 길은 그 함수뿐이다 (B2-18 2번).
 * - AI 도구는 할 일을 저장하지 않고 미리 돌려 본 결과(바뀌는 칸, 하루 합계, 장보기 변화)만 계산한다 (3번, v2-Q8).
 *   미리 돌려 보기는 data/assistant/actions.ts가 하고, 앞뒤 상태의 차이는 이 파일의 diffWeekSnapshots가 낸다.
 * - 이 티켓은 매주 동작 7개만 연다. 설정·레시피는 B2-29, 읽기 도구는 B2-30, 기억해 둔 일정은 B2-31이다.
 * 순수한 값과 함수만 둔다 (앱이 import type 한다).
 */

import { weekStartOf } from "./date.ts";
import type { DayVerdict } from "./day-verdict.ts";
import type { IngredientUnit } from "./ingredient.ts";
import type {
  ClearMealRatingResult,
  MealRating,
  SaveMealRatingResult,
} from "./meal-rating.ts";
import type { PlanItemKind, PlanStatus } from "./plan.ts";
import type {
  ConfirmWeekPlanResult,
  RegenerateWeekPlanResult,
  ReleaseMealOutResult,
  SaveMealOutResult,
  SaveMealSwapResult,
} from "./plan-change.ts";
import type { Slot } from "./recipe.ts";
import type { SaveShoppingCheckResult } from "./shopping-check.ts";
import type { MealRecipeView } from "./week-plan-view.ts";

/**
 * 할 일 한 줄. 칸 하나 또는 주 하나에 대한 기존 동작 하나다.
 * - mark_meal_out: saveMealOut. kind가 null이면 외식인지 스킵인지 문장에 없어 확인 화면에서 고른다 (v2 Q43 B).
 *   미리 보기는 외식으로 계산한다 (외식과 스킵은 칸·합계·장보기에 같은 변화다). 고르지 않은 채 적용하면 거절된다.
 * - swap_meal: saveMealSwap. recipeId는 그 칸의 교체 후보여야 한다.
 * - release_meal_out: releaseMealOut. 넣을 메뉴는 함수가 정한다 (같은 상태면 늘 같은 메뉴).
 * - regenerate_week: regenerateWeekPlan. seed는 미리 보기 때 정해 줄에 싣는다. 같은 상태에서 같은 seed로 적용하면
 *   미리 보기에서 보인 메뉴가 칸마다 그대로 저장된다 (B2-18 5번). keepPastDays면 오늘보다 앞선 날은 그대로다 (v2 Q61 A).
 * - confirm_week: confirmWeekPlan.
 * - set_shopping_check: saveShoppingCheck. 그 주 장보기 목록에 있는 품목만 받는다.
 * - rate_meal: saveMealRating. rating이 null이면 clearMealRating(지우기).
 */
export type AssistantAction =
  | {
      type: "mark_meal_out";
      date: string;
      slot: Slot;
      kind: "eat_out" | "skip" | null;
    }
  | { type: "swap_meal"; date: string; slot: Slot; recipeId: number }
  | { type: "release_meal_out"; date: string; slot: Slot }
  | {
      type: "regenerate_week";
      weekStart: string;
      seed: number;
      /** 오늘보다 앞선 날을 그대로 둔다 (v2 Q61 A). 대화 예외 뒤 붙는 새로 짜기 줄만 참이다. */
      keepPastDays: boolean;
    }
  | { type: "confirm_week"; weekStart: string }
  | {
      type: "set_shopping_check";
      weekStart: string;
      ingredientId: number;
      haveAtHome: boolean;
    }
  | { type: "rate_meal"; date: string; slot: Slot; rating: MealRating | null };

export type AssistantActionType = AssistantAction["type"];

/**
 * 할 일 단계에서 더해진 거절 (기존 함수의 거절 사유에 없는 것만).
 * - out_kind_not_chosen: 외식·스킵을 고르지 않은 줄(kind null)을 적용하려 함 (v2 Q43 B).
 * - not_on_shopping_list: 그 주 장보기 목록에 없는 품목을 체크하려 함 (B2-20 3번).
 */
export type AssistantActionRefusal =
  | "out_kind_not_chosen"
  | "not_on_shopping_list";

/** 할 일 한 줄을 돌린 결과. 기존 함수의 결과 그대로이고, 위 거절 두 개만 더해졌다. */
export type AssistantActionOutcome =
  | SaveMealOutResult
  | SaveMealSwapResult
  | ReleaseMealOutResult
  | RegenerateWeekPlanResult
  | ConfirmWeekPlanResult
  | SaveShoppingCheckResult
  | SaveMealRatingResult
  | ClearMealRatingResult
  | { ok: false; reason: AssistantActionRefusal };

/** 할 일이 건드리는 주 (그 주의 월요일). */
export function weekStartOfAction(action: AssistantAction): string {
  switch (action.type) {
    case "regenerate_week":
    case "confirm_week":
    case "set_shopping_check":
      return action.weekStart;
    default:
      return weekStartOf(action.date);
  }
}

// ── 한 주의 상태와 그 차이 ─────────────────────────────────────────────

/** 칸 하나의 상태. 레시피 칸이면 레시피가 있다. */
export type CellState = {
  date: string;
  slot: Slot;
  kind: PlanItemKind;
  recipe: MealRecipeView | null;
};

/** 장보기 필요량 하나 (일반 품목만. 상시 재고는 수량이 없어 빠진다). */
export type ShoppingNeed = {
  ingredientId: number;
  name: string;
  unit: IngredientUnit;
  amount: number;
};

/**
 * 비교를 위해 읽어 둔 한 주의 상태. 식단이 없으면 status가 null이고 칸·날이 비어 있다.
 * needs는 그 식단을 확정했다고 치고 합산한 필요량이다: 초안인 주도 "확정하면 장보기가 어떻게 바뀌는지"를 보여 준다.
 */
export type WeekSnapshot = {
  weekStart: string;
  status: PlanStatus | null;
  cells: readonly CellState[];
  days: readonly { date: string; verdict: DayVerdict }[];
  needs: readonly ShoppingNeed[];
  /** 그 주에 "집에 있음"으로 체크된 재료. */
  checked: readonly { ingredientId: number; name: string }[];
  /** 칸의 지금 레시피에 붙은 평가 (화면에 보이는 평가). */
  ratings: readonly { date: string; slot: Slot; rating: MealRating }[];
};

export type CellChange = {
  date: string;
  slot: Slot;
  /** 식단이 없던 주면 null. */
  before: CellState | null;
  after: CellState | null;
};

/** 바뀐 칸이 있는 날의 합계와 판정. */
export type DayChange = {
  date: string;
  before: DayVerdict | null;
  after: DayVerdict | null;
};

/** 장보기 필요량의 변화. before·after가 null이면 목록에 없음(빠짐·새로 생김). */
export type ShoppingChange = {
  ingredientId: number;
  name: string;
  unit: IngredientUnit;
  before: number | null;
  after: number | null;
};

export type WeekChange = {
  weekStart: string;
  /** 상태가 바뀌었을 때만 (식단 없음 → 초안, 초안 → 확정). */
  status: { before: PlanStatus | null; after: PlanStatus | null } | null;
  cells: readonly CellChange[];
  days: readonly DayChange[];
  shopping: readonly ShoppingChange[];
  checks: readonly {
    ingredientId: number;
    name: string;
    before: boolean;
    after: boolean;
  }[];
  ratings: readonly {
    date: string;
    slot: Slot;
    before: MealRating | null;
    after: MealRating | null;
  }[];
};

function sameCell(a: CellState | null, b: CellState | null): boolean {
  return (
    a?.kind === b?.kind && (a?.recipe?.id ?? null) === (b?.recipe?.id ?? null)
  );
}

const cellKey = (cell: { date: string; slot: Slot }) =>
  `${cell.date} ${cell.slot}`;

function diffCells(before: WeekSnapshot, after: WeekSnapshot): CellChange[] {
  const beforeByKey = new Map(
    before.cells.map((cell) => [cellKey(cell), cell]),
  );
  const afterByKey = new Map(after.cells.map((cell) => [cellKey(cell), cell]));
  const keys = [...new Set([...beforeByKey.keys(), ...afterByKey.keys()])];
  // 칸의 순서: 날짜순, 같은 날은 점심·간식·저녁 (스냅숏의 칸 순서를 따른다)
  const order = [...after.cells, ...before.cells].map(cellKey);
  keys.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const changes: CellChange[] = [];
  for (const key of keys) {
    const was = beforeByKey.get(key) ?? null;
    const now = afterByKey.get(key) ?? null;
    if (sameCell(was, now)) continue;
    const ref = (now ?? was) as CellState;
    changes.push({ date: ref.date, slot: ref.slot, before: was, after: now });
  }
  return changes;
}

function diffDays(
  before: WeekSnapshot,
  after: WeekSnapshot,
  cells: readonly CellChange[],
): DayChange[] {
  const dates = [...new Set(cells.map((cell) => cell.date))];
  const verdictOn = (snapshot: WeekSnapshot, date: string) =>
    snapshot.days.find((day) => day.date === date)?.verdict ?? null;
  // 칸이 바뀐 날은 합계가 같아도 넣는다 (확인 화면이 그 날의 합계를 함께 보인다)
  return dates.map((date) => ({
    date,
    before: verdictOn(before, date),
    after: verdictOn(after, date),
  }));
}

function diffNeeds(
  before: WeekSnapshot,
  after: WeekSnapshot,
): ShoppingChange[] {
  const was = new Map(before.needs.map((need) => [need.ingredientId, need]));
  const now = new Map(after.needs.map((need) => [need.ingredientId, need]));
  // 순서: 지금 목록의 순서(재료 순서), 빠진 품목은 그 뒤에 원래 순서로
  const ids = [
    ...after.needs.map((need) => need.ingredientId),
    ...before.needs
      .map((need) => need.ingredientId)
      .filter((id) => !now.has(id)),
  ];
  const changes: ShoppingChange[] = [];
  for (const id of ids) {
    const a = was.get(id);
    const b = now.get(id);
    const ref = (b ?? a) as ShoppingNeed;
    if (a?.amount === b?.amount) continue;
    changes.push({
      ingredientId: id,
      name: ref.name,
      unit: ref.unit,
      before: a?.amount ?? null,
      after: b?.amount ?? null,
    });
  }
  return changes;
}

function diffChecks(before: WeekSnapshot, after: WeekSnapshot) {
  const was = new Set(before.checked.map((item) => item.ingredientId));
  const now = new Set(after.checked.map((item) => item.ingredientId));
  const all = [...after.checked, ...before.checked];
  const seen = new Set<number>();
  const changes: WeekChange["checks"][number][] = [];
  for (const item of all) {
    if (seen.has(item.ingredientId)) continue;
    seen.add(item.ingredientId);
    const a = was.has(item.ingredientId);
    const b = now.has(item.ingredientId);
    if (a !== b) {
      changes.push({
        ingredientId: item.ingredientId,
        name: item.name,
        before: a,
        after: b,
      });
    }
  }
  return changes;
}

function diffRatings(before: WeekSnapshot, after: WeekSnapshot) {
  const was = new Map(before.ratings.map((item) => [cellKey(item), item]));
  const now = new Map(after.ratings.map((item) => [cellKey(item), item]));
  const keys = [...new Set([...now.keys(), ...was.keys()])].sort();
  const changes: WeekChange["ratings"][number][] = [];
  for (const key of keys) {
    const a = was.get(key);
    const b = now.get(key);
    if (a?.rating === b?.rating) continue;
    const ref = (b ?? a) as { date: string; slot: Slot };
    changes.push({
      date: ref.date,
      slot: ref.slot,
      before: a?.rating ?? null,
      after: b?.rating ?? null,
    });
  }
  return changes;
}

/**
 * 한 주의 앞뒤 상태를 비교한다. 바뀐 것이 없으면 null이다.
 * 같은 주의 스냅숏 두 개를 넘긴다 (주가 다르면 넘긴 쪽의 실수다).
 */
export function diffWeekSnapshots(
  before: WeekSnapshot,
  after: WeekSnapshot,
): WeekChange | null {
  if (before.weekStart !== after.weekStart) {
    throw new Error(
      `다른 주의 상태는 비교하지 않는다: ${before.weekStart} / ${after.weekStart}`,
    );
  }
  const cells = diffCells(before, after);
  const change: WeekChange = {
    weekStart: after.weekStart,
    status:
      before.status === after.status
        ? null
        : { before: before.status, after: after.status },
    cells,
    days: diffDays(before, after, cells),
    shopping: diffNeeds(before, after),
    checks: diffChecks(before, after),
    ratings: diffRatings(before, after),
  };
  const empty =
    change.status === null &&
    cells.length === 0 &&
    change.shopping.length === 0 &&
    change.checks.length === 0 &&
    change.ratings.length === 0;
  return empty ? null : change;
}

/**
 * 할 일 한 줄을 미리 돌려 본 결과 (data/assistant/actions.ts의 previewAssistantActions). 거절된 줄은 change가 null이다.
 * 앱의 확인 화면이 그릴 값이라 domain/에 둔다 (앱이 import type 한다).
 */
export type AssistantActionPreview = {
  action: AssistantAction;
  outcome: AssistantActionOutcome;
  /** 이 줄 때문에 바뀐 주들 (이 줄 바로 앞 상태와 비교). 바뀐 것이 없으면 빈 배열. */
  change: readonly WeekChange[] | null;
};
