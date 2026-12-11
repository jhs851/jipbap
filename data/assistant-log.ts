import "server-only";

/**
 * 말로 시키기 기록 남기기 (v3 묶음 바 B3-76, docs/api-v3.md 19.1~19.3). 서버 전용이다.
 *
 * - 요청 하나 = 기록 줄 하나. 대화 막대로 들어와 AI를 부르기 시작한 요청만(한 문장 일, 대화 한 턴, 초안, 실패).
 *   AI를 부르기 전의 거절과 같은 키로 저장된 응답을 다시 받은 요청은 남기지 않는다(19.1).
 * - 요청 처음에 기록 동의(hasValidAssistantLogConsent)를 본다. 없으면 기록할 것을 모으지도 않는다(B3-76 8번).
 * - 요청 중에는 AssistantLogRecorder(서버 메모리)에 모으고, 응답을 만든 직후 한 번 넣는다. 넣을 때 대화 쓰기 잠금 안에서 동의를 다시 본다
 *   (끄기와 엇갈려 끈 뒤에 줄이 남지 않게, 19.3).
 * - 넣기가 실패해도 응답은 그대로다(B3-76 9번). 서버 로그에는 오류 종류·Postgres 코드 한 줄만 — 오류 객체에는 넣으려던 값(내 문장)이 있어 찍지 않는다.
 * - 몸 정보 값은 넣기 직전에 가린다(domain/assistant-log.ts maskAssistantLogParts, 19.2). 내 문장(user_text)은 그대로다.
 * - 같은 요청의 ai_usage 줄 번호는 collectAiUsageIds(data/ai-usage.ts)로 모은다(B3-76 10번).
 */
import { createHash } from "node:crypto";
import type Anthropic from "@anthropic-ai/sdk";
import { and, desc, eq, isNotNull, lte } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { assistantLogs, bodyProfiles, weightRecords } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import type { AssistantProposalLine } from "../domain/assistant-action.ts";
import type { AnswerCheck } from "../domain/assistant-answer.ts";
import { BODY_INFO_FEATURE } from "../domain/assistant-body-action.ts";
import {
  ASSISTANT_LOG_RETENTION_MS,
  type AssistantApplyOutcome,
  type AssistantLogContext,
  type AssistantLogDraft,
  type AssistantLogDraftResult,
  type AssistantLogEntry,
  type AssistantLogFailure,
  type AssistantLogLine,
  type AssistantLogLink,
  type AssistantLogReply,
  type AssistantLogStep,
  applyLogOf,
  assistantLogPathOf,
  changedSlotsOf,
  initialApplyStateOf,
  maskAssistantLogParts,
} from "../domain/assistant-log.ts";
import type { AssistantTurnResult } from "../domain/conversation.ts";
import type { CreateRecipeDraftResult } from "../domain/recipe-draft.ts";
import { collectAiUsageIds } from "./ai-usage.ts";
import type {
  CreateAssistantProposalInput,
  ModelToolUse,
} from "./assistant/proposal.ts";
import type { RecipeDraftSource } from "./assistant/recipe-draft.ts";
import { hasValidAssistantLogConsent } from "./assistant-log-consent.ts";
import { lockConversationWrites } from "./conversations.ts";

/** 지시문 + 도구 목록 JSON의 SHA-256 앞 12자 (19.1 prompt_ref). */
function promptHashOf(system: string, tools: readonly unknown[]): string {
  return createHash("sha256")
    .update(system)
    .update(JSON.stringify(tools))
    .digest("hex")
    .slice(0, 12);
}

function lineLogOf(line: AssistantProposalLine): AssistantLogLine {
  const { preview } = line;
  return {
    action: preview.action,
    ok: preview.outcome.ok,
    reason: preview.outcome.ok ? null : preview.outcome.reason,
    fields: preview.fields,
    changedSlots: changedSlotsOf(preview),
    notices: line.notices,
  };
}

function draftSourceOf(source: RecipeDraftSource): AssistantLogDraft {
  switch (source.kind) {
    case "menu":
      return { source: "menu", menu: source.text, link: null, result: null };
    case "text":
      return { source: "text", menu: null, link: null, result: null };
    case "link":
      return {
        source: "link",
        menu: null,
        link: { url: source.url, ok: false, reason: null, chars: null },
        result: null,
      };
  }
}

