import "server-only";

/**
 * T1 문장 → 할 일 목록 (B2-19, docs/api-v2.md 10.7). 서버 전용이다. 저장하지 않는다.
 *
 * 1. 문맥(오늘, 보고 있는 주의 칸·후보, 레시피)과 문장을 AI에 보내고, AI가 부른 도구를 줄로 쌓는다 (도구 왕복).
 *    한 문장에 AI 호출은 최대 4번이다 (B2-17 4번). 4번째 응답도 도구를 부르면 too_many_steps이고 목록은 없다.
 * 2. 쌓인 줄 가운데 예외(외식·스킵 표시)가 든 주가 초안이면 끝에 "나머지 새로 짜기" 줄을 주마다 하나 붙인다 (v2 Q9 B).
 *    그 줄은 오늘보다 앞선 날을 그대로 둔다 (v2 Q61 A). 확정된 주는 붙이지 않는다 (B2-19 10번).
 * 3. 전체 목록을 위에서부터 한 번에 미리 돌려 본다 (data/assistant/actions.ts). 거절된 줄은 사유(note)가 된다.
 *    새로 짜기 줄이 거절되면 그 사유만 오고 예외 줄은 남는다 (B2-19 14번).
 *
 * - 같은 칸(주)을 두 번 시키면 나중 것만 남는다 (마지막 말이 이긴다).
 * - AI는 askModel로 바꿔 끼운다. 테스트는 가짜 응답을 쓰고 AI 서비스를 부르지 않는다.
 * - 문장과 결과는 로그에 남기지 않는다 (사용 토큰 수만, data/ai/claude.ts).
 */
import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { getDb } from "../../db/client.ts";
import type { Database } from "../../db/database.ts";
import {
  type AssistantActionPreview,
  type AssistantActionRequest,
  type AssistantLineNotice,
  type AssistantProposalLine,
  type AssistantProposalNote,
  type CreateAssistantProposalResult,
  weekStartOfAction,
} from "../../domain/assistant-action.ts";
import { loadSavedWeek } from "../week-store.ts";
import { newRegenerateSeed, previewAssistantActions } from "./actions.ts";
import { ASSISTANT_SYSTEM, buildAssistantContext } from "./prompt.ts";
import { claudeAssistantTools, parseAssistantToolCall } from "./tools.ts";

/**
 * 입력의 최대 글자 수 (앞뒤 공백을 뗀 뒤, be 판단, docs/api-v2.md 10.8). 말로 시키는 문장과 붙여 넣는 레시피 글(B2-33)을
 * 같은 입력칸·같은 주소로 받으므로 레시피 글이 들어가는 길이로 둔다. 한글 4,000자는 약 12 KB라 본문 상한(16 KB) 안이다.
 */
export const ASSISTANT_TEXT_MAX_LENGTH = 4_000;

/** 한 문장에 AI를 부르는 최대 횟수 (B2-17 4번, 2026-11-29 컨펌). */
export const MAX_ASSISTANT_CALLS = 4;

/** AI가 부른 도구 하나. */
export type ModelToolUse = { id: string; name: string; input: unknown };

/** AI 응답 하나. content는 다음 요청에 그대로 되돌려 보낼 내용이다 (생각 블록 포함, 고치지 않는다). */
export type ModelReply = {
  stopReason: string | null;
  content: Anthropic.ContentBlockParam[];
  toolUses: readonly ModelToolUse[];
};

export type AskAssistantModel = (request: {
  system: string;
  tools: Anthropic.Tool[];
  messages: Anthropic.MessageParam[];
}) => Promise<ModelReply>;

/** AI 서비스 쪽 실패(네트워크, 5xx, 키 없음 등). askModel이 이것을 던지면 ai_failed가 된다. */
export class AssistantModelError extends Error {}

export type CreateAssistantProposalInput = {
  text: string;
  viewedWeek: string;
  selectedDay: string | null;
};

export type CreateAssistantProposalDeps = {
  /** 생략하면 앱의 DB. 테스트는 메모리 DB를 넘긴다. */
  db?: Database;
  today: string;
  askModel: AskAssistantModel;
  /** 테스트에서 새로 짜기 시드를 고정할 때만. */
  seed?: () => number;
};

/** 할 수 없는 부분을 알리는 도구. 할 일은 만들지 않는다. */
const REPORT_TOOL_NAME = "report_unhandled";
const ReportInput = z
  .object({
    reason: z
      .enum(["not_understood", "out_of_scope", "not_on_shopping_list"])
      .describe(
        "not_understood: 날짜·끼니를 정할 수 없음, out_of_scope: 식단 칸과 상관없는 일, not_on_shopping_list: 보고 있는 주의 장보기 품목에 없는 품목",
      ),
    quote: z.string().describe("그 부분의 문장 조각 (품목이면 품목 이름)"),
    screen: z
      .enum(["plan", "shopping", "recipes", "settings"])
      .nullable()
      .describe(
        "out_of_scope일 때 그 일을 할 수 있는 앱 화면. 쿠팡 주문·장보기는 shopping, 레시피 추가·수정은 recipes, 기준·치팅·싫어하는 재료·잠금 코드 넣기는 settings. 없으면 null",
      ),
  })
  .strict();

