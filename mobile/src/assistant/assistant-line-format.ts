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
import { bodyLineContent } from "./assistant-body-format";
import {
  CHOOSE_OUT_KIND_TITLE,
  CONFIRM_DETAIL,
  hideLineTitle,
  KEEPS_OUT_MEALS,
  LEFTOVER_LINE_WARNINGS,
  leftoverLineTitle,
  missedDaysWillAppear,
  OUT_KIND_LABELS,
  REGENERATE_AFTER_EXCEPTIONS_DETAIL,
  REGENERATE_AFTER_EXCEPTIONS_TITLE,
  rememberDetail,
  snackWillChange,
} from "./assistant-messages";
import { mealLabel } from "./assistant-reasons";
import {
  type EntityNames,
  settingsLineContent,
} from "./assistant-settings-format";

export type OutKind = keyof typeof OUT_KIND_LABELS;

export type LineContent = {
  title: string;
  details: string[];
  /** 새로 짜기 줄의 바뀌는 칸 (펼쳐 보는 목록, 16.5). 다른 줄은 빈 배열 */
  changedCells: string[];
  /** 칸 안 맨 아래 알림 줄(warn): 간식 함께 바뀜, 기준 못 맞추는 날 */
  warnings: string[];
  /** 싫어하는 재료 문장처럼 긴 값의 지금·바꾼 뒤 전문 (18.1). 다른 줄은 null */
  longText: { before: string; after: string } | null;
  /** 알림 줄 바로 아래 4의 footnote (하루 기준 줄의 무리한 목표 상담 권함, design-v3 50.1). 다른 줄은 null */
  warningNote: string | null;
  /** 칸 맨 아래 footnote들 (하루 기준 줄의 숫자 안내·의학 조언 문구, 50.1). 줄을 빼도 보인다 */
  footnotes: string[];
};

export type LineFormatContext = {
  today: string;
  /** 평가 줄의 메뉴 이름 (그 주 식단을 이미 읽었으면). 모르면 null */
  recipeNameOf: (date: string, slot: Slot) => string | null;
  /** 설정·레시피 줄의 레시피·재료 이름 (18.1) */
  names: EntityNames;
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

/**
 * 줄 하나의 글. kind는 화면에서 고른 외식·스킵 (고르기 줄과 문장에 있던 줄 모두 바꿀 수 있다, 16.5).
 * outOfRangeGoal: 같은 목록의 사유에 recommendation_out_of_range가 있음 (몸 정보 저장 줄의 알림, design-v3 50.5 관찰 1)
 */
export function lineContent(
  line: AssistantProposalLine,
  kind: OutKind | null,
  context: LineFormatContext,
  outOfRangeGoal = false,
): LineContent {
  const { action, change } = line.preview;
  const cells = cellsOf(change);
  const days = daysOf(change);
  const empty: LineContent = {
    title: "",
    details: [],
    changedCells: [],
    warnings: [],
    longText: null,
    warningNote: null,
    footnotes: [],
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
        details: [
          rememberDetail(
            formatWeekRange(weekStartOf(action.date), context.today),
          ),
        ],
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
        ...empty,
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
    case "place_leftover": {
      // 대화 확인 시트의 남은 끼니 줄 (design-v3 38.9): 제목 + 넣을 칸의 지금 메뉴·장보기·하루 줄, 경고는 v2 16장 줄 아래 경고
      const target = { date: action.targetDate, slot: action.targetSlot };
      const cell = cells.find(
        (item) => item.date === target.date && item.slot === target.slot,
      );
      const menu = cell?.after?.recipe?.name ?? "";
      // 결과(PlaceLeftoverResult)의 경고. api warnings 순서대로 줄마다 하나 (38.9)
      const outcome = line.preview.outcome;
      const warnings: readonly unknown[] =
        outcome.ok && "warnings" in outcome && Array.isArray(outcome.warnings)
          ? outcome.warnings
          : [];
      return {
        ...empty,
        title: leftoverLineTitle(menu, target),
        details: [
          `지금: ${cellName(cell?.before ?? null)}`,
          ...shoppingLine(change),
          ...dayLine(days, target.date),
        ],
        warnings: warnings.flatMap((warning) =>
          typeof warning === "string" && warning in LEFTOVER_LINE_WARNINGS
            ? [
                LEFTOVER_LINE_WARNINGS[
                  warning as keyof typeof LEFTOVER_LINE_WARNINGS
                ],
              ]
            : [],
        ),
      };
    }
    case "set_recipe_hidden":
      // 대화로 삭제 (design-v3 36장 "대화로 삭제"): {이름} 휴지통으로 옮기기
      return {
        ...empty,
        title: hideLineTitle(context.names.recipeName(action.recipeId)),
      };
    case "hide_recipe_by_name":
      return { ...empty, title: hideLineTitle(action.recipeName) };
    case "save_body_profile":
    case "record_weight":
    case "apply_daily_standard":
      return {
        ...empty,
        ...bodyLineContent(line, action, context.today, outOfRangeGoal),
      };
    default: {
      const settings = settingsLineContent(line, context.names);
      return {
        ...empty,
        title: settings.title,
        details: settings.details,
        longText: settings.longText,
      };
    }
  }
}