function draftResultOf(
  result: CreateRecipeDraftResult,
): AssistantLogDraftResult {
  if (!result.ok) return { ok: false, reason: result.reason };
  const { input, notes } = result.draft;
  return {
    ok: true,
    name: input.name,
    meals: (input.meals ?? []).map(String),
    slot: input.slot,
    lines: input.ingredients.map((line) =>
      line.kind === "existing"
        ? {
            name: null,
            amount: line.amount,
            unit: null,
            ingredientId: line.ingredientId,
          }
        : {
            name: line.name,
            amount: line.amount,
            unit: line.unit,
            ingredientId: null,
          },
    ),
    notes,
    kcal: input.kcal,
    proteinG: input.proteinG,
    carbG: input.carbG,
    fatG: input.fatG,
    stepsChars: input.steps == null ? null : [...input.steps].length,
  };
}

/** 기록을 시작하는 요청: 누구의, 어느 주소로 들어온, 어떤 문장인지와 받은 때. */
export type AssistantLogRequest = {
  userId: UserId;
  entry: AssistantLogEntry;
  input: CreateAssistantProposalInput;
  idempotencyKey: string | null;
  today: string;
  startedAt: number;
};

/**
 * 요청 하나의 기록 모음 (서버 메모리). 대화 고리(runToolLoop)·초안(createRecipeDraft)이 deps.log로 받아 채운다.
 * 기록 동의가 있는 요청에만 만든다(startAssistantLog). 값은 가리기 전 그대로 모으고, 넣을 때 가린다.
 */
export class AssistantLogRecorder {
  readonly aiUsageIds: number[] = [];
  readonly context: AssistantLogContext;
  private readonly steps: AssistantLogStep[] = [];
  private aiCalls = 0;
  private failureDetail: string | null = null;
  private assistantPromptHash: string | null = null;
  private draftPromptHash: string | null = null;
  private answerCheck: AnswerCheck | null = null;
  private answerCheckText: string | null = null;
  private draft: AssistantLogDraft | null = null;
  private menuRecommended = false;
  private weightChangeAnswered = false;

  readonly userId: UserId;
  readonly entry: AssistantLogEntry;
  readonly input: CreateAssistantProposalInput;
  readonly idempotencyKey: string | null;
  readonly startedAt: number;

  constructor(request: AssistantLogRequest) {
    const { input, today } = request;
    this.userId = request.userId;
    this.entry = request.entry;
    this.input = input;
    this.idempotencyKey = request.idempotencyKey;
    this.startedAt = request.startedAt;
    this.context = {
      today,
      viewedWeek: input.viewedWeek,
      selectedDay: input.selectedDay,
      features: [...(input.features ?? [])],
      bodyInfoIncluded: false,
      previousTurns: input.history?.length ?? 0,
    };
  }

  /** 대화 고리가 문맥을 만든 뒤: 문맥에 몸 정보 줄을 넣었나. */
  bodyInfoIncluded(included: boolean): void {
    this.context.bodyInfoIncluded = included;
  }

  /** 실제로 보낸 지시문과 도구 목록. */
  assistantPrompt(system: string, tools: readonly Anthropic.Tool[]): void {
    this.assistantPromptHash = promptHashOf(system, tools);
  }

  draftPrompt(system: string): void {
    this.draftPromptHash = promptHashOf(system, []);
  }

  /** AI 호출 하나의 응답: 나온 도구들을 순서대로 적어 둔다 (결과는 서버가 돌린 뒤 toolResult로). */
  modelReplied(call: number, toolUses: readonly ModelToolUse[]): void {
    this.steps.push({
      call,
      tools: toolUses.map((use) => ({
        name: use.name,
        input: use.input,
        result: null,
      })),
    });
  }

  /** call번째 호출의 index번째 도구의 서버 결과. */
  toolResult(call: number, index: number, result: unknown): void {
    const tool = this.steps.find((step) => step.call === call)?.tools[index];
    if (tool !== undefined) tool.result = result;
  }

  /** AI 실패의 짧은 코드 (오류 글은 넣지 않는다). 처음 것만 남긴다. */
  failed(detail: string): void {
    this.failureDetail ??= detail;
  }

