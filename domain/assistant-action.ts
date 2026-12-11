/**
 * T1 대화 입력의 "할 일" 한 줄과 "적용하면 무엇이 바뀌는지" (B2-18, docs/api-v2.md 10.6).
 *
 * - 할 일(AssistantAction)은 기존 data/ 쓰기 함수 하나의 입력이다. 줄을 저장하는 길은 그 함수뿐이다 (B2-18 2번).
 * - AI 도구는 할 일을 저장하지 않고 미리 돌려 본 결과(바뀌는 칸, 하루 합계, 장보기 변화)만 계산한다 (3번, v2-Q8).
 *   미리 돌려 보기는 data/assistant/actions.ts가 하고, 앞뒤 상태의 차이는 이 파일의 diffWeekSnapshots가 낸다.
 * - 이 티켓은 매주 동작 7개만 연다. 설정·레시피는 B2-29, 읽기 도구는 B2-30, 기억해 둔 일정은 B2-31이다.
 * 순수한 값과 함수만 둔다 (앱이 import type 한다).
 */

import {
  BODY_ACTION_TYPES,
  type BodyAction,
  type BodyActionOutcome,
  type BodyActionRequest,
} from "./assistant-body-action.ts";
import {
  INGREDIENT_CHAT_ACTION_TYPES,
  type IngredientChatAction,
  type IngredientChatOutcome,
  type IngredientChatRequest,
} from "./assistant-ingredient-action.ts";
import {
  type CurrentValue,
  type FieldChange,
  type RecipeCandidate,
  SETTINGS_ACTION_TYPES,
  type SettingsAction,
  type SettingsActionOutcome,
  type SettingsActionRequest,
} from "./assistant-settings-action.ts";
import type {
  BodyFieldError,
  BodyProfileField,
  WeightRecordField,
} from "./body-profile-input.ts";
import { weekStartOf } from "./date.ts";
import type { DayVerdict } from "./day-verdict.ts";
import type { IngredientUnit } from "./ingredient.ts";
import type { PlaceLeftoverResult } from "./leftover.ts";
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
import type { RecipeDraft, RecipeDraftRefusal } from "./recipe-draft.ts";
import type { SetRecipeHiddenResult } from "./recipe-trash.ts";
import type { RememberMealOutResult } from "./remembered-meal.ts";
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
 * - remember_meal_out: rememberMealOut (B2-31). 식단이 아직 없는 다음 주의 외식·스킵을 기억해 둔다 (v2 Q30 B, B2-19 8번).
 *   kind가 null이면 mark_meal_out과 같다: 미리 보기는 외식으로, 고르지 않은 채 적용하면 거절.
 */
/** 식단(주)을 건드리는 할 일 (B2-18~B2-20). */
export type WeekAction =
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
  | { type: "rate_meal"; date: string; slot: Slot; rating: MealRating | null }
  | {
      type: "remember_meal_out";
      date: string;
      slot: Slot;
      kind: "eat_out" | "skip" | null;
    }
  | {
      /**
       * 두 끼 레시피의 남은 끼니 넣기·옮기기 (v3 B3-26·B3-33, data/leftover.ts placeLeftover). date·slot은 처음 끼니 칸.
       * 이틀 연속·같은 날 경고는 결과(outcome.warnings)에 함께 온다. 앱이 지원을 알린 요청에서만 나온다 (BUNDLE_GA_CHAT_FEATURE).
       */
      type: "place_leftover";
      date: string;
      slot: Slot;
      targetDate: string;
      targetSlot: Slot;
    };

/**
 * 레시피를 휴지통으로 숨기는 할 일 (v3 B3-21·B3-33, data/recipe-trash.ts setRecipeHidden). 대화로는 숨기기만 한다
 * (되살리기·완전 삭제는 앱의 휴지통, 팀 기본값 1번). 설정·레시피 줄처럼 주가 없고 지금 값(hidden)으로 비교한다.
 * 앱의 설정 줄 문구 표(SettingsAction)와 따로 둔다: 앱이 지원을 알린 요청에서만 나온다 (BUNDLE_GA_CHAT_FEATURE).
 */
