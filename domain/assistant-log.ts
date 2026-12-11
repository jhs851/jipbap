/**
 * 말로 시키기 기록 (v3 묶음 바 바-9, docs/api-v3.md 19장, decisions 451~456행). 값과 순수 함수만 둔다. 앱도 import한다.
 *
 * - 기록 줄 하나 = 대화 막대로 들어와 AI를 부르기 시작한 요청 하나(한 문장 일, 대화 한 턴, 초안, 실패). 운영자가 AI 동작을 고치려고 읽는다.
 *   사용자에게 보이는 목록은 없다(Q-V3-62 A).
 * - 따로 받는 선택 동의(consent_records kind assistant_log)를 켠 사람 것만 남긴다. 끄면 그때까지의 기록을 모두 지운다(Q-V3-60 A).
 * - 남긴 때부터 90일(★20). 몸 정보 값은 가리고 내 문장은 그대로다(Q-V3-59 A, 19.2).
 */
import type { AssistantActionPreview } from "./assistant-action.ts";
import { NUMBER_PATTERN } from "./assistant-answer.ts";
import {
  ASSISTANT_LOG_CONSENT_E2E_VERSION,
  ASSISTANT_LOG_CONSENT_VERSION,
  ASSISTANT_LOG_CONSENT_VERSIONS,
} from "./assistant-log-consent-versions.ts";
import type { BodyConsentState, BodyConsentVersions } from "./body-consent.ts";

/** 길 (19.1): 한 문장 일 · 대화(되묻기로 시작한 첫 문장과 이어 말하기) · 레시피 초안. */
export const ASSISTANT_LOG_PATHS = [
  "sentence",
  "conversation",
  "recipe_draft",
] as const;
export type AssistantLogPath = (typeof ASSISTANT_LOG_PATHS)[number];

/** 들어온 주소: first = `POST /api/assistant/proposals`, continue = `POST /api/conversations/{id}/messages`. */
export const ASSISTANT_LOG_ENTRIES = ["first", "continue"] as const;
export type AssistantLogEntry = (typeof ASSISTANT_LOG_ENTRIES)[number];

/** 실패 사유 (19.1). 성공한 요청은 null. */
export const ASSISTANT_LOG_FAILURES = [
  "ai_failed",
  "too_many_steps",
  "body_ai_consent_required",
  "server_error",
] as const;
export type AssistantLogFailure = (typeof ASSISTANT_LOG_FAILURES)[number];

/** 적용 결과 (19.4). 할 일 목록이 아닌 줄은 null. */
export const ASSISTANT_LOG_APPLY_STATES = [
  "not_applied",
  "applied",
  "rejected",
  "unknown",
] as const;
export type AssistantLogApplyState =
  (typeof ASSISTANT_LOG_APPLY_STATES)[number];

/** 기록을 두는 기간: 남긴 때부터 90일 (★20, api-v3 19.6). 대화 기록(8.3)과 같은 길이, 기준점은 다르다. */
export const ASSISTANT_LOG_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * `GET /api/me`의 assistantLogConsent (19.5). 몸 정보 동의 한 칸과 같은 모양이다.
 * status: none(동의한 적 없음·끔) · agreed(유효) · outdated(끄지 않았지만 문구가 바뀌어 다시 동의 전). version: 지금 문구 버전(아직 없으면 null).
 */
export type AssistantLogConsentView = BodyConsentState;

/**
 * 기록 동의의 버전. e2e가 참이면(E2E 서버, data/assistant-log-consent.ts가 정함) 시험 버전도 받고, 지금 문구 버전이 아직 없으면
 * 시험 버전을 지금 버전으로 알린다. 운영·개발 서버는 목록 그대로다(B3-80 전에는 비어 있었다).
 */
export function assistantLogConsentVersionsOf(options: {
  e2e: boolean;
}): BodyConsentVersions {
  if (!options.e2e) {
    return {
      accepted: ASSISTANT_LOG_CONSENT_VERSIONS,
      current: ASSISTANT_LOG_CONSENT_VERSION,
    };
  }
  return {
    accepted: [
      ...ASSISTANT_LOG_CONSENT_VERSIONS,
      ASSISTANT_LOG_CONSENT_E2E_VERSION,
    ],
    current: ASSISTANT_LOG_CONSENT_VERSION ?? ASSISTANT_LOG_CONSENT_E2E_VERSION,
  };
}

// ── 기록 줄의 모양 (19.1, B3-76) ─────────────────────────────────────────