  /**
   * AI를 부르는 함수를 감싸 호출 수를 센다. AI 서비스 실패면 그 코드를 남기고 그대로 던진다.
   * 대화 고리·초안·새 메뉴 판정 호출을 모두 이것으로 센다(19.1 ai_calls).
   */
  counted<A extends unknown[], R>(
    fn: (...args: A) => Promise<R>,
  ): (...args: A) => Promise<R> {
    return async (...args: A) => {
      this.aiCalls += 1;
      try {
        return await fn(...args);
      } catch (error) {
        // AssistantModelError의 detail (proposal.ts를 값으로 import하면 순환이라 모양으로 본다)
        if (
          error instanceof Error &&
          "detail" in error &&
          typeof error.detail === "string"
        ) {
          this.failed(error.detail);
        }
        throw error;
      }
    };
  }

  draftStarted(source: RecipeDraftSource): void {
    this.draft = draftSourceOf(source);
  }

  linkRead(link: Omit<AssistantLogLink, "url">): void {
    if (this.draft?.link == null) return;
    this.draft.link = { url: this.draft.link.url, ...link };
  }

  draftFinished(result: CreateRecipeDraftResult): void {
    if (this.draft === null) return;
    this.draft.result = draftResultOf(result);
  }

  /** 답 검사가 AI 답을 거름 (B3-76 7번). */
  answerChecked(answer: string, check: AnswerCheck): void {
    if (check.ok) return;
    this.answerCheck = check;
    this.answerCheckText = answer;
  }

  /** 이번 되묻기는 서버가 지은 새 메뉴 추천 글이다 (B3-69). */
  menuRecommendationShown(): void {
    this.menuRecommended = true;
  }

  /** 답 글이 서버가 지은 몸무게 변화 답이다 (B3-63, 통째로 가림). */
  weightChangeAnswer(): void {
    this.weightChangeAnswered = true;
  }

  private replyOf(result: AssistantTurnResult): AssistantLogReply | null {
    if (!result.ok) return null;
    if ("clarification" in result) {
      return {
        kind: this.menuRecommended ? "menu_recommendation" : "clarification",
        text: result.clarification.question,
        lines: [],
        notes: [],
      };
    }
    if ("recipeDraft" in result) {
      return { kind: "recipe_draft", text: null, lines: [], notes: [] };
    }
    const { lines, notes, answer } = result.proposal;
    return {
      kind: lines.length === 0 && answer !== null ? "answer" : "proposal",
      text: answer,
      lines: lines.map(lineLogOf),
      notes: [...notes],
    };
  }

  /**
   * 넣을 줄 (가림 전 부분을 가림 함수에 넘긴다). result가 null이면 서버 예외(server_error).
   * bodyNumbers: 그 요청에서 서버가 본 몸 값(문맥의 몸 정보·몸무게 기록).
   */
  rowOf(
    outcome: {
      result: AssistantTurnResult | null;
      conversationId: number | null;
      turnNo: number | null;
    },
    bodyNumbers: readonly number[],
    now: number,
  ): typeof assistantLogs.$inferInsert {
    const { result } = outcome;
    const failure: AssistantLogFailure | null =
      result === null ? "server_error" : result.ok ? null : result.reason;
    const masked = maskAssistantLogParts(
      {
        steps: this.steps,
        reply: result === null ? null : this.replyOf(result),
        answerCheck:
          this.answerCheck === null || this.answerCheck.ok
            ? null
            : {
                reason: this.answerCheck.reason,
                numbers: [...this.answerCheck.numbers],
                text: this.answerCheckText ?? "",
              },
        draft: this.draft,
        weightChangeAnswered: this.weightChangeAnswered,
      },
      bodyNumbers,
    );
    return {
      userId: this.userId,
      createdAt: new Date(now),
      applyState: initialApplyStateOf({
        replyKind: masked.reply?.kind ?? null,
        lineCount: masked.reply?.lines.length ?? 0,
        conversationId: outcome.conversationId,
        features: this.context.features,
      }),
      path: assistantLogPathOf({
        hasDraft: this.draft !== null,
        conversationId: outcome.conversationId,
      }),
      entry: this.entry,
      conversationId: outcome.conversationId,
      turnNo: outcome.conversationId === null ? null : outcome.turnNo,
      idempotencyKey: this.idempotencyKey,
      userText: this.input.text,
      context: this.context,
      steps: masked.steps,
      draft: masked.draft,
      reply: masked.reply,
      answerCheck: masked.answerCheck,
      failure,
      failureDetail:
        failure === null
          ? null
          : failure === "server_error"
            ? "exception"
            : this.failureDetail,
      durationMs: Math.max(0, Math.round(now - this.startedAt)),
      aiCalls: this.aiCalls,
      aiUsageIds: [...this.aiUsageIds],
      promptRef: {
        commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
        assistantPromptHash: this.assistantPromptHash,
        draftPromptHash: this.draftPromptHash,
      },
    };
  }
}