function reportTool(): Anthropic.Tool {
  return {
    name: REPORT_TOOL_NAME,
    description:
      "문장 가운데 할 일로 만들 수 없는 부분을 알린다. 저장하지 않는다. 사용자에게 이유가 보인다.",
    input_schema: zodOutputFormat(ReportInput)
      .schema as Anthropic.Tool.InputSchema,
    strict: true,
  };
}

/** 같은 대상을 가리키는 줄인지 보는 열쇠. 같은 열쇠면 나중 줄이 앞 줄을 대신한다. */
function targetKey(request: AssistantActionRequest): string {
  switch (request.type) {
    case "regenerate_week":
    case "confirm_week":
      return `${request.type} ${request.weekStart}`;
    case "set_shopping_check":
      return `check ${request.weekStart} ${request.ingredientId}`;
    case "rate_meal":
      return `rate ${request.date} ${request.slot}`;
    default:
      return `cell ${request.date} ${request.slot}`;
  }
}

/** 사유 하나. 빈 칸은 null로 채운다. */
function note(
  reason: AssistantProposalNote["reason"],
  fields: Partial<Omit<AssistantProposalNote, "reason">> = {},
): AssistantProposalNote {
  return {
    reason,
    date: null,
    slot: null,
    weekStart: null,
    ingredientId: null,
    quote: null,
    screen: null,
    ...fields,
  };
}

function noteFor(
  request: AssistantActionRequest,
  reason: AssistantProposalNote["reason"],
): AssistantProposalNote {
  switch (request.type) {
    case "regenerate_week":
    case "confirm_week":
      return note(reason, { weekStart: request.weekStart });
    case "set_shopping_check":
      return note(reason, {
        weekStart: request.weekStart,
        ingredientId: request.ingredientId,
      });
    default:
      return note(reason, { date: request.date, slot: request.slot });
  }
}

/**
 * 줄의 순서 (위에서부터 적용한다). 칸 바꾸기와 평가 → 새로 짜기 → 확정 → 장보기 체크.
 * 새로 짜기는 예외 칸을 남겨야 하므로 예외 뒤, 확정은 바뀐 식단 뒤, 장보기 체크는 확정된 목록 뒤다. 같은 단계 안은 말한 순서다.
 */
function phaseOf(request: AssistantActionRequest): number {
  switch (request.type) {
    case "regenerate_week":
      return 1;
    case "confirm_week":
      return 2;
    case "set_shopping_check":
      return 3;
    default:
      return 0;
  }
}

/** AI에게 돌려줄 도구 결과. 줄의 세부는 필요 없다 (토큰을 아낀다). */
function toolResultText(preview: AssistantActionPreview): string {
  if (!preview.outcome.ok) {
    return JSON.stringify({ ok: false, reason: preview.outcome.reason });
  }
  return JSON.stringify({ ok: true, action: preview.action });
}

type Loop =
  | {
      ok: true;
      requests: AssistantActionRequest[];
      notes: AssistantProposalNote[];
    }
  | { ok: false; reason: "too_many_steps" | "ai_failed" };

type Deps = CreateAssistantProposalDeps & { db: Database };