/** 문맥에 무엇을 넣었나. 문맥 원문(그 주 식단·레시피·설정·몸 정보 줄)은 남기지 않는다 (B3-74 2번). */
export type AssistantLogContext = {
  today: string;
  viewedWeek: string;
  selectedDay: string | null;
  features: string[];
  /** 문맥에 몸 정보 줄을 넣었나 (②가 있을 때만 들어간다). 값은 남기지 않는다. */
  bodyInfoIncluded: boolean;
  /** AI에게 다시 보낸 앞 턴 수 (이어 말하기). 앞 턴 원문은 대화 기록에 있고 여기에는 없다. */
  previousTurns: number;
};

/** AI가 부른 도구 하나: 이름, AI가 넘긴 입력(가림), 서버 결과(가림). 서버가 돌리지 않은 도구는 result null. */
export type AssistantLogTool = {
  name: string;
  input: unknown;
  result: unknown;
};

/** AI 호출 하나와 그 응답에 나온 도구들 (응답에 나온 순서). */
export type AssistantLogStep = { call: number; tools: AssistantLogTool[] };

export type AssistantLogReplyKind =
  | "proposal"
  | "answer"
  | "clarification"
  | "menu_recommendation"
  | "recipe_draft";

/** 할 일 줄 하나 (바뀐 칸은 개수만). */
export type AssistantLogLine = {
  action: unknown;
  ok: boolean;
  reason: string | null;
  fields: unknown;
  changedSlots: number;
  notices: readonly string[];
};

/** AI의 마지막 응답 (실패한 요청은 null). */
export type AssistantLogReply = {
  kind: AssistantLogReplyKind;
  text: string | null;
  lines: AssistantLogLine[];
  notes: unknown[];
};

/** 링크 읽기: 주소, 읽었나, 실패 사유, 읽은 글자 수. 본문은 남기지 않는다 (B3-76 3번). */
export type AssistantLogLink = {
  url: string;
  ok: boolean;
  reason: string | null;
  chars: number | null;
};

export type AssistantLogDraftLine = {
  name: string | null;
  amount: string | number | null;
  unit: string | null;
  ingredientId: number | string | null;
};

export type AssistantLogDraftResult =
  | { ok: false; reason: string }
  | {
      ok: true;
      name: string;
      meals: readonly string[];
      slot: string;
      lines: AssistantLogDraftLine[];
      notes: unknown;
      kcal: number;
      proteinG: number;
      carbG: number;
      fatG: number;
      /** 만드는 법은 남기지 않고 글자 수만 (null이면 없음). */
      stepsChars: number | null;
    };

/** 레시피 초안 (초안 길에서만). */
export type AssistantLogDraft = {
  source: "menu" | "text" | "link";
  menu: string | null;
  link: AssistantLogLink | null;
  result: AssistantLogDraftResult | null;
};

/** 답 검사(B2-30)가 거른 것: 사유, 근거에 없던 숫자, 거른 AI 답 (가림). */
export type AssistantLogAnswerCheck = {
  reason: "unverified_numbers" | "empty" | "too_long";
  numbers: (number | string)[];
  text: string;
};

/** 지시문·도구 정의의 표시 (해시는 SHA-256 앞 12자). */
export type AssistantLogPromptRef = {
  commit: string | null;
  assistantPromptHash: string | null;
  draftPromptHash: string | null;
};

/** 길을 정한다 (19.1): 초안이면 recipe_draft, 대화 번호가 있으면 conversation, 아니면 sentence. */
export function assistantLogPathOf(input: {
  hasDraft: boolean;
  conversationId: number | null;
}): AssistantLogPath {
  if (input.hasDraft) return "recipe_draft";
  return input.conversationId === null ? "sentence" : "conversation";
}

/** 미리 보기 줄 때문에 바뀐 식단 칸 수 (칸 내용은 남기지 않는다). */
export function changedSlotsOf(preview: AssistantActionPreview): number {
  return (preview.change ?? []).reduce(
    (sum, week) => sum + week.cells.length,
    0,
  );
}

/**
 * 할 일 도구의 서버 결과 (19.1 도구별 result): 성공이면 할 일·바뀐 값·바뀐 칸 수(하루 기준 줄은 계산 정보도), 거절이면 사유와
 * 칸 오류·지금 값. 가림은 넣을 때 한다.
 */
export function previewLogOf(preview: AssistantActionPreview): unknown {
  const { outcome } = preview;
  if (!outcome.ok) {
    return {
      ok: false,
      reason: outcome.reason,
      ...("errors" in outcome && Array.isArray(outcome.errors)
        ? { errors: outcome.errors }
        : {}),
      ...("currentValues" in outcome
        ? { currentValues: outcome.currentValues }
        : {}),
    };
  }
  return {
    ok: true,
    action: preview.action,
    fields: preview.fields,
    changedSlots: changedSlotsOf(preview),
    ...("standard" in outcome ? { standard: outcome.standard } : {}),
  };
}

// ── 적용 결과 잇기 (19.4, B3-77) ────────────────────────────────────────