export type RecipeTrashAction = {
  type: "set_recipe_hidden";
  recipeId: number;
  hidden: true;
};

/**
 * 할 일 한 줄: 식단을 건드리는 것(WeekAction), 설정·레시피를 건드리는 것(SettingsAction, B2-29), 휴지통 숨기기(B3-33),
 * 몸 정보(BodyAction, B3-44 — 앱이 BODY_INFO_FEATURE를 알린 요청에서만 나온다),
 * 새 재료 만들기와 기대는 줄(IngredientChatAction, B3-64 — 앱이 BUNDLE_BA_CHAT_FEATURE를 알린 요청에서만 나온다).
 */
export type AssistantAction =
  | WeekAction
  | SettingsAction
  | RecipeTrashAction
  | BodyAction
  | IngredientChatAction;

/**
 * 묶음 가의 대화 할 일(place_leftover, set_recipe_hidden)을 그릴 줄 아는 앱이 대화 요청 본문 features에 싣는 값 (B3-33).
 * 싣지 않은 요청(옛 TestFlight 빌드와 지금 앱)에는 그 도구를 주지 않아 그런 줄이 나오지 않는다 (모르는 줄로 앱이 멈추지 않게).
 */
export const BUNDLE_GA_CHAT_FEATURE = "bundle_ga_chat";

/** 휴지통 숨기기 줄인가. */
export function isRecipeTrashAction(
  action: AssistantAction | AssistantActionRequest,
): action is RecipeTrashAction {
  return action.type === "set_recipe_hidden";
}

/** 설정·레시피 할 일인가 (주가 없다). */
export function isSettingsAction(
  action: AssistantAction,
): action is SettingsAction {
  return (SETTINGS_ACTION_TYPES as readonly string[]).includes(action.type);
}

/**
 * 도구가 만든 "하려는 일" (B2-19). 미리 보기 트랜잭션 안에서 그때의 상태로 할 일 한 줄(AssistantAction)로 정해진다.
 * - swap_meal의 recipeId가 null이면 "다른 걸로": 그 칸의 첫 교체 후보로 정한다. 후보가 없으면 no_candidates.
 * - mark_meal_out의 칸이 오늘이 든 주보다 뒤이고 그 주에 식단이 없으면 remember_meal_out으로 정한다 (v2 Q30 B).
 *   오늘이 든 주에 식단이 없으면 그대로 두어 no_plan(식단 없음, 먼저 새로 짜기)이 된다 (B2-19 8번).
 * 그 밖은 할 일 그대로다.
 */
export type AssistantActionRequest =
  | Exclude<WeekAction, { type: "swap_meal" }>
  | { type: "swap_meal"; date: string; slot: Slot; recipeId: number | null }
  | SettingsAction
  | SettingsActionRequest
  | RecipeTrashAction
  /** 이름으로 숨기기 (B3-33). 숨기지 않은 레시피에서 찾는다. slot을 주면 그 끼니에 쓰이는 레시피에서만. */
  | { type: "hide_recipe_by_name"; recipeName: string; slot: Slot | null }
  /** 몸 정보 (B3-44, domain/assistant-body-action.ts): 정해진 할 일과 하려는 일. */
  | BodyAction
  | BodyActionRequest
  /** 새 재료 (B3-64, domain/assistant-ingredient-action.ts): 하려는 일과 정해진 할 일. */
  | IngredientChatRequest
  | IngredientChatAction;

/**
 * 할 일 단계에서 더해진 거절 (기존 함수의 거절 사유에 없는 것만).
 * - out_kind_not_chosen: 외식·스킵을 고르지 않은 줄(kind null)을 적용하려 함 (v2 Q43 B).
 * - not_on_shopping_list: 그 주 장보기 목록에 없는 품목을 체크하려 함 (B2-20 3번).
 * - no_candidates: "다른 걸로" 교체인데 그 칸의 교체 후보가 없음 (B2-19 3번).
 */
