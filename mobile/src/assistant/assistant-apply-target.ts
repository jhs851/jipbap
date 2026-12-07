/**
 * 적용이 성공한 뒤 어디로 가고 무엇을 알리나 (docs/design-v2.md 16.8 표, 18.2).
 * 여러 종류면 표의 위쪽이 이긴다: 식단 칸 > 기억해 두기 > 집에 있음 > 레시피 > 설정.
 * 몸 정보 줄만 적용하면 설정 탭의 몸 정보 화면, 하루 기준 묶음 아래 알림 (design-v3 50.3).
 */
import type { AssistantProposalLine } from "../../../domain/assistant-action.ts";
import { weekStartOf } from "../../../domain/date.ts";
import type { Slot } from "../../../domain/recipe.ts";
import { SLOT_LABELS } from "../plan/plan-format";
import {
  missedDaysNotice,
  releaseSnackChangedNotice,
  snackChangedNotice,
} from "../plan/plan-messages";
import { isBodyLine } from "./assistant-body-format";
import { newlyMissedDays } from "./assistant-line-format";
import { appliedNotice, REMEMBERED_NOTICE } from "./assistant-messages";

export type ApplyTarget =
  | {
      tab: "plan";
      weekStart: string;
      /** 고를 요일. null이면 지금 고른 요일 그대로 (다른 주면 그 주의 기본 요일, 1.3) */
      day: string | null;
      /** 알림 줄 자리의 알림 */
      notice: { kind: "done" | "notice"; text: string };
      /** 간식 칸 안의 알림 (2.7의 간식 알림) */
      snackNotices: { date: string; text: string }[];
    }
  | { tab: "shopping"; weekStart: string; notice: string }
  | { tab: "recipes"; notice: string; recipeIds: number[] }
  | { tab: "settings"; notice: string }
  /** 설정 탭의 몸 정보 화면 (design-v3 50.3) */
  | { tab: "bodyProfile"; notice: string };

const PLAN_TYPES = new Set([
  "place_leftover",
  "mark_meal_out",
  "swap_meal",
  "release_meal_out",
  "regenerate_week",
  "confirm_week",
  "rate_meal",
]);

const DAY_TYPES = new Set([
  "place_leftover",
  "mark_meal_out",
  "swap_meal",
  "release_meal_out",
  "rate_meal",
]);

const RECIPE_TYPES = new Set(["update_recipe", "set_recipe_active"]);

function weekOf(line: AssistantProposalLine): string | null {
  const action = line.preview.action;
  if ("weekStart" in action) return action.weekStart;
  if ("date" in action) return weekStartOf(action.date);
  return null;
}

function dateOf(line: AssistantProposalLine): string | null {
  const action = line.preview.action;
  // 남은 끼니 넣기는 넣은 칸의 날로 간다 (결과가 보이는 곳, 식단 화면의 넣기와 같다)
  if (action.type === "place_leftover") return action.targetDate;
  return "date" in action ? action.date : null;
}

function snackNoticeOf(
  line: AssistantProposalLine,
): { date: string; text: string } | null {
  const action = line.preview.action;
  if (action.type !== "swap_meal" && action.type !== "release_meal_out") {
    return null;
  }
  const cells = (line.preview.change ?? []).flatMap((week) => week.cells);
  const snack = cells.find(
    (cell) => cell.slot === "snack" && cell.date === action.date,
  );
  const from = snack?.before?.recipe?.name;
  const to = snack?.after?.recipe?.name;
  if (from === undefined || to === undefined) return null;
  const slot: Slot = action.slot;
  if (action.type === "swap_meal") {
    return {
      date: action.date,
      text: snackChangedNotice(SLOT_LABELS[slot], from, to),
    };
  }
  const before = cells.find(
    (cell) => cell.date === action.date && cell.slot === slot,
  )?.before?.kind;
  return {
    date: action.date,
    text: releaseSnackChangedNotice(
      SLOT_LABELS[slot],
      before === "skip" ? "스킵" : "외식",
      from,
      to,
    ),
  };
}

/** applied: 서버가 저장한 줄 수 */
export function applyTargetOf(
  lines: readonly AssistantProposalLine[],
  applied: number,
): ApplyTarget {
  if (lines.length > 0 && lines.every(isBodyLine)) {
    return { tab: "bodyProfile", notice: appliedNotice(applied) };
  }
  const planLines = lines.filter((line) =>
    PLAN_TYPES.has(line.preview.action.type),
  );
  const first = planLines[0];
  if (first !== undefined) {
    const weekStart = weekOf(first) ?? "";
    const sameWeek = planLines.filter((line) => weekOf(line) === weekStart);
    const days = sameWeek
      .filter((line) => DAY_TYPES.has(line.preview.action.type))
      .map(dateOf)
      .filter((date): date is string => date !== null)
      .sort();
    const missed = sameWeek
      .filter((line) => line.preview.action.type === "regenerate_week")
      .reduce((sum, line) => sum + newlyMissedDays(line.preview.change), 0);
    return {
      tab: "plan",
      weekStart,
      day: days[0] ?? null,
      notice:
        missed > 0
          ? { kind: "notice", text: missedDaysNotice(missed) }
          : { kind: "done", text: appliedNotice(applied) },
      snackNotices: lines
        .map(snackNoticeOf)
        .filter((notice) => notice !== null),
    };
  }
  const remembered = lines.find(
    (line) => line.preview.action.type === "remember_meal_out",
  );
  if (remembered !== undefined) {
    const weekStart = weekOf(remembered) ?? "";
    return {
      tab: "plan",
      weekStart,
      day: weekStart,
      notice: { kind: "done", text: REMEMBERED_NOTICE },
      snackNotices: [],
    };
  }
  const check = lines.find(
    (line) => line.preview.action.type === "set_shopping_check",
  );
  if (check !== undefined) {
    return {
      tab: "shopping",
      weekStart: weekOf(check) ?? "",
      notice: appliedNotice(applied),
    };
  }
  const recipeIds = lines.flatMap((line) => {
    const action = line.preview.action;
    return RECIPE_TYPES.has(action.type) &&
      "recipeId" in action &&
      typeof action.recipeId === "number"
      ? [action.recipeId]
      : [];
  });
  if (recipeIds.length > 0) {
    return { tab: "recipes", notice: appliedNotice(applied), recipeIds };
  }
  // 휴지통으로 숨기기: 레시피 탭으로 (숨긴 레시피는 목록에 없어 표시할 칸이 없다)
  if (lines.some((line) => line.preview.action.type === "set_recipe_hidden")) {
    return { tab: "recipes", notice: appliedNotice(applied), recipeIds: [] };
  }
  return { tab: "settings", notice: appliedNotice(applied) };
}

/** 적용 성공의 진동: 간식이 함께 바뀌거나 기준을 못 맞추는 날이 생기면 warning, 아니면 success (16.8) */
export function applyHapticOf(
  lines: readonly AssistantProposalLine[],
): "success" | "warning" {
  const warns = lines.some(
    (line) =>
      snackNoticeOf(line) !== null ||
      (line.preview.action.type === "regenerate_week" &&
        newlyMissedDays(line.preview.change) > 0),
  );
  return warns ? "warning" : "success";
}