/**
 * 앱이 한 문장 일의 적용 본문에 requestKey(그 문장을 보낼 때 쓴 Idempotency-Key)를 싣는다는 표시 (요청 본문 features, 19.4).
 * 이 표시가 있는 요청의 할 일 목록 줄은 not_applied로 시작하고, 없으면(빌드 8) unknown이다.
 */
export const APPLY_REQUEST_KEY_FEATURE = "apply_request_key";

/**
 * 기록 줄의 처음 적용 상태: 할 일 줄이 있는 목록만 상태를 가진다(되묻기·답만·초안·실패·사유만은 null).
 * 대화 안 목록은 적용 요청의 conversationId로 이을 수 있어 not_applied, 한 문장 목록은 앱이 apply_request_key를 알렸을 때만 not_applied, 아니면 unknown.
 */
export function initialApplyStateOf(input: {
  replyKind: AssistantLogReplyKind | null;
  lineCount: number;
  conversationId: number | null;
  features: readonly string[];
}): AssistantLogApplyState | null {
  if (input.replyKind !== "proposal" || input.lineCount === 0) return null;
  if (input.conversationId !== null) return "not_applied";
  return input.features.includes(APPLY_REQUEST_KEY_FEATURE)
    ? "not_applied"
    : "unknown";
}

/** 적용 결과의 모양 (마지막 적용 시도). lines는 받은 줄의 할 일(가림), rejected는 규칙 거절 줄들. */
export type AssistantLogApplyResult = {
  lines: unknown[];
  rejected: { index: number; reason: string }[] | null;
  reason: "rejected" | "conversation_ended" | "not_found" | null;
};

/** 적용 응답 (applyAssistantActions의 결과)에서 기록할 것. 모양이 틀린 줄(invalid_input)은 적용 시도가 아니라 null. */
export type AssistantApplyOutcome =
  | { ok: true; applied: number }
  | {
      ok: false;
      reason: string;
      rejected?: readonly { index: number; reason: string }[];
    };

/** 적용 한 번의 결과를 기록 칸으로 (순수). 몸 정보 줄의 값은 가린다(19.2 "적용 결과"). */
export function applyLogOf(
  actions: readonly unknown[],
  outcome: AssistantApplyOutcome,
): {
  applyState: "applied" | "rejected";
  applyResult: AssistantLogApplyResult;
} | null {
  const lines = actions.map(maskBodyFields);
  if (outcome.ok) {
    return {
      applyState: "applied",
      applyResult: { lines, rejected: null, reason: null },
    };
  }
  if (
    outcome.reason !== "rejected" &&
    outcome.reason !== "conversation_ended" &&
    outcome.reason !== "not_found"
  ) {
    return null;
  }
  return {
    applyState: "rejected",
    applyResult: {
      lines,
      rejected:
        outcome.reason === "rejected"
          ? (outcome.rejected ?? []).map(({ index, reason }) => ({
              index,
              reason,
            }))
          : null,
      reason: outcome.reason,
    },
  };
}

// ── 몸 정보 가림 (19.2, Q-V3-59 A, ★23) ──────────────────────────────────

/** 가린 값 자리에 남는 글자. */
export const MASKED = "[가림]";

/**
 * 몸 정보 값의 칸 이름 (body_profiles·weight_records의 값, 몸 정보 도구 입력, 미리 보기 줄, 계산 정보, 나이 사유).
 * 하루 기준(kcal·proteinG·dailyKcal·dailyProteinG), 날짜(date·from·to), 키 출처(heightSource)는 값이 아니라 남긴다.
 */
export const BODY_VALUE_FIELDS: ReadonlySet<string> = new Set([
  "birthYear",
  "sex",
  "heightCm",
  "weightKg",
  "skeletalMuscleKg",
  "bmrKcal",
  "bmrMeasuredOn",
  "activity",
  "strengthTraining",
  "goalKind",
  "goalAmountKg",
  "goalWeeks",
  "goalMonths",
  "goalUntil",
  "age",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** {field, before, after}·{field, value} 모양(바뀐 값·지금 값)의 칸 이름이 몸 정보 칸인가. */
function isBodyFieldEntry(value: Record<string, unknown>): boolean {
  return typeof value.field === "string" && BODY_VALUE_FIELDS.has(value.field);
}

const ENTRY_VALUE_KEYS = ["before", "after", "value"];

/**
 * 몸 정보 칸의 값을 "[가림]"으로 (깊이 모두). null은 그대로 둔다(값이 있었는지는 남긴다). 받은 값은 고치지 않는다.
 * 몸 정보 칸 이름의 바뀐 값·지금 값({field, before, after}, {field, value})도 가린다.
 */
export function maskBodyFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(maskBodyFields);
  if (!isRecord(value)) return value;
  const bodyEntry = isBodyFieldEntry(value);
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => {
      const masked =
        BODY_VALUE_FIELDS.has(key) ||
        (bodyEntry && ENTRY_VALUE_KEYS.includes(key));
      if (masked) return [key, item === null ? null : MASKED];
      return [key, maskBodyFields(item)];
    }),
  );
}