/** 서버 로그 한 줄의 오류 종류: 이름과 Postgres 코드만 (값·문장 없음). */
function errorKindOf(error: unknown): string {
  const name = error instanceof Error ? error.name : typeof error;
  const codeOf = (value: unknown): string | null =>
    typeof value === "object" &&
    value !== null &&
    "code" in value &&
    typeof value.code === "string"
      ? value.code
      : null;
  const code =
    codeOf(error) ??
    (error instanceof Error ? codeOf(error.cause) : null) ??
    null;
  return code === null ? name : `${name} ${code}`;
}

function logFailure(error: unknown): void {
  console.error(`[말로 시키기 기록] 남기지 못했습니다 (${errorKindOf(error)})`);
}

/**
 * 요청 처음: 기록 동의가 있으면 모음을 만든다. 없으면 null(아무것도 모으지 않는다). 동의 확인이 실패해도 요청은 그대로 간다(null).
 */
export async function startAssistantLog(
  request: AssistantLogRequest,
  db: Database,
): Promise<AssistantLogRecorder | null> {
  try {
    if (!(await hasValidAssistantLogConsent(request.userId, db))) return null;
  } catch (error) {
    logFailure(error);
    return null;
  }
  return new AssistantLogRecorder(request);
}

/** AI를 부르는 부분을 감싼다: 그 안의 ai_usage 줄 번호가 기록에 모인다. 기록이 없으면 그대로 부른다. */
export function withAssistantLog<T>(
  log: AssistantLogRecorder | null,
  fn: () => Promise<T>,
): Promise<T> {
  return log === null ? fn() : collectAiUsageIds(log.aiUsageIds, fn);
}

/**
 * 그 요청에서 서버가 본 몸 값 (19.2 "몸 값 목록"): 몸 정보를 다룰 수 있는 요청(features에 body_info)이면 저장된 태어난 해·키·
 * 넣은 기초대사량·목표 양과 몸무게 기록의 몸무게·골격근량. 도구 입력·미리 보기의 몸 값은 가림 함수가 따로 더한다.
 */
async function bodyNumbersOf(
  log: AssistantLogRecorder,
  db: Database,
): Promise<number[]> {
  if (!log.context.features.includes(BODY_INFO_FEATURE)) return [];
  const [profile] = await db
    .select({
      birthYear: bodyProfiles.birthYear,
      heightCm: bodyProfiles.heightCm,
      bmrKcal: bodyProfiles.bmrKcal,
      goalAmountKg: bodyProfiles.goalAmountKg,
    })
    .from(bodyProfiles)
    .where(eq(bodyProfiles.userId, log.userId));
  const records = await db
    .select({
      weightKg: weightRecords.weightKg,
      skeletalMuscleKg: weightRecords.skeletalMuscleKg,
    })
    .from(weightRecords)
    .where(eq(weightRecords.userId, log.userId));
  return [
    ...Object.values(profile ?? {}),
    ...records.flatMap((record) => [record.weightKg, record.skeletalMuscleKg]),
  ].filter((value): value is number => typeof value === "number");
}

/**
 * 응답을 만든 직후 한 번 넣는다 (19.3). 대화 쓰기 잠금 안에서 동의를 다시 보고, 그사이 껐으면 넣지 않는다.
 * 실패해도 던지지 않는다(응답은 그대로, 로그 한 줄).
 */