async function runToolLoop(
  input: CreateAssistantProposalInput,
  deps: Deps,
): Promise<Loop> {
  const context = await buildAssistantContext(
    {
      today: deps.today,
      viewedWeek: input.viewedWeek,
      selectedDay: input.selectedDay,
    },
    deps.db,
  );
  const tools = [...claudeAssistantTools(), reportTool()];
  const messages: Anthropic.MessageParam[] = [
    { role: "user", content: `${context}\n\n문장: ${input.text}` },
  ];
  let accepted: AssistantActionRequest[] = [];
  const refused = new Map<string, AssistantProposalNote>();
  const reported: AssistantProposalNote[] = [];

  for (let call = 1; call <= MAX_ASSISTANT_CALLS; call += 1) {
    let reply: ModelReply;
    try {
      reply = await deps.askModel({
        system: ASSISTANT_SYSTEM,
        tools,
        messages,
      });
    } catch (error) {
      if (error instanceof AssistantModelError) {
        return { ok: false, reason: "ai_failed" };
      }
      throw error;
    }
    if (reply.stopReason === "refusal" || reply.stopReason === "max_tokens") {
      return { ok: false, reason: "ai_failed" };
    }
    if (reply.stopReason !== "tool_use" || reply.toolUses.length === 0) break;
    if (call === MAX_ASSISTANT_CALLS) {
      return { ok: false, reason: "too_many_steps" };
    }

    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const use of reply.toolUses) {
      if (use.name === REPORT_TOOL_NAME) {
        const parsed = ReportInput.safeParse(use.input);
        if (parsed.success) {
          reported.push(
            note(parsed.data.reason, {
              quote: parsed.data.quote,
              screen:
                parsed.data.reason === "out_of_scope"
                  ? parsed.data.screen
                  : null,
            }),
          );
        }
        results.push({
          type: "tool_result",
          tool_use_id: use.id,
          content: JSON.stringify({ ok: parsed.success }),
          is_error: !parsed.success,
        });
        continue;
      }
      const parsed = parseAssistantToolCall(use.name, use.input, deps);
      if (!parsed.ok) {
        results.push({
          type: "tool_result",
          tool_use_id: use.id,
          content: JSON.stringify({ ok: false, reason: parsed.reason }),
          is_error: true,
        });
        continue;
      }
      const key = targetKey(parsed.request);
      const others = accepted.filter((request) => targetKey(request) !== key);
      const previews = await previewAssistantActions(
        [...others, parsed.request],
        { today: deps.today },
        deps.db,
      );
      const preview = previews.at(-1);
      if (preview === undefined) throw new Error("미리 보기 결과가 없다");
      if (preview.outcome.ok) {
        accepted = [...others, preview.action];
        refused.delete(key);
      } else {
        refused.set(key, noteFor(preview.action, preview.outcome.reason));
      }
      results.push({
        type: "tool_result",
        tool_use_id: use.id,
        content: toolResultText(preview),
      });
    }
    messages.push({ role: "assistant", content: reply.content });
    messages.push({ role: "user", content: results });
  }

  const acceptedKeys = new Set(accepted.map(targetKey));
  const notes = [
    ...[...refused.entries()]
      .filter(([key]) => !acceptedKeys.has(key))
      .map(([, note]) => note),
    ...reported,
  ];
  return { ok: true, requests: accepted, notes };
}

function noticesOf(
  request: AssistantActionRequest,
  isRestRegeneration: boolean,
): AssistantLineNotice[] {
  if (request.type === "regenerate_week") {
    return isRestRegeneration
      ? ["swapped_meals_may_change", "keeps_out_meals"]
      : ["keeps_out_meals"];
  }
  if (
    (request.type === "mark_meal_out" ||
      request.type === "remember_meal_out") &&
    request.kind === null
  ) {
    return ["choose_out_kind"];
  }
  return [];
}

/** 문장 하나를 할 일 목록으로 만든다. DB에는 아무것도 남지 않는다. */
export async function createAssistantProposal(
  input: CreateAssistantProposalInput,
  options: CreateAssistantProposalDeps,
): Promise<CreateAssistantProposalResult> {
  const deps: Deps = { ...options, db: options.db ?? getDb() };
  const loop = await runToolLoop(input, deps);
  if (!loop.ok) return loop;

  // v2 Q9 B: 예외(표시)가 든 초안 주는 새로 짜기 한 줄. 확정된 주와 기억해 두기(식단 없음)는 붙이지 않는다.
  // 사용자가 같은 주를 다시 짜 달라고도 했으면 그 줄 하나로 합치고, 예외 뒤라 오늘보다 앞선 날은 그대로 둔다 (Q61 A).
  const exceptionWeeks = new Set(
    loop.requests
      .filter((request) => request.type === "mark_meal_out")
      .map(weekStartOfAction),
  );
  const rest = new Set<string>();
  const requests = loop.requests.map((request) => {
    if (request.type !== "regenerate_week") return request;
    if (!exceptionWeeks.has(request.weekStart)) return request;
    rest.add(request.weekStart);
    return { ...request, keepPastDays: true };
  });
  for (const weekStart of exceptionWeeks) {
    if (rest.has(weekStart)) continue;
    if ((await loadSavedWeek(deps.db, weekStart))?.status !== "draft") continue;
    rest.add(weekStart);
    requests.push({
      type: "regenerate_week",
      weekStart,
      seed: (deps.seed ?? newRegenerateSeed)(),
      keepPastDays: true,
    });
  }
  const ordered = requests
    .map((request, index) => ({ request, index }))
    .sort(
      (a, b) => phaseOf(a.request) - phaseOf(b.request) || a.index - b.index,
    )
    .map(({ request }) => request);

  const previews = await previewAssistantActions(
    ordered,
    { today: deps.today },
    deps.db,
  );
  const lines: AssistantProposalLine[] = [];
  const notes: AssistantProposalNote[] = [...loop.notes];
  for (const preview of previews) {
    if (!preview.outcome.ok) {
      notes.push(noteFor(preview.action, preview.outcome.reason));
      continue;
    }
    const isRest =
      preview.action.type === "regenerate_week" &&
      rest.has(preview.action.weekStart);
    lines.push({
      id: `line-${lines.length + 1}`,
      preview,
      notices: noticesOf(preview.action, isRest),
    });
  }

  if (lines.length === 0 && notes.length === 0) {
    notes.push(note("not_understood"));
  }
  return { ok: true, proposal: { lines, notes } };
}
