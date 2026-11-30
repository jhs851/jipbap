/**
 * 할 일 한 줄의 제목과 자세한 줄 (docs/design-v2.md 16.4 표, 16.5, 16.12-1). 서버가 미리 본 변화(`change`)를 글로 옮길 뿐
 * 판정·합산을 다시 하지 않는다 (공통 조건).
 */
import type {
  AssistantProposalLine,
  CellState,
  DayChange,
  WeekChange,
} from "../../../domain/assistant-action.ts";
import { daysBetween, weekStartOf } from "../../../domain/date.ts";
import type { DayVerdict } from "../../../domain/day-verdict.ts";
import type { Slot } from "../../../domain/recipe.ts";
import { DAY_STATUS_FULL, dayStatusKindOf } from "../plan/day-status";
import {
  formatNumber,
  formatNutrition,
  formatWeekLabel,
  formatWeekRange,
  RATING_LABELS,
} from "../plan/plan-format";
import { formatAmount } from "../shopping/shopping-format";
import {
  CHOOSE_OUT_KIND_TITLE,
  CONFIRM_DETAIL,
  KEEPS_OUT_MEALS,
  missedDaysWillAppear,
  OUT_KIND_LABELS,
  REGENERATE_AFTER_EXCEPTIONS_DETAIL,
  REGENERATE_AFTER_EXCEPTIONS_TITLE,
  REMEMBER_DETAIL,
  snackWillChange,
} from "./assistant-messages";
import { mealLabel } from "./assistant-reasons";

export type OutKind = keyof typeof OUT_KIND_LABELS;

export type LineContent = {
  title: string;
  details: string[];
  /** 새로 짜기 줄의 바뀌는 칸 (펼쳐 보는 목록, 16.5). 다른 줄은 빈 배열 */
  changedCells: string[];
  /** 칸 안 맨 아래 알림 줄(warn): 간식 함께 바뀜, 기준 못 맞추는 날 */
  warnings: string[];
};

export type LineFormatContext = {
  today: string;
  /** 평가 줄의 메뉴 이름 (그 주 식단을 이미 읽었으면). 모르면 null */
  recipeNameOf: (date: string, slot: Slot) => string | null;
};

const KIND_LABELS: Record<CellState["kind"], string> = {
  recipe: "",
  eat_out: "외식",
  skip: "스킵",
  cheat: "치팅",
};

function cellName(cell: CellState | null): string {
  if (cell === null) return "";
  return cell.recipe?.name ?? KIND_LABELS[cell.kind];
}

function cellsOf(change: readonly WeekChange[] | null) {
  return (change ?? []).flatMap((week) => week.cells);
}

function daysOf(change: readonly WeekChange[] | null) {
  return (change ?? []).flatMap((week) => week.days);
}

/** 1.9의 다 적는 글자. 판정 제외는 앞부분만 (`– 판정 제외`, 16.4 하루 줄의 예) */
function verdictText(verdict: DayVerdict): string {
  const kind = dayStatusKindOf(verdict);
  return kind === "excluded" ? "– 판정 제외" : DAY_STATUS_FULL[kind];
}

/** 하루 줄: 그 날 판정이 바뀔 때만 `이 날: ✓ 기준 충족 → – 판정 제외` */
function dayLine(days: readonly DayChange[], date: string): string[] {
  const day = days.find((item) => item.date === date);
  if (day === undefined || day.before === null || day.after === null) {
    return [];
  }
  const before = verdictText(day.before);
  const after = verdictText(day.after);
  return before === after ? [] : [`이 날: ${before} → ${after}`];
}

/** 장보기 줄: 여럿이면 쉼표로 한 줄, 3개가 넘으면 처음 3개 + ` 외 {n}개`. 변화가 없으면 없음 */
function shoppingLine(change: readonly WeekChange[] | null): string[] {
  const items = (change ?? []).flatMap((week) => week.shopping);
  if (items.length === 0) return [];
  const texts = items.map((item) => {
    if (item.after === null && item.before !== null) {
      return `${item.name} ${formatAmount(item.before, item.unit)} 빠짐`;
    }
    if (item.before === null && item.after !== null) {
      return `${item.name} ${formatAmount(item.after, item.unit)} 생김`;
    }
    return `${item.name} ${formatNumber(item.before ?? 0)} → ${formatAmount(item.after ?? 0, item.unit)}`;
  });
  const shown = texts.slice(0, 3).join(", ");
  const rest = texts.length - 3;
  return [`장보기: ${shown}${rest > 0 ? ` 외 ${rest}개` : ""}`];
}

/** 간식이 함께 바뀌는 줄의 알림 (16.4) */
function snackWarnings(
  change: readonly WeekChange[] | null,
  date: string,
): string[] {
  return cellsOf(change)
    .filter((cell) => cell.slot === "snack" && cell.date === date)
    .map((cell) =>
      snackWillChange(cellName(cell.before), cellName(cell.after)),
    );
}

function outTitle(kind: OutKind | null): string {
  return kind === null ? CHOOSE_OUT_KIND_TITLE : OUT_KIND_LABELS[kind];
}

/** 새로 짜기로 기준을 못 맞추게 되는 날 수 (미리 본 하루 판정) */
export function newlyMissedDays(change: readonly WeekChange[] | null): number {
  return daysOf(change).filter(
    (day) => day.after?.status === "missed" && day.before?.status !== "missed",
  ).length;
}