export async function saveAssistantLog(
  log: AssistantLogRecorder | null,
  outcome: {
    result: AssistantTurnResult | null;
    conversationId: number | null;
    turnNo: number | null;
  },
  db: Database,
  now: number = Date.now(),
): Promise<void> {
  if (log === null) return;
  try {
    const row = log.rowOf(outcome, await bodyNumbersOf(log, db), now);
    await db.transaction(async (tx) => {
      await lockConversationWrites(tx, log.userId);
      if (!(await hasValidAssistantLogConsent(log.userId, tx))) return;
      await tx.insert(assistantLogs).values(row);
    });
  } catch (error) {
    logFailure(error);
  }
}

/**
 * 적용 결과를 기록 줄에 잇는다 (B3-77, api-v3 19.4). 적용이 끝난 뒤(성공이든 규칙 거절이든) 따로 한 번 쓴다 — 적용 트랜잭션 밖이라
 * 거절의 되돌림과 상관없고, 기록 쓰기가 실패해도 적용 응답은 그대로다(로그 한 줄).
 * - 대화 안 목록: conversationId로 그 대화의 가장 최근 목록 줄(적용 상태가 있는 줄).
 * - 한 문장 목록: requestKey(그 문장의 Idempotency-Key)가 같은 그 사람의 가장 최근 목록 줄. 대화 번호가 있으면 그것을 먼저 본다.
 * - 둘 다 없거나 맞는 줄이 없으면 아무것도 하지 않는다(빌드 8 등: 처음 상태 unknown 그대로, B3-77 6번).
 * - 레시피 초안을 저장했는지는 남기지 않는다(★22): 초안 저장은 이 길이 아니다.
 * - apply_result는 마지막 적용 시도다. 한 번 applied가 된 줄은 뒤 시도가 거절이어도 applied·applied_at을 그대로 둔다.
 */
export async function recordAssistantLogApply(
  request: {
    userId: UserId;
    conversationId: number | null;
    requestKey: string | null;
    actions: readonly unknown[];
  },
  outcome: AssistantApplyOutcome,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<void> {
  const { userId, conversationId, requestKey } = request;
  if (conversationId === null && requestKey === null) return;
  const logged = applyLogOf(request.actions, outcome);
  if (logged === null) return;
  try {
    await db.transaction(async (tx) => {
      await lockConversationWrites(tx, userId);
      const [target] = await tx
        .select({ id: assistantLogs.id, applyState: assistantLogs.applyState })
        .from(assistantLogs)
        .where(
          and(
            eq(assistantLogs.userId, userId),
            isNotNull(assistantLogs.applyState),
            conversationId !== null
              ? eq(assistantLogs.conversationId, conversationId)
              : eq(assistantLogs.idempotencyKey, requestKey ?? ""),
          ),
        )
        .orderBy(desc(assistantLogs.id))
        .limit(1);
      if (target === undefined) return;
      await tx
        .update(assistantLogs)
        .set({
          // 이미 적용한 목록의 뒤 시도가 거절이면(끝난 대화에 다시 보냄 등) 적용함은 그대로 두고 마지막 시도만 적는다
          applyState:
            target.applyState === "applied" ? "applied" : logged.applyState,
          applyResult: logged.applyResult,
          ...(logged.applyState === "applied" ? { appliedAt: now } : {}),
        })
        .where(eq(assistantLogs.id, target.id));
    });
  } catch (error) {
    logFailure(error);
  }
}

/**
 * 남긴 지 90일이 지난 기록 줄을 지운다 (매일 정리, B3-78 1번, api-v3 19.6). 90일 0분은 지우고 89일 23시간은 남긴다.
 * 지운 개수만 돌려준다. 기간이 지나 지운 것은 "지운 일"을 남기지 않는다(복원해도 다음 정리가 지운다).
 */
export async function purgeExpiredAssistantLogs(
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - ASSISTANT_LOG_RETENTION_MS);
  const purged = await db
    .delete(assistantLogs)
    .where(lte(assistantLogs.createdAt, cutoff))
    .returning({ id: assistantLogs.id });
  return purged.length;
}

/** 서버 로그 한 줄용 오류 종류 (값·문장 없음). 매일 정리의 실패 줄에도 쓴다. */
export function assistantLogErrorKindOf(error: unknown): string {
  return errorKindOf(error);
}