/** 몸 정보 칸에 든 숫자들 (가리기 전 값에서). AI가 쓴 글에서 같은 숫자를 가릴 때 쓴다. */
export function bodyNumbersIn(value: unknown): number[] {
  if (Array.isArray(value)) return value.flatMap(bodyNumbersIn);
  if (!isRecord(value)) return [];
  const bodyEntry = isBodyFieldEntry(value);
  return Object.entries(value).flatMap(([key, item]) => {
    if (
      BODY_VALUE_FIELDS.has(key) ||
      (bodyEntry && ENTRY_VALUE_KEYS.includes(key))
    ) {
      return typeof item === "number" ? [item] : [];
    }
    return bodyNumbersIn(item);
  });
}

/** 글 안의 숫자 가운데 몸 값과 같은 것("73"·"73.0"·"1,659.75")을 "[가림]"으로. 다른 글자는 그대로다. */
export function maskNumbersInText(
  text: string,
  numbers: readonly number[],
): string {
  if (numbers.length === 0) return text;
  const values = new Set(numbers);
  return text.replace(NUMBER_PATTERN, (found) =>
    values.has(Number(found.replaceAll(",", ""))) ? MASKED : found,
  );
}

/** AI가 쓴 글이 든 도구 입력 칸 (19.2 "AI가 쓴 글"). 이 칸의 몸 값 숫자를 가린다. */
const AI_TEXT_INPUTS: Readonly<Record<string, string>> = {
  report_unhandled: "quote",
  answer_question: "text",
  ask_clarification: "question",
};

function maskAiTextField(
  value: unknown,
  field: string,
  numbers: readonly number[],
): unknown {
  if (!isRecord(value) || typeof value[field] !== "string") return value;
  return { ...value, [field]: maskNumbersInText(value[field], numbers) };
}

/** 가리기 전 기록 줄의 부분들 (data/assistant-log.ts가 요청 안에서 모은 것). */
export type AssistantLogParts = {
  steps: AssistantLogStep[];
  reply: AssistantLogReply | null;
  answerCheck: AssistantLogAnswerCheck | null;
  draft: AssistantLogDraft | null;
  /** 서버가 지은 몸무게 변화 답(B3-63)이 답 글이면 참: 답 글을 통째로 가린다. */
  weightChangeAnswered: boolean;
};

/**
 * 19.2 가림을 한 번에 한다 (순수). bodyNumbers는 그 요청에서 서버가 본 몸 값(문맥에 넣은 몸 정보·몸무게 기록 등, 부르는 쪽이 모음).
 * 도구 입력·결과·줄에 든 몸 값도 더해 AI가 쓴 글(답·되묻기·알림 조각·거른 답)의 같은 숫자를 가린다. 내 문장 칸은 여기 없다(가리지 않는다).
 */
export function maskAssistantLogParts(
  parts: AssistantLogParts,
  bodyNumbers: readonly number[],
): Omit<AssistantLogParts, "weightChangeAnswered"> {
  const numbers = [
    ...bodyNumbers,
    ...bodyNumbersIn(parts.steps),
    ...bodyNumbersIn(parts.reply?.lines ?? []),
    ...bodyNumbersIn(parts.reply?.notes ?? []),
  ];
  const steps = parts.steps.map((step) => ({
    call: step.call,
    tools: step.tools.map((tool) => {
      const field = AI_TEXT_INPUTS[tool.name];
      const input = maskBodyFields(tool.input);
      return {
        name: tool.name,
        input:
          field === undefined ? input : maskAiTextField(input, field, numbers),
        result: maskBodyFields(tool.result),
      };
    }),
  }));
  const reply =
    parts.reply === null
      ? null
      : {
          kind: parts.reply.kind,
          text:
            parts.reply.text === null
              ? null
              : parts.weightChangeAnswered
                ? MASKED
                : maskNumbersInText(parts.reply.text, numbers),
          lines: parts.reply.lines.map(
            (line) => maskBodyFields(line) as AssistantLogLine,
          ),
          notes: parts.reply.notes.map((note) =>
            maskAiTextField(maskBodyFields(note), "quote", numbers),
          ),
        };
  const values = new Set(numbers);
  const answerCheck =
    parts.answerCheck === null
      ? null
      : {
          reason: parts.answerCheck.reason,
          numbers: parts.answerCheck.numbers.map((number) =>
            typeof number === "number" && values.has(number) ? MASKED : number,
          ),
          text: maskNumbersInText(parts.answerCheck.text, numbers),
        };
  return { steps, reply, answerCheck, draft: parts.draft };
}