/** 줄에 간식이 함께 바뀌는 칸이 있는가 (적용 성공 진동, 16.8) */
export function changesSnack(line: AssistantProposalLine): boolean {
  const action = line.preview.action;
  if (action.type !== "swap_meal" && action.type !== "release_meal_out") {
    return false;
  }
  return snackWarnings(line.preview.change, action.date).length > 0;
}

/**
 * 줄 하나의 글. kind는 화면에서 고른 외식·스킵 (고르기 줄과 문장에 있던 줄 모두 바꿀 수 있다, 16.5).
 */
export function lineContent(
  line: AssistantProposalLine,
  kind: OutKind | null,
  context: LineFormatContext,
): LineContent {
  const { action, change } = line.preview;
  const cells = cellsOf(change);
  const days = daysOf(change);
  const empty: LineContent = {
    title: "",
    details: [],
    changedCells: [],
    warnings: [],
  };
  switch (action.type) {
    case "mark_meal_out": {
      const cell = cells.find(
        (item) => item.date === action.date && item.slot === action.slot,
      );
      const now = cellName(cell?.before ?? null);
      return {
        ...empty,
        title: `${mealLabel(action.date, action.slot)} → ${outTitle(kind)}`,
        details: [
          ...(now === "" ? [] : [`지금: ${now}`]),
          ...shoppingLine(change),
          ...dayLine(days, action.date),
        ],
      };
    }
    case "remember_meal_out":
      return {
        ...empty,
        title: `기억해 두기: ${mealLabel(action.date, action.slot)} → ${outTitle(kind)}`,
        details: [REMEMBER_DETAIL],
      };
    case "swap_meal": {
      const cell = cells.find(
        (item) => item.date === action.date && item.slot === action.slot,
      );
      const next = cell?.after?.recipe ?? null;
      return {
        ...empty,
        title: `${mealLabel(action.date, action.slot)} → ${next?.name ?? ""}`,
        details: [
          `지금: ${cellName(cell?.before ?? null)}`,
          ...(next === null ? [] : [formatNutrition(next.kcal, next.proteinG)]),
          ...shoppingLine(change),
          ...dayLine(days, action.date),
        ],
        warnings: snackWarnings(change, action.date),
      };
    }
    case "release_meal_out": {
      const cell = cells.find(
        (item) => item.date === action.date && item.slot === action.slot,
      );
      return {
        ...empty,
        title: `${mealLabel(action.date, action.slot)} → 집에서 먹기`,
        details: [
          `들어갈 메뉴: ${cellName(cell?.after ?? null)}`,
          ...shoppingLine(change),
          ...dayLine(days, action.date),
        ],
        warnings: snackWarnings(change, action.date),
      };
    }
    case "regenerate_week": {
      const afterExceptions = line.notices.includes("swapped_meals_may_change");
      const missed = newlyMissedDays(change);
      return {
        title: afterExceptions
          ? REGENERATE_AFTER_EXCEPTIONS_TITLE
          : `${formatWeekRange(action.weekStart, context.today)} 새로 짜기`,
        details: [
          afterExceptions
            ? REGENERATE_AFTER_EXCEPTIONS_DETAIL
            : KEEPS_OUT_MEALS,
        ],
        changedCells: cells.map(
          (cell) =>
            `${mealLabel(cell.date, cell.slot)} · ${cellName(cell.before)} → ${cellName(cell.after)}`,
        ),
        warnings: missed > 0 ? [missedDaysWillAppear(missed)] : [],
      };
    }
    case "confirm_week":
      return {
        ...empty,
        title: `${formatWeekRange(action.weekStart, context.today)} 확정`,
        details: [CONFIRM_DETAIL],
      };
    case "set_shopping_check": {
      const item = (change ?? [])
        .flatMap((week) => week.checks)
        .find((check) => check.ingredientId === action.ingredientId);
      const weeks =
        daysBetween(weekStartOf(context.today), action.weekStart) / 7;
      return {
        ...empty,
        title: `${item?.name ?? ""} → ${action.haveAtHome ? "집에 있음" : "살 목록으로"}`,
        details: [`${formatWeekLabel(weeks)} 장보기`],
      };
    }
    case "rate_meal": {
      const name = context.recipeNameOf(action.date, action.slot);
      return {
        ...empty,
        title: `${mealLabel(action.date, action.slot)} → ${
          action.rating === null ? "평가 지우기" : RATING_LABELS[action.rating]
        }`,
        details: name === null ? [] : [name],
      };
    }
    default:
      return settingsLineContent(line);
  }
}

/**
 * 설정·레시피 줄 (B2-29). 화면 명세 18.1의 모양은 F2-35가 만든다. 그때까지는 무엇을 바꾸는지와
 * 서버가 준 "지금 값 → 새 값"만 보인다 (적용 전에 무엇이 바뀌는지는 보이게).
 */
function settingsLineContent(line: AssistantProposalLine): LineContent {
  const titles: Record<string, string> = {
    save_settings: "하루 영양 기준·치팅밀",
    save_carb_fat_standard: "탄수화물·지방 참고값",
    save_disliked_ingredients: "싫어하는 재료",
    set_staple: "상시 재고",
    set_ingredient_query: "쿠팡 검색어",
    update_recipe: "레시피",
    set_recipe_active: "레시피",
  };
  const show = (value: string | number | boolean | null) =>
    value === null ? "(비움)" : String(value);
  return {
    title: titles[line.preview.action.type] ?? "",
    details: (line.preview.fields ?? []).map(
      (field) => `${show(field.before)} → ${show(field.after)}`,
    ),
    changedCells: [],
    warnings: [],
  };
}
