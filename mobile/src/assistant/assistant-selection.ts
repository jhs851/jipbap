/**
 * 확인 시트에서 줄을 넣고 빼고 외식·스킵을 고르는 일 (docs/design-v2.md 16.4·16.5·16.7·16.8, Q35 A, Q43 B).
 * 순수 함수만 둔다. 줄의 뜻(규칙 판정)은 서버가 정하고, 여기서는 "무엇을 보낼지"만 정한다.
 */
import type {
  ApplyLine,
  AssistantAction,
  AssistantProposalLine,
} from "../../../domain/assistant-action.ts";
import { weekStartOf } from "../../../domain/date.ts";
import type { OutKind } from "./assistant-line-format";

export type LineChoice = {
  /** 적용에 넣음 (체크됨) */
  included: boolean;
  /** 외식·스킵 줄에서 고른 값. 다른 줄은 null */
  kind: OutKind | null;
};

export type Choices = Readonly<Record<string, LineChoice>>;

function isOutLine(line: AssistantProposalLine): boolean {
  const type = line.preview.action.type;
  return type === "mark_meal_out" || type === "remember_meal_out";
}

function outKindOf(line: AssistantProposalLine): OutKind | null {
  const action = line.preview.action;
  return action.type === "mark_meal_out" || action.type === "remember_meal_out"
    ? action.kind
    : null;
}

/**
 * 처음에는 모두 넣음. 외식·스킵은 문장에 있던 값이 골라져 있고, 없으면(choose_out_kind) 아무것도 (16.5).
 * 예외: 사유에 recommendation_out_of_range가 있으면 몸 정보 저장 줄은 빼 둔다 (design-v3 50.5 관찰 1)
 */
export function initialChoices(
  lines: readonly AssistantProposalLine[],
  outOfRangeGoal = false,
): Choices {
  return Object.fromEntries(
    lines.map((line) => [
      line.id,
      {
        included: !(
          outOfRangeGoal && line.preview.action.type === "save_body_profile"
        ),
        kind: outKindOf(line),
      },
    ]),
  );
}

export function hasOutKindChoice(line: AssistantProposalLine): boolean {
  return isOutLine(line);
}

function weekOf(line: AssistantProposalLine): string | null {
  const action = line.preview.action;
  if ("weekStart" in action) return action.weekStart;
  if ("date" in action) return weekStartOf(action.date);
  return null;
}

/**
 * 줄이 기대는 앞 줄 (16.5 "함께 빠짐").
 * - 새로 짜기 줄: 같은 주를 바꾸는 앞 줄들 (api-v2 10.9 basis). 그 줄들을 모두 적용한 뒤로 미리 본 것이라, 하나라도 빼면
 *   확인 화면과 다른 식단이 된다.
 * - 새 재료에 기대는 줄(상시 재고·검색어): 서버가 dependsOnLineId로 짚은 새 재료 줄 (design-v3 57.2, api-v3 14.3).
 *   이름으로 짝짓지 않는다.
 */
function dependenciesOf(
  lines: readonly AssistantProposalLine[],
  index: number,
): AssistantProposalLine[] {
  const line = lines[index];
  if (line?.dependsOnLineId !== undefined) {
    return lines.filter((other) => other.id === line.dependsOnLineId);
  }
  if (line === undefined || line.preview.action.type !== "regenerate_week") {
    return [];
  }
  const week = weekOf(line);
  return lines.slice(0, index).filter((other) => weekOf(other) === week);
}

/** 이 줄(새로 짜기 줄, 새 재료에 기대는 줄)은 빼 둔 앞 줄 때문에 함께 빠져 있고 다시 넣을 수 없다 (16.5, design-v3 57.2) */
export function isLockedOut(
  lines: readonly AssistantProposalLine[],
  choices: Choices,
  lineId: string,
): boolean {
  const index = lines.findIndex((line) => line.id === lineId);
  return dependenciesOf(lines, index).some(
    (other) => choices[other.id]?.included === false,
  );
}

/**
 * 줄의 체크를 바꾼다. 앞 줄을 빼면 그 줄에 기대는 줄(새로 짜기 줄, 새 재료의 상시 재고·검색어 줄)도 함께 빠진다.
 * 빼 둔 앞 줄을 모두 다시 넣어도 기대는 줄은 저절로 다시 체크되지 않는다 (16.5, design-v3 57.2).
 */
export function toggleLine(
  lines: readonly AssistantProposalLine[],
  choices: Choices,
  lineId: string,
): Choices {
  const current = choices[lineId];
  if (current === undefined || isLockedOut(lines, choices, lineId)) {
    return choices;
  }
  const next: Record<string, LineChoice> = {
    ...choices,
    [lineId]: { ...current, included: !current.included },
  };
  if (current.included) {
    lines.forEach((line, index) => {
      const dependsOnThis = dependenciesOf(lines, index).some(
        (other) => other.id === lineId,
      );
      const choice = next[line.id];
      if (dependsOnThis && choice !== undefined) {
        next[line.id] = { ...choice, included: false };
      }
    });
  }
  return next;
}

export function chooseKind(
  choices: Choices,
  lineId: string,
  kind: OutKind,
): Choices {
  const current = choices[lineId];
  if (current === undefined) return choices;
  return { ...choices, [lineId]: { ...current, kind } };
}

export function includedLines(
  lines: readonly AssistantProposalLine[],
  choices: Choices,
): AssistantProposalLine[] {
  return lines.filter((line) => choices[line.id]?.included === true);
}

/** 넣은 줄 중 외식·스킵을 고르지 않은 줄 수. 0이 아니면 적용할 수 없다 (16.7) */
export function unchosenCount(
  lines: readonly AssistantProposalLine[],
  choices: Choices,
): number {
  return includedLines(lines, choices).filter(
    (line) => isOutLine(line) && choices[line.id]?.kind === null,
  ).length;
}

/**
 * 적용 본문 (api-v2 10.9): 넣은 줄만 화면 순서 그대로, 고르기 줄은 고른 값을 넣어.
 * 거절된 줄의 index는 이 목록의 순번이라 lineIds로 화면의 줄로 되짚는다 (16.8).
 */
export function applyRequestOf(
  lines: readonly AssistantProposalLine[],
  choices: Choices,
): { lines: ApplyLine[]; lineIds: string[] } {
  const picked = includedLines(lines, choices);
  return {
    lines: picked.map((line) => ({
      action: withChosenKind(
        line.preview.action as AssistantAction,
        choices[line.id]?.kind ?? null,
      ),
      basis: line.preview.basis ?? { before: "", after: "" },
    })),
    lineIds: picked.map((line) => line.id),
  };
}

function withChosenKind(
  action: AssistantAction,
  kind: OutKind | null,
): AssistantAction {
  if (action.type === "mark_meal_out" || action.type === "remember_meal_out") {
    return { ...action, kind };
  }
  return action;
}