export type AssistantActionRefusal =
  | "out_kind_not_chosen"
  | "not_on_shopping_list"
  | "no_candidates";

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
  | RememberMealOutResult
  | PlaceLeftoverResult
  | SetRecipeHiddenResult
  | SettingsActionOutcome
  | BodyActionOutcome
  | IngredientChatOutcome
  | { ok: false; reason: AssistantActionRefusal };

/** 하려는 일이 이미 정해진 할 일인가 ("다른 걸로" 교체가 아님). 적용(B2-21)은 정해진 할 일만 받는다. */
const RESOLVED_TYPES: readonly string[] = [
  "mark_meal_out",
  "swap_meal",
  "release_meal_out",
  "regenerate_week",
  "confirm_week",
  "set_shopping_check",
  "rate_meal",
  "remember_meal_out",
  "place_leftover",
  "set_recipe_hidden",
  ...SETTINGS_ACTION_TYPES,
  ...BODY_ACTION_TYPES,
  ...INGREDIENT_CHAT_ACTION_TYPES,
];

export function isResolvedAction(
  request: AssistantActionRequest,
): request is AssistantAction {
  if (!RESOLVED_TYPES.includes(request.type)) return false;
  return request.type !== "swap_meal" || request.recipeId !== null;
}

/** 할 일이 건드리는 주 (그 주의 월요일). */
export function weekStartOfAction(
  action: AssistantAction | AssistantActionRequest,
): string | null {
  switch (action.type) {
    case "regenerate_week":
    case "confirm_week":
    case "set_shopping_check":
      return action.weekStart;
    case "mark_meal_out":
    case "swap_meal":
    case "release_meal_out":
    case "rate_meal":
    case "remember_meal_out":
    case "place_leftover":
      return weekStartOf(action.date);
    default:
      return null;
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
  /** 기억해 둔 일정 (B2-31). 식단이 없는 주에만 생긴다. */
  remembered: readonly {
    date: string;
    slot: Slot;
    kind: "eat_out" | "skip";
  }[];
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
  /** 기억해 둔 일정의 변화 (B2-31). null은 기억 없음. */
  remembered: readonly {
    date: string;
    slot: Slot;
    before: "eat_out" | "skip" | null;
    after: "eat_out" | "skip" | null;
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

function diffRemembered(before: WeekSnapshot, after: WeekSnapshot) {
  const was = new Map(before.remembered.map((item) => [cellKey(item), item]));
  const now = new Map(after.remembered.map((item) => [cellKey(item), item]));
  const order = [...after.remembered, ...before.remembered].map(cellKey);
  const keys = [...new Set(order)];
  const changes: WeekChange["remembered"][number][] = [];
  for (const key of keys) {
    const a = was.get(key);
    const b = now.get(key);
    if (a?.kind === b?.kind) continue;
    const ref = (b ?? a) as { date: string; slot: Slot };
    changes.push({
      date: ref.date,
      slot: ref.slot,
      before: a?.kind ?? null,
      after: b?.kind ?? null,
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
    remembered: diffRemembered(before, after),
  };
  const empty =
    change.status === null &&
    cells.length === 0 &&
    change.shopping.length === 0 &&
    change.checks.length === 0 &&
    change.ratings.length === 0 &&
    change.remembered.length === 0;
  return empty ? null : change;
}

/**
 * 할 일 한 줄을 미리 돌려 본 결과 (data/assistant/actions.ts의 previewAssistantActions). 거절된 줄은 change가 null이다.
 * 앱의 확인 화면이 그릴 값이라 domain/에 둔다 (앱이 import type 한다).
 */
export type AssistantActionPreview = {
  /** 성공한 줄은 정해진 할 일이다 (교체의 recipeId가 숫자, 뒤 주의 외식이 기억해 두기로). 거절된 줄은 받은 그대로일 수 있다. */
  action: AssistantActionRequest;
  outcome: AssistantActionOutcome;
  /** 이 줄 때문에 바뀐 주들 (이 줄 바로 앞 상태와 비교). 바뀐 것이 없으면 빈 배열. */
  change: readonly WeekChange[] | null;
  /** 적용 때 "목록을 만든 뒤 바뀜"을 가리는 값 (B2-21). 거절된 줄은 null. 앱은 적용할 때 줄과 함께 그대로 돌려보낸다. */
  basis: AssistantLineBasis | null;
  /** 설정·레시피 줄의 "지금 값 → 새 값" (B2-29). 식단 줄과 거절된 줄은 null. */
  fields: FieldChange[] | null;
};

// ── 적용의 기준 (B2-21, docs/api-v2.md 10.9) ──────────────────────────────

/**
 * 줄 하나가 미리 볼 때 본 상태. before는 그 줄을 돌리기 직전, after는 돌린 직후의 "그 줄이 건드리는 부분"이다.
 * 적용은 같은 자리에서 지금 상태로 다시 만들어 글자 그대로 비교한다. 다르면 changed_since_proposal로 거절한다.
 * - before가 다르면: 목록을 만든 뒤 그 칸(주)이 바뀌었거나, 앞 줄을 빼고 적용했다 (예: 예외 줄을 뺀 새로 짜기, 디자인 16.5 "함께 빠짐").
 * - after가 다르면: 같은 줄인데 결과가 달라졌다 (레시피·설정·평가가 바뀌어 새로 짜기·해제가 다른 메뉴를 고름). 확인 화면과 다른 것을 저장하지 않는다.
 * 외식과 스킵은 같은 값으로 본다: 고르기 줄(kind null)을 미리 볼 때는 외식으로 계산하고 적용 때 고른 값을 쓰기 때문이다.
 */
export type AssistantLineBasis = { before: string; after: string };

function cellToken(snapshot: WeekSnapshot, date: string, slot: Slot): string {
  if (snapshot.status === null) return "none";
  const cell = snapshot.cells.find(
    (other) => other.date === date && other.slot === slot,
  );
  if (cell === undefined) return "none";
  const kind =
    cell.kind === "eat_out" || cell.kind === "skip" ? "out" : cell.kind;
  return `${kind}:${cell.recipe?.id ?? ""}`;
}

const DAY_SLOT_ORDER: readonly Slot[] = ["lunch", "snack", "dinner"];

/** 줄이 건드리는 부분을 글자 하나로. 같은 상태면 같은 글자다. */
export function basisPartOf(
  action: WeekAction,
  snapshot: WeekSnapshot,
): string {
  switch (action.type) {
    case "mark_meal_out":
    case "swap_meal":
    case "release_meal_out":
      // 간식이 함께 바뀌는 교체·해제가 있어 그 날 세 칸을 본다
      return JSON.stringify(
        DAY_SLOT_ORDER.map((slot) => cellToken(snapshot, action.date, slot)),
      );
    case "rate_meal":
      return JSON.stringify([
        cellToken(snapshot, action.date, action.slot),
        snapshot.ratings.find(
          (item) => item.date === action.date && item.slot === action.slot,
        )?.rating ?? null,
      ]);
    case "regenerate_week":
      return JSON.stringify([
        snapshot.status,
        snapshot.cells.map((cell) => cellToken(snapshot, cell.date, cell.slot)),
      ]);
    case "confirm_week":
      return JSON.stringify([snapshot.status]);
    case "set_shopping_check":
      return JSON.stringify([
        snapshot.status,
        snapshot.checked.some(
          (item) => item.ingredientId === action.ingredientId,
        ),
      ]);
    case "place_leftover":
      // 처음 끼니 칸과 넣을 칸 (옮기면 옛 칸이 다시 채워지므로 그 주 칸 전부를 본다)
      return JSON.stringify(
        snapshot.cells.map((cell) => cellToken(snapshot, cell.date, cell.slot)),
      );
    case "remember_meal_out":
      return JSON.stringify([
        snapshot.status,
        snapshot.remembered.some(
          (item) => item.date === action.date && item.slot === action.slot,
        )
          ? "out"
          : null,
      ]);
  }
}

// ── 문장 하나의 할 일 목록 (B2-19, docs/api-v2.md 10.7) ──────────────────────

/**
 * 줄에 붙는 안내 코드.
 * - choose_out_kind: 외식인지 스킵인지 문장에 없어 확인 화면에서 골라야 한다 (v2 Q43 B). kind가 null인 줄이다.
 * - swapped_meals_may_change: 예외 뒤에 서버가 붙인 "나머지 새로 짜기" 줄이다. 교체해 둔 끼니도 바뀐다 (v2 Q9 B).
 *   오늘보다 앞선 날은 그대로다 (v2 Q61 A).
 * - keeps_out_meals: 새로 짜기 줄이다. 외식·스킵 칸은 그대로 남는다 (B2-20 1번, v1 Q8). 모든 새로 짜기 줄에 붙는다.
 */
export type AssistantLineNotice =
  | "choose_out_kind"
  | "swapped_meals_may_change"
  | "keeps_out_meals";

export type AssistantProposalLine = {
  /** 목록 안에서만 쓰는 이름 (line-1, line-2, …). 화면의 줄 키. */
  id: string;
  preview: AssistantActionPreview;
  notices: readonly AssistantLineNotice[];
  /**
   * 이 줄이 기대는 새 재료 줄의 id (B3-64, design-v3 57.2). 새 재료 줄에 기대는 줄(set_new_ingredient_staple·
   * set_new_ingredient_query)에만 온다. 그 밖의 줄에는 이 칸이 없다(지금 줄 모양 그대로). 앱은 그 새 재료 줄을 빼면 이 줄도 함께 뺀다.
   */
  dependsOnLineId?: string;
};

/**
 * 할 수 없는 일을 화면에서 하는 곳 (B2-20 5번의 "화면에서 하는 방법" 문구 코드). 없으면 null.
 * plan: 식단 탭, shopping: 장보기 탭(쿠팡 링크 포함), recipes: 레시피 탭, settings: 설정 탭.
 */
export type AssistantScreenHint = "plan" | "shopping" | "recipes" | "settings";

/**
 * 줄이 되지 못한 것 (사유).
 * - 기존 함수와 할 일 단계의 거절 사유 (cheat_cell, past_week, no_plan, not_a_candidate, no_candidates, too_far_ahead,
 *   confirmed_week, not_on_shopping_list, future_meal, …)
 * - not_understood: 날짜나 끼니를 알아듣지 못함 (B2-19 7번). 할 일도 사유도 없을 때도 이것이다
 * - out_of_scope: 식단 칸과 상관없는 일 (B2-20 5번, 설정·레시피는 B2-29가 맡을 때까지). screen에 화면 안내
 * - unanswerable_question: 앱의 값으로 답할 수 없는 질문 (날씨, 만드는 법 등, B2-30 5번)
 * - no_recipe_steps: 만드는 법을 물었는데 그 레시피에 적어 둔 만드는 법이 없음 (B-5). quote에 레시피 이름, screen은 recipes
 * - answer_unverified: 답을 만들었지만 읽은 값에 없는 숫자가 있어 내보내지 않음 (B2-30 6번, domain/assistant-answer.ts)
 * 가리키는 칸·주·재료가 있으면 함께 온다. quote는 AI가 짚은 문장 조각(AI가 알린 사유만, 예: 장보기에 없는 품목 이름).
 */
export type AssistantProposalNote = {
  reason:
    | Extract<AssistantActionOutcome, { ok: false }>["reason"]
    | "not_understood"
    | "out_of_scope"
    | "unanswerable_question"
    | "answer_unverified"
    | "no_recipe_steps"
    | Exclude<RecipeDraftRefusal, "ai_failed">;
  date: string | null;
  slot: Slot | null;
  weekStart: string | null;
  ingredientId: number | null;
  quote: string | null;
  screen: AssistantScreenHint | null;
  /** 이름이 여럿에 맞을 때 맞는 레시피들 (recipe_ambiguous, B2-29 7번). 아니면 null. */
  candidates: RecipeCandidate[] | null;
  /** 기존 함수의 항목별 오류 (설정 범위 등, B2-29 2번). 아니면 null. */
  fieldErrors: { field: string; code: string }[] | null;
  /**
   * already_set일 때 바꾸려던 항목과 지금 값 (B2-29 2번, 화면 명세(v2) 18.1). 아니면 null.
   * 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목으로 둔다 (없으면 null과 같다).
   */
  currentValues?: CurrentValue[] | null;
  /**
   * 거절된 할 일의 종류 (`AssistantActionRequest`의 `type`, 예: place_leftover·swap_meal·rate_meal. 이름으로 찾다가
   * 거절되면 hide_recipe_by_name처럼 `_by_name` 값). 할 일이 아닌 사유
   * (not_understood, out_of_scope, unanswerable_question, answer_unverified 등 AI가 알린 사유)는 null.
   * 같은 사유 코드(not_recipe_cell 등)가 어느 할 일의 거절인지 가른다 (api-v3 7.4).
   * 서버는 늘 보낸다. 옛 빌드·시험 자료가 깨지지 않게 타입은 선택 항목 (없으면 null과 같다).
   */
  actionType?: AssistantActionRequest["type"] | null;
  /** 남은 끼니 넣기(place_leftover)가 거절됐을 때 넣으려던 칸. 그 밖에는 null. 선택 항목인 까닭은 actionType과 같다. */
  targetDate?: string | null;
  targetSlot?: Slot | null;
};

export type AssistantProposal = {
  lines: readonly AssistantProposalLine[];
  notes: readonly AssistantProposalNote[];
  /**
   * 묻는 말의 답 (B2-30). 질문이 없었거나 답을 내보내지 못했으면 null(못 낸 이유는 notes).
   * 줄을 적용하기 전, 지금 저장된 값으로 한 답이다 (B2-30 7번).
   */
  answer: string | null;
};

/**
 * 문장 → 할 일 목록의 결과. 저장하지 않는다.
 * - too_many_steps: AI 호출 4번(B2-17 상한) 안에 끝나지 않음
 * - ai_failed: AI 서비스 오류·거절·키 없음. 기존 화면으로 할 수 있다 (D2-12 2번)
 */
export type CreateAssistantProposalResult =
  | { ok: true; proposal: AssistantProposal }
  /** 레시피 추가 초안 (B2-22·B2-33, 10.13). 앱은 레시피 추가 폼을 이 값으로 채워 연다. */
  | { ok: true; recipeDraft: RecipeDraft }
  | { ok: false; reason: "too_many_steps" | "ai_failed" };

// ── 적용 (B2-21, docs/api-v2.md 10.9) ───────────────────────────────────────

/** 적용할 줄 하나: 미리 본 할 일(고르기 줄은 고른 값을 넣은 것)과 그 기준. */
export type ApplyLine = { action: AssistantAction; basis: AssistantLineBasis };

/**
 * 거절된 줄. index는 받은 목록에서의 순서(0부터).
 * errors: 몸 정보 줄(save_body_profile·record_weight)이 invalid_input으로 거절됐을 때만 온다. 저장 주소
 * (`PUT /api/body-profile`·`PUT /api/weight-records/{date}`)의 errors와 같은 모양·코드다(api-v3 8.6·8.14, 화면 명세 50.3).
 * 그 밖의 거절에는 없다.
 */
export type ApplyRejection = {
  index: number;
  reason:
    | "changed_since_proposal"
    | Extract<AssistantActionOutcome, { ok: false }>["reason"];
  errors?: BodyFieldError<BodyProfileField | WeightRecordField>[];
};

/**
 * 적용의 결과. 한 줄이라도 거절되면 아무것도 저장하지 않고 거절된 줄을 모두 돌려준다 (함께 취소).
 * - changed_since_proposal: 목록을 만든 뒤 그 칸·주가 바뀌었거나, 앞 줄을 빼서 상태가 달라졌거나, 결과가 미리 본 것과 다름
 * - out_kind_not_chosen: 외식·스킵을 고르지 않은 줄 (DB에 닿기 전에 거절)
 * - 그 밖: 기존 함수의 거절 사유 그대로
 */
export type ApplyAssistantActionsResult =
  | { ok: true; applied: number }
  | { ok: false; reason: "invalid_input" }
  | { ok: false; reason: "rejected"; rejected: ApplyRejection[] };
