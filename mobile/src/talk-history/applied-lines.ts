/**
 * 대화 기록의 "적용한 턴": 그 턴의 할 일 목록 줄마다 적용했는지 (design-v3 46.3).
 * 앱이 적용할 때 보낸 줄은 미리 보기의 할 일(preview.action)에서 외식·스킵의 kind만 고른 값으로 바꾼 것이다
 * (assistant-selection.ts withChosenKind). 그래서 kind를 뺀 할 일이 같은 줄을 찾으면 모든 줄 종류를 가를 수 있다.
 * 같은 할 일 줄이 둘이면 앞에서부터 하나씩 짝짓는다.
 */
import type {
  ApplyLine,
  AssistantAction,
  AssistantActionRequest,
  AssistantProposalLine,
} from "../../../domain/assistant-action.ts";

export type AppliedMark =
  /** 적용한 줄. 외식·스킵 줄이면 고른 값 */
  | { applied: true; kind: "eat_out" | "skip" | null }
  /** 사람이 체크를 풀어 뺀 줄 */
  | { applied: false };

/** 키 순서와 상관없이 같은 값이면 같은 글자 */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function keyOf(action: AssistantAction | AssistantActionRequest): string {
  if (action.type === "mark_meal_out" || action.type === "remember_meal_out") {
    const { kind: _kind, ...rest } = action;
    return canonical(rest);
  }
  return canonical(action);
}

function chosenKind(action: AssistantAction): "eat_out" | "skip" | null {
  return action.type === "mark_meal_out" || action.type === "remember_meal_out"
    ? action.kind
    : null;
}

/** 줄 id마다 표시. 적용하지 않은 턴(appliedLines null)이면 null */
export function appliedMarks(
  lines: readonly AssistantProposalLine[],
  appliedLines: readonly ApplyLine[] | null,
): Record<string, AppliedMark> | null {
  if (appliedLines === null) return null;
  const left = appliedLines.map((line) => ({
    key: keyOf(line.action),
    kind: chosenKind(line.action),
  }));
  const marks: Record<string, AppliedMark> = {};
  for (const line of lines) {
    const key = keyOf(line.preview.action);
    const at = left.findIndex((item) => item.key === key);
    if (at < 0) {
      marks[line.id] = { applied: false };
      continue;
    }
    const [match] = left.splice(at, 1);
    marks[line.id] = { applied: true, kind: match?.kind ?? null };
  }
  return marks;
}
