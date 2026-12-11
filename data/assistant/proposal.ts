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
 * - 묻는 말(B2-30, 10.11)은 읽기 도구(read-tools.ts)로 값을 읽고 answer_question으로 답한다. 답의 숫자는 읽은 값에 있어야
 *   내보낸다 (domain/assistant-answer.ts). 답은 줄을 적용하기 전, 지금 저장된 값 기준이다.
 * - 같은 칸(주)을 두 번 시키면 나중 것만 남는다 (마지막 말이 이긴다).
 * - AI는 askModel로 바꿔 끼운다. 테스트는 가짜 응답을 쓰고 AI 서비스를 부르지 않는다.
 * - 문장과 결과는 로그에 남기지 않는다 (사용 토큰 수만, data/ai/claude.ts).
 * - 되묻기 (v3 B3-38, api-v3 8.4·8.7): 요청의 features에 "conversation"이 있을 때만 ask_clarification 도구를 도구 목록 **맨 뒤**에 붙인다
 *   (옛 앱 빌드의 요청과 지시문·도구 앞부분 캐시는 그대로). AI가 그것을 부르면 이번 턴은 되묻기로 끝나고 다른 도구는 버린다.
 *   이어 말하기는 앞 턴들(history)의 "사용자 말 + AI가 보인 것"만 다시 보낸다. 앞 턴의 도구 왕복은 다시 보내지 않는다.
 * - 몸 정보 (v3 B3-44, api-v3 8.14): features에 "body_info"가 있을 때만 몸 정보 도구를 목록 **맨 뒤**(되묻기 도구 뒤)에 붙인다.
 *   ① 없음은 사유(몸 정보 화면 안내), ② 없음은 그 턴 전체가 body_ai_consent_required다(그 요청에서 AI는 저장된 몸 정보를 받지 않았다).
 *   하루 기준 줄은 목록 맨 뒤에서 앞 줄(몸 정보 저장·몸무게 기록)을 적용한 상태로 계산하고, 몸 정보 저장 줄이 있으면 서버가 붙인다.
 *   AI에게 돌려주는 도구 결과는 aiViewOfBodyLine으로 거른다(건강 앱 출처 값으로 계산한 숫자는 보내지 않음, 팀 기본값 9).
 */
import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../db/client.ts";
import type { Database } from "../../db/database.ts";
import { recipes } from "../../db/schema.ts";
import type { UserId } from "../../domain/account.ts";
import type { AiUsageKind } from "../../domain/ai-usage.ts";
import type {
  AssistantActionOutcome,
  AssistantActionPreview,
  AssistantActionRequest,
  AssistantLineNotice,
  AssistantProposalLine,
  AssistantProposalNote,
  CreateAssistantProposalResult,
} from "../../domain/assistant-action.ts";
import { checkAssistantAnswer } from "../../domain/assistant-answer.ts";
import {
  BODY_INFO_FEATURE,
  isBodyAction,
} from "../../domain/assistant-body-action.ts";
import {
  BUNDLE_BA_CHAT_FEATURE,
  isNewIngredientDependent,
} from "../../domain/assistant-ingredient-action.ts";
import { MASKED, previewLogOf } from "../../domain/assistant-log.ts";
import {
  matchByName,
  normalizeEntityName,
} from "../../domain/assistant-settings-action.ts";
import {
  type AssistantTurnResult,
  CONVERSATION_FEATURE,
} from "../../domain/conversation.ts";
import { weekStartOf } from "../../domain/date.ts";
import {
  formatMenuRecommendation,
  NO_MENU_RECOMMENDATION_TEXT,
  sameMenuName,
} from "../../domain/menu-recommendation.ts";
import { slotsOfMeal } from "../../domain/recipe.ts";
import type { AskJudgeModel } from "../ai/disliked-judge.ts";
import { askClaudeMenuJudgeFor } from "../ai/menu-dislike-judge.ts";
import {
  type AskRecipeDraftModel,
  askClaudeRecipeDraft,
  RECIPE_DRAFT_SYSTEM,
} from "../ai/recipe-draft-model.ts";
import type { AssistantLogRecorder } from "../assistant-log.ts";
import { loadSavedWeek } from "../week-store.ts";
import { newRegenerateSeed, previewAssistantActions } from "./actions.ts";
import {
  aiViewOfBodyLine,
  bodyToolGate,
  isBodyRequest,
  isDailyStandardRequest,
} from "./body-actions.ts";
import { BODY_CONTEXT_HEADER } from "./body-context.ts";
import {
  MENU_TOOL_NAME,
  menuCandidatesOf,
  menuRecommendationTool,
  recommendNewMenus,
  shownMenusOf,
} from "./menu-recommendation.ts";
import { ASSISTANT_SYSTEM, buildAssistantContext } from "./prompt.ts";
import {
  claudeAssistantReadTools,
  isAssistantReadTool,
  runAssistantReadTool,
} from "./read-tools.ts";
import { createRecipeDraft, type RecipeDraftSource } from "./recipe-draft.ts";
import type { FetchPageOptions } from "./safe-fetch.ts";
import {
  claudeAssistantBodyTools,
  claudeAssistantBundleBaTools,
  claudeAssistantTools,
  parseAssistantToolCall,
} from "./tools.ts";
import {
  answerWeightChange,
  WEIGHT_CHANGE_TOOL_NAME,
  weightChangeResultForAi,
  weightChangeTool,
} from "./weight-change.ts";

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
  /** 요청의 주인. AI 사용량을 이 사람의 것으로 남긴다 (B3-14). */
  userId: UserId;
  system: string;
  tools: Anthropic.Tool[];
  messages: Anthropic.MessageParam[];
  /**
   * 대화의 2턴째부터만 실는다 (B3-38, api-v3 8.4): 사용량을 assistant_turn으로 남기고, 마지막 메시지에 캐시 표시를 붙인다
   * (앞 턴들이 다음 턴의 캐시 앞부분이 되게). 첫 문장(v2와 같은 요청)에는 이 칸이 없다.
   */
  usageKind?: Extract<AiUsageKind, "assistant_turn">;
}) => Promise<ModelReply>;

/**
 * AI 서비스 쪽 실패(네트워크, 5xx, 키 없음 등). askModel이 이것을 던지면 ai_failed가 된다.
 * detail은 말로 시키기 기록(api-v3 19.1 failure_detail)에 남는 짧은 코드다. 오류 글 원문은 남기지 않는다.
 */
export class AssistantModelError extends Error {
  readonly detail: string;
  constructor(message: string, detail = "unknown") {
    super(message);
    this.detail = detail;
  }
}

export type CreateAssistantProposalInput = {
  text: string;
  viewedWeek: string;
  selectedDay: string | null;
  /**
   * 앱이 그릴 줄 아는 기능 (v3 B3-33, 요청 본문 features). BUNDLE_GA_CHAT_FEATURE가 있으면 휴지통 숨기기·남은 끼니 넣기 도구를 준다.
   * 없으면(옛 앱 빌드와 지금 앱) 전과 같다. CONVERSATION_FEATURE가 있으면 되묻기 도구를 준다 (B3-38).
   */
  features?: readonly string[];
  /** 대화의 앞 턴들 (이어 말하기, B3-38). 비었거나 없으면 첫 문장이다. */
  history?: readonly ConversationHistoryTurn[];
};

/**
 * 이어 말하기가 AI에게 다시 보내는 앞 턴 하나: 사용자 말과 AI가 보인 것(되묻기 글, 답, 할 일 목록 요약) (api-v3 8.4).
 * 도구 왕복(읽기 결과·미리 보기)은 들지 않는다.
 */
export type ConversationHistoryTurn = { userText: string; shownText: string };

export type CreateAssistantProposalDeps = {
  /** 레시피 초안의 AI 호출 (B2-22). 생략하면 Claude. 테스트는 가짜를 넣는다. */
  askRecipeModel?: AskRecipeDraftModel;
  /** 링크 읽기 옵션 (B2-33, 테스트에서 이름 풀기·시험 서버를 바꿔 끼운다). */
  fetchOptions?: FetchPageOptions;
  /** 생략하면 앱의 DB. 테스트는 메모리 DB를 넘긴다. */
  db?: Database;
  /** 요청의 주인 (v3 B3-09, 앱용 API의 입구 검사가 만든 값). */
  userId: UserId;
  today: string;
  askModel: AskAssistantModel;
  /** 테스트에서 새로 짜기 시드를 고정할 때만. */
  seed?: () => number;
  /** 새 메뉴 추천의 싫어하는 재료 판정 (B3-69). 생략하면 Claude. 테스트는 가짜를 넣는다. */
  askMenuJudge?: AskJudgeModel;
  /**
   * 말로 시키기 기록 모음 (B3-76, api-v3 19.1). 기록 동의가 있는 요청에만 있다(data/assistant/conversation-turn.ts가 만든다).
   * 없으면 아무것도 모으지 않는다. 응답은 이 값과 상관없이 같다.
   */
  log?: AssistantLogRecorder | null;
};

/** 할 수 없는 부분을 알리는 도구. 할 일은 만들지 않는다. */
const REPORT_TOOL_NAME = "report_unhandled";
const ReportInput = z
  .object({
    reason: z
      .enum([
        "not_understood",
        "out_of_scope",
        "not_on_shopping_list",
        "unanswerable_question",
      ])
      .describe(
        "not_understood: 날짜·끼니를 정할 수 없음, out_of_scope: 식단 칸과 상관없는 일, not_on_shopping_list: 보고 있는 주의 장보기 품목에 없는 품목, unanswerable_question: 읽기 도구의 값으로 답할 수 없는 질문(날씨 등. 만드는 법은 answer_recipe_steps)",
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

/** 묻는 말에 답하는 도구 (B2-30). 답 글자만 받는다. 서버가 숫자를 읽은 값과 맞춰 본 뒤 내보낸다. */
const ANSWER_TOOL_NAME = "answer_question";
const AnswerInput = z
  .object({
    text: z
      .string()
      .describe(
        "사용자에게 보일 짧은 한국어 답. 숫자는 읽기 도구 결과의 값을 그대로 쓴다",
      ),
  })
  .strict();

function answerTool(): Anthropic.Tool {
  return {
    name: ANSWER_TOOL_NAME,
    description:
      "묻는 말에 답한다. 먼저 읽기 도구(read_*)로 값을 읽은 뒤 부른다. 답은 지금 저장된 값 기준이다(이번 문장의 할 일을 적용하기 전). 저장하지 않는다.",
    input_schema: zodOutputFormat(AnswerInput)
      .schema as Anthropic.Tool.InputSchema,
    strict: true,
  };
}

/**
 * 만드는 법을 묻는 말에 답하는 도구 (B-5, B2-30 5번이 바뀜). AI는 레시피 이름만 넘기고, 답 글자는 서버가 레시피의 만드는 법
 * 그대로 만든다 (AI가 옮겨 쓰다 바꾸지 않게, 줄 바꿈을 지키게). 비어 있으면 no_recipe_steps 사유.
 */
const STEPS_TOOL_NAME = "answer_recipe_steps";
const StepsInput = z
  .object({
    recipeName: z
      .string()
      .describe(
        "사용자가 말한 레시피 이름 그대로 (예: 제육볶음). 서버가 찾는다",
      ),
  })
  .strict();

function stepsTool(): Anthropic.Tool {
  return {
    name: STEPS_TOOL_NAME,
    description:
      "레시피를 어떻게 만드는지(조리 순서·메모) 묻는 말에 답한다. 서버가 그 레시피에 적어 둔 만드는 법을 그대로 답으로 보인다. 적어 둔 것이 없거나 레시피를 찾지 못하면 서버가 사유로 알린다. 읽기 도구 없이 바로 부른다.",
    input_schema: zodOutputFormat(StepsInput)
      .schema as Anthropic.Tool.InputSchema,
    strict: true,
  };
}

/**
 * 되묻기 도구 (B3-38, Q-V3-14 C). 기능을 알린 요청(features에 "conversation")에만 도구 목록 맨 뒤에 붙인다.
 * 부르면 이번 턴은 되묻기로 끝난다(같은 응답의 다른 도구는 버린다). 사용자가 답하면 앞 대화와 함께 다시 받는다.
 */
export const CLARIFICATION_TOOL_NAME = "ask_clarification";

/** 되묻기 글의 최대 글자 수 (be 판단). 짧은 질문 하나면 충분하고, 넘으면 형식이 틀린 부름으로 본다. */
export const CLARIFICATION_MAX_LENGTH = 300;

const ClarificationInput = z
  .object({
    question: z
      .string()
      .describe(
        "사용자에게 보일 짧은 한국어 질문 하나 (예: 다음 주 무슨 요일 어느 끼니에 외식할까요?)",
      ),
  })
  .strict();

function clarificationTool(): Anthropic.Tool {
  return {
    name: CLARIFICATION_TOOL_NAME,
    description:
      "할 일을 정하려면 꼭 더 알아야 하는 것(날짜·끼니·어느 레시피인지 등)이 문장에 없을 때만 사용자에게 짧게 되묻는다. 문맥으로 정할 수 있으면 묻지 말고 바로 할 일 도구를 부른다. 날을 정할 수 없을 때 report_unhandled(not_understood) 대신 이것을 쓴다. 이 도구는 다른 도구와 함께 부르지 않는다(같이 부르면 다른 도구는 버려진다). 사용자가 답하면 앞 대화와 함께 다시 받으니, 그때 할 일 도구를 처음부터 모두 부른다. 저장하지 않는다.",
    input_schema: zodOutputFormat(ClarificationInput)
      .schema as Anthropic.Tool.InputSchema,
    strict: true,
  };
}

/** 되묻기 부름에서 질문 글을 꺼낸다. 비었거나 너무 길면 null (형식이 틀린 부름). */
function clarificationQuestionOf(input: unknown): string | null {
  const parsed = ClarificationInput.safeParse(input);
  if (!parsed.success) return null;
  const question = parsed.data.question.trim();
  if (question === "" || [...question].length > CLARIFICATION_MAX_LENGTH) {
    return null;
  }
  return question;
}

/** 하루 기준 다시 계산 도구 (B3-44, tools.ts BODY_TOOLS). 같은 응답의 다른 도구 뒤에 돌린다. */
const STANDARD_TOOL_NAME = "propose_recalculate_daily_standard";

/** 새 재료 만들기 도구 (B3-64, tools.ts BUNDLE_BA_TOOLS). 같은 응답의 다른 도구 앞에 돌린다. */
const CREATE_INGREDIENT_TOOL_NAME = "propose_create_ingredient";

/** 이 도구들만 부른 응답이면 도구 결과를 다시 보내지 않고 끝낸다 (답을 낸 뒤 AI 호출을 아낀다). */
const FINISHING_TOOLS = new Set([
  ANSWER_TOOL_NAME,
  REPORT_TOOL_NAME,
  STEPS_TOOL_NAME,
  WEIGHT_CHANGE_TOOL_NAME,
]);

/** 서버가 답 글을 짓는 도구 (답 하나로 끝난다) */
const SERVER_ANSWER_TOOLS = new Set([STEPS_TOOL_NAME, WEIGHT_CHANGE_TOOL_NAME]);

/** 만드는 법의 답 (서버가 만든 글) 또는 사유. */
async function recipeStepsAnswer(
  db: Database,
  userId: UserId,
  recipeName: string,
): Promise<
  { ok: true; text: string } | { ok: false; note: AssistantProposalNote }
> {
  // 같은 이름 레시피를 가리는 slot은 옛 끼니 하나다 (같은 이름 쌍은 점심만·저녁만이라 그 끼니, B3-23)
  const rows = (
    await db
      .select({ name: recipes.name, meal: recipes.meal, steps: recipes.steps })
      .from(recipes)
      .where(eq(recipes.userId, userId))
      .orderBy(asc(recipes.id))
  ).map((row) => ({ ...row, slot: slotsOfMeal(row.meal)[0] }));
  const matched = matchByName(rows, recipeName);
  const [found] = matched;
  if (found === undefined) {
    return { ok: false, note: note("recipe_not_found", { quote: recipeName }) };
  }
  if (matched.length > 1) {
    return {
      ok: false,
      note: note("recipe_ambiguous", {
        quote: recipeName,
        candidates: matched.map(({ name, slot }) => ({ name, slot })),
      }),
    };
  }
  if (found.steps === null) {
    // 앱: "{이름}에 적어 둔 만드는 법이 없습니다" + 레시피 화면으로 가기 (화면 명세(v2) 22.2)
    return {
      ok: false,
      note: note("no_recipe_steps", { quote: found.name, screen: "recipes" }),
    };
  }
  return { ok: true, text: `${found.name} 만드는 법\n${found.steps}` };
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
    case "mark_meal_out":
    case "swap_meal":
    case "release_meal_out":
    case "remember_meal_out":
      return `cell ${request.date} ${request.slot}`;
    // 설정·레시피 (B2-29): 같은 설정·같은 이름을 두 번 말하면 나중 것
    case "update_settings":
    case "save_settings":
      return "settings";
    case "update_carb_fat_standard":
    case "save_carb_fat_standard":
      return "carb_fat_standard";
    case "save_disliked_ingredients":
      return "disliked";
    case "set_staple_by_name":
      return `staple ${request.ingredientName}`;
    case "set_staple":
      return `staple #${request.ingredientId}`;
    case "update_ingredient":
      return `ingredient ${request.ingredientName}`;
    case "set_ingredient_query":
      return `ingredient #${request.ingredientId}`;
    case "update_recipe_by_name":
      return `recipe ${request.recipeName} ${request.slot}`;
    case "update_recipe":
      return `recipe #${request.recipeId}`;
    case "set_recipe_active_by_name":
      return `active ${request.recipeName} ${request.slot}`;
    case "set_recipe_active":
      return `active #${request.recipeId}`;
    case "update_rating_reminders":
    case "save_rating_reminders":
      return "rating_reminders";
    case "place_leftover":
      return `leftover ${request.date} ${request.slot}`;
    case "hide_recipe_by_name":
      return `hide ${request.recipeName} ${request.slot}`;
    case "set_recipe_hidden":
      return `hide #${request.recipeId}`;
    // 몸 정보 (B3-44): 몸 정보는 하나, 몸무게는 날짜마다 하나, 하루 기준은 하나
    case "update_body_profile":
    case "save_body_profile":
      return "body_profile";
    case "record_weight":
      return `weight ${request.date}`;
    case "recalculate_daily_standard":
    case "apply_daily_standard":
      return "daily_standard";
    // 새 재료 (B3-64): 이름마다 하나. 기대는 줄은 이름으로 찾던 상시 재고·검색어 줄과 같은 열쇠
    case "new_ingredient":
      return `new_ingredient ${normalizeEntityName(request.name)}`;
    case "create_ingredient":
      return `new_ingredient ${normalizeEntityName(request.name)}`;
    case "set_new_ingredient_staple":
      return `staple ${request.ingredientName}`;
    case "set_new_ingredient_query":
      return `ingredient ${request.ingredientName}`;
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
    candidates: null,
    fieldErrors: null,
    currentValues: null,
    actionType: null,
    targetDate: null,
    targetSlot: null,
    ...fields,
  };
}

function noteFor(
  request: AssistantActionRequest,
  outcome: Extract<AssistantActionOutcome, { ok: false }>,
): AssistantProposalNote {
  // 어느 할 일의 거절인지 (같은 사유 코드를 가른다, api-v3 7.4)
  return { ...refusalFields(request, outcome), actionType: request.type };
}

function refusalFields(
  request: AssistantActionRequest,
  outcome: Extract<AssistantActionOutcome, { ok: false }>,
): AssistantProposalNote {
  const { reason } = outcome;
  // 기존 함수가 항목별 오류를 주면(설정 범위 등, B2-29 2번) 함께 싣는다
  const fieldErrors =
    "errors" in outcome && Array.isArray(outcome.errors)
      ? (outcome.errors as { field: unknown; code: unknown }[]).map(
          (error) => ({
            field: String(error.field),
            code: String(error.code),
          }),
        )
      : null;
  const candidates = "candidates" in outcome ? outcome.candidates : null;
  const currentValues =
    "currentValues" in outcome ? outcome.currentValues : null;
  switch (request.type) {
    case "regenerate_week":
    case "confirm_week":
      return note(reason, { weekStart: request.weekStart });
    case "set_shopping_check":
      return note(reason, {
        weekStart: request.weekStart,
        ingredientId: request.ingredientId,
      });
    case "mark_meal_out":
    case "swap_meal":
    case "release_meal_out":
    case "remember_meal_out":
    case "rate_meal":
      return note(reason, { date: request.date, slot: request.slot });
    case "place_leftover":
      // date·slot은 처음 끼니 칸, target은 넣으려던 칸 (api-v3 7.4)
      return note(reason, {
        date: request.date,
        slot: request.slot,
        targetDate: request.targetDate,
        targetSlot: request.targetSlot,
      });
    case "update_recipe_by_name":
    case "set_recipe_active_by_name":
    case "hide_recipe_by_name":
      return note(reason, {
        quote: request.recipeName,
        candidates,
        fieldErrors,
        currentValues,
      });
    case "set_staple_by_name":
    case "update_ingredient":
      return note(reason, {
        quote: request.ingredientName,
        fieldErrors,
        currentValues,
      });
    case "set_staple":
    case "set_ingredient_query":
      return note(reason, {
        ingredientId: request.ingredientId,
        fieldErrors,
        currentValues,
      });
    // 새 재료 (B3-64): quote에 재료 이름. 쓸 수 없는 단위는 currentValues에 말한 단위 (design-v3 57.3)
    case "new_ingredient":
    case "create_ingredient":
      return note(reason, { quote: request.name, fieldErrors, currentValues });
    case "set_new_ingredient_staple":
    case "set_new_ingredient_query":
      return note(reason, {
        quote: request.ingredientName,
        fieldErrors,
        currentValues,
      });
    default:
      return note(reason, { fieldErrors, candidates, currentValues });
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
    // 하루 기준은 몸 정보 저장·몸무게 기록을 적용한 상태로 계산한다 (B3-44)
    case "recalculate_daily_standard":
    case "apply_daily_standard":
      return 4;
    default:
      return 0;
  }
}

/**
 * 미리 볼 목록에서 계산해 둔 하루 기준 줄을 "다시 계산"으로 되돌린다 (B3-44). 앞 줄이 바뀌거나 줄 순서가 바뀌어도
 * 그 자리의 상태로 다시 계산한다(옛 숫자로 recommendation_changed가 되지 않게).
 */
function recalculatedStandard(
  requests: readonly AssistantActionRequest[],
): AssistantActionRequest[] {
  return requests.map((request) =>
    request.type === "apply_daily_standard"
      ? { type: "recalculate_daily_standard" }
      : request,
  );
}

/** AI에게 돌려줄 도구 결과. 줄의 세부는 필요 없다 (토큰을 아낀다). */
function toolResultText(preview: AssistantActionPreview): string {
  if (!preview.outcome.ok) {
    return JSON.stringify({ ok: false, reason: preview.outcome.reason });
  }
  return JSON.stringify({ ok: true, action: preview.action });
}

/**
 * 몸 정보 줄의 도구 결과 (B3-44, api-v3 8.8). 성공이면 AI에게 보여도 되는 줄(aiViewOfBodyLine), 칸 오류면 칸 이름과 코드
 * (모자란 칸을 되묻게). 건강 앱 출처 값으로 계산한 숫자는 넣지 않는다.
 */
function bodyToolResultText(preview: AssistantActionPreview): string {
  const { outcome } = preview;
  if (!outcome.ok) {
    const errors =
      "errors" in outcome && Array.isArray(outcome.errors)
        ? { errors: outcome.errors }
        : {};
    return JSON.stringify({ ok: false, reason: outcome.reason, ...errors });
  }
  return JSON.stringify({ ok: true, action: aiViewOfBodyLine(preview) });
}

type Loop =
  | {
      ok: true;
      requests: AssistantActionRequest[];
      notes: AssistantProposalNote[];
      /** AI가 낸 답 (검사 전). 없으면 null. */
      answer: string | null;
      /** AI에게 보여 준 글 (문맥, 문장, 읽기 도구 결과). 답 검사의 근거다. */
      sources: string[];
    }
  | { ok: false; reason: "too_many_steps" | "ai_failed" }
  /**
   * AI가 레시피 추가를 골랐다 (B2-22). 루프를 끝내고 초안 길로 간다. calls는 그때까지 쓴 AI 호출 수.
   * skippedOthers: 그때까지(같은 응답 포함) 다른 할 일·알림·답이 있었는데 버려진다 (B2-22 13번, 초안에 알린다)
   */
  | {
      ok: "recipe";
      source: RecipeDraftSource;
      calls: number;
      skippedOthers: boolean;
    }
  /**
   * AI가 되물었다 (B3-38). 이번 턴의 다른 할 일·알림·답은 버린다 (다음 턴에 AI가 다시 부른다).
   * 새 메뉴 추천(B3-69)도 이 모양이다: question은 서버가 지은 추천 글이다.
   */
  | { ok: "clarification"; question: string }
  /** AI가 몸 정보 도구를 불렀는데 ②가 없다 (B3-44 4번). 이번 턴 전체를 거절하고 아무것도 돌려 보지 않는다. */
  | { ok: "body_ai_consent_required" };

type Deps = CreateAssistantProposalDeps & { db: Database };

/** 레시피 추가를 고르는 도구 (B2-22·B2-33, 10.13). 고르면 루프가 끝나고 초안을 만든다. */
const RECIPE_TOOL_NAME = "propose_recipe_draft";
const RecipeInput = z
  .object({
    source: z
      .enum(["menu", "pasted_text"])
      .describe(
        "menu: 메뉴 이름만 말하고 추가해 달라는 말. pasted_text: 문장에 재료나 분량이 하나라도 적혀 있음(짧은 문장이어도, 붙여 넣은 레시피 글도)",
      ),
    menu: z
      .string()
      .nullable()
      .describe("source가 menu일 때 메뉴 이름 (예: 닭갈비). 아니면 null"),
    otherRequests: z
      .boolean()
      .describe(
        "문장에 레시피 추가 말고 다른 할 일(외식, 교체, 설정 바꾸기, 묻는 말 등)도 있으면 true. 그 할 일은 이번에 하지 않고, 서버가 따로 보내 달라고 알린다",
      ),
  })
  .strict();

function recipeTool(): Anthropic.Tool {
  return {
    name: RECIPE_TOOL_NAME,
    description:
      "새 레시피를 추가하고 싶다는 말(예: 닭갈비 추가해 줘)이나 붙여 넣은 레시피 글이면 부른다. 서버가 레시피 추가 폼의 초안을 만든다(저장하지 않음). 이 도구를 부르면 다른 도구는 부르지 않고, 문장에 다른 할 일이 섞여 있으면 otherRequests를 true로 한다.",
    input_schema: zodOutputFormat(RecipeInput)
      .schema as Anthropic.Tool.InputSchema,
    strict: true,
  };
}

/** 숫자 + 분량 단위 (1/2큰술, 200ml, 1.5컵, 반 큰술 등). */
const AMOUNT =
  /(?:\d+(?:[./]\d+)?|반)\s*(?:큰술|작은술|숟가락|스푼|컵|ml|mL|ML|l|L|g|kg|개|모|쪽|줌|꼬집|스쿱|T|t)(?![A-Za-z])/;

/**
 * 문장에 재료 분량이 적혀 있는지 (BUG-GA-1). AI가 source menu를 골라도 분량이 있으면 문장 전체를 자료로 넘긴다:
 * 메뉴 이름만 넘기면 초안 AI가 적힌 재료를 못 보고 재료를 새로 고른다(2026-12-03 실제 호출, 참기름·된장 빠짐).
 */
export function listsIngredientAmounts(text: string): boolean {
  return AMOUNT.test(text);
}

const LINK = /https?:\/\/[^\s<>"']+/gi;

/** 글에 든 http·https 주소들 (나온 순서). */
export function linksIn(text: string): string[] {
  return [...text.matchAll(LINK)].map((match) => match[0]);
}

/**
 * AI에게 보내는 메시지 (api-v3 8.4): [user: 문맥 + 문장1, assistant: 보인 것1, user: 문장2, …, user: 이번 문장].
 * 문맥(오늘·보고 있는 주·레시피)은 턴마다 새로 읽은 것을 맨 앞에 둔다. 첫 문장이면 v2와 글자 하나 다르지 않다.
 */
function conversationMessages(
  context: string,
  history: readonly ConversationHistoryTurn[],
  text: string,
): Anthropic.MessageParam[] {
  const said = [...history.map((turn) => turn.userText), text];
  const messages: Anthropic.MessageParam[] = [];
  said.forEach((userText, index) => {
    messages.push({
      role: "user",
      content:
        index === 0 ? `${context}\n\n문장: ${userText}` : `문장: ${userText}`,
    });
    const shown = history[index]?.shownText;
    if (shown !== undefined) {
      messages.push({ role: "assistant", content: shown });
    }
  });
  return messages;
}

/** 기록에 남기는 ② 필요 결과 (19.1). */
const BODY_AI_CONSENT_REQUIRED_RESULT = {
  ok: false,
  reason: "body_ai_consent_required",
} as const;

/** AI에게 돌려준 도구 결과를 기록용 값으로 (JSON 글이면 그 값, 아니면 null). */
function toolResultLogOf(block: Anthropic.ToolResultBlockParam): unknown {
  if (typeof block.content !== "string") return null;
  try {
    return JSON.parse(block.content);
  } catch {
    return null;
  }
}

async function runToolLoop(
  input: CreateAssistantProposalInput,
  deps: Deps,
): Promise<Loop> {
  const context = await buildAssistantContext(
    {
      userId: deps.userId,
      today: deps.today,
      viewedWeek: input.viewedWeek,
      selectedDay: input.selectedDay,
    },
    deps.db,
  );
  deps.log?.bodyInfoIncluded(context.includes(BODY_CONTEXT_HEADER));
  const features = input.features ?? [];
  const tools = [
    ...claudeAssistantTools(features),
    reportTool(),
    ...claudeAssistantReadTools(),
    answerTool(),
    recipeTool(),
    stepsTool(),
    // 새 도구는 목록 뒤에 붙인다: 기능을 알리지 않은 요청의 목록과 캐시 앞부분이 그대로 (api-v3 8.7)
    ...(features.includes(CONVERSATION_FEATURE) ? [clarificationTool()] : []),
    // 새 메뉴 추천은 되묻기로 돌려주므로 되묻기를 그리는 요청에만, 되묻기 도구 바로 뒤에 (B3-69, design-v3 59.0).
    // 몸 정보·묶음 바 도구는 그 뒤라 conversation만 알린 요청의 목록이 늘 앞부분이다 (api-v3 8.7)
    ...(features.includes(CONVERSATION_FEATURE)
      ? [menuRecommendationTool()]
      : []),
    ...(features.includes(BODY_INFO_FEATURE) ? claudeAssistantBodyTools() : []),
    ...(features.includes(BUNDLE_BA_CHAT_FEATURE)
      ? claudeAssistantBundleBaTools()
      : []),
    // 몸무게 변화 답 (B3-63)은 맨 뒤: 그 앞 도구 목록(묶음 바 도구까지)의 캐시 앞부분이 그대로다 (api-v3 8.7)
    ...(features.includes(BODY_INFO_FEATURE) ? [weightChangeTool()] : []),
  ];
  deps.log?.assistantPrompt(ASSISTANT_SYSTEM, tools);
  const askModel = deps.log ? deps.log.counted(deps.askModel) : deps.askModel;
  const history = input.history ?? [];
  const messages = conversationMessages(context, history, input.text);
  let accepted: AssistantActionRequest[] = [];
  // 받아들인 줄이 불린 자리 (몇 번째 호출의 몇 번째 도구). 같은 응답에서 도구를 돌리는 순서를 바꿔도(새 재료 먼저, 하루 기준 나중)
  // 목록은 부른 순서다 (B3-64)
  const calledAt = new Map<string, number>();
  const refused = new Map<string, AssistantProposalNote>();
  const reported: AssistantProposalNote[] = [];
  // 답 검사의 근거: 문맥과 사용자가 한 말들 (앞 턴의 사용자 말 포함, AI가 보인 글은 넣지 않는다)
  const sources = [
    context,
    ...history.map((turn) => turn.userText),
    input.text,
  ];
  let answer: string | null = null;
  // 서버가 지은 몸무게 변화 답이 있으면 AI의 answer_question은 버린다 (B3-63: AI가 기록으로 계산한 숫자를 내지 않게)
  let weightAnswered = false;
  // 몸 정보 동의 확인은 몸 정보 도구가 처음 불릴 때 한 번 (B3-44)
  let bodyGate: ReturnType<typeof bodyToolGate> | null = null;

  for (let call = 1; call <= MAX_ASSISTANT_CALLS; call += 1) {
    let reply: ModelReply;
    try {
      reply = await askModel({
        userId: deps.userId,
        system: ASSISTANT_SYSTEM,
        tools,
        messages,
        ...(history.length > 0 ? { usageKind: "assistant_turn" as const } : {}),
      });
    } catch (error) {
      if (error instanceof AssistantModelError) {
        return { ok: false, reason: "ai_failed" };
      }
      throw error;
    }
    deps.log?.modelReplied(call, reply.toolUses);
    if (reply.stopReason === "refusal" || reply.stopReason === "max_tokens") {
      deps.log?.failed(reply.stopReason);
      return { ok: false, reason: "ai_failed" };
    }
    if (reply.stopReason !== "tool_use" || reply.toolUses.length === 0) break;
    const clarificationAt = features.includes(CONVERSATION_FEATURE)
      ? reply.toolUses.findIndex(
          (use) =>
            use.name === CLARIFICATION_TOOL_NAME &&
            clarificationQuestionOf(use.input) !== null,
        )
      : -1;
    const clarification =
      clarificationAt < 0
        ? null
        : clarificationQuestionOf(reply.toolUses[clarificationAt]?.input);
    if (clarification !== null) {
      deps.log?.toolResult(call, clarificationAt, { ok: true });
      return { ok: "clarification", question: clarification };
    }
    // 새 메뉴 추천 (B3-69): 서버가 거른 뒤 되묻기 글로 끝낸다. 같은 응답의 다른 도구와 앞서 쌓인 줄은 버린다(되묻기와 같다)
    const menuUse = features.includes(CONVERSATION_FEATURE)
      ? reply.toolUses.find((use) => use.name === MENU_TOOL_NAME)
      : undefined;
    const candidates =
      menuUse === undefined ? null : menuCandidatesOf(menuUse.input);
    if (candidates !== null) {
      const askJudge = deps.askMenuJudge ?? askClaudeMenuJudgeFor(deps.userId);
      const { menus, judged } = await recommendNewMenus(
        candidates,
        shownMenusOf(history.map((turn) => turn.shownText)).map(
          (menu) => menu.name,
        ),
        {
          db: deps.db,
          userId: deps.userId,
          askJudge: deps.log ? deps.log.counted(askJudge) : askJudge,
        },
      );
      if (menuUse !== undefined) {
        const shown = menus.map((menu) => menu.name);
        deps.log?.toolResult(call, reply.toolUses.indexOf(menuUse), {
          shown,
          dropped: candidates
            .map((candidate) => candidate.name)
            .filter((name) => !shown.includes(name)),
          judged,
        });
      }
      if (menus.length > 0) {
        deps.log?.menuRecommendationShown();
        return {
          ok: "clarification",
          question: formatMenuRecommendation(menus),
        };
      }
      // 0개는 답이다 (고를 것이 없어 대화가 시작되지 않는다, 59.3). 서버가 지은 글이라 그 글이 답 검사의 근거다
      return {
        ok: true,
        requests: [],
        notes: [],
        answer: NO_MENU_RECOMMENDATION_TEXT,
        sources: [NO_MENU_RECOMMENDATION_TEXT],
      };
    }
    const recipeUse = reply.toolUses.find(
      (use) => use.name === RECIPE_TOOL_NAME,
    );
    if (recipeUse !== undefined) {
      const parsed = RecipeInput.safeParse(recipeUse.input);
      if (parsed.success) {
        const menu = parsed.data.menu?.trim() ?? "";
        // 앞 턴의 추천에서 고른 메뉴면 추천의 끼니를 초안에 넘긴다 (B3-69 3번, design-v3 59.2). 서버가 지은 추천 글에서 다시 읽는다
        const recommended = shownMenusOf(history.map((turn) => turn.shownText))
          .reverse()
          .find((shown) => sameMenuName(shown.name, menu));
        const source: RecipeDraftSource =
          parsed.data.source === "pasted_text" ||
          menu === "" ||
          listsIngredientAmounts(input.text)
            ? { kind: "text", text: input.text }
            : recommended === undefined
              ? { kind: "menu", text: menu }
              : {
                  kind: "menu",
                  text: recommended.name,
                  meal: recommended.meal,
                };
        const skippedOthers =
          parsed.data.otherRequests ||
          accepted.length > 0 ||
          refused.size > 0 ||
          reported.length > 0 ||
          answer !== null ||
          reply.toolUses.some(
            (use) =>
              use.name !== RECIPE_TOOL_NAME && !isAssistantReadTool(use.name),
          );
        deps.log?.toolResult(call, reply.toolUses.indexOf(recipeUse), {
          ok: true,
        });
        return { ok: "recipe", source, calls: call, skippedOthers };
      }
    }
    // 답(과 알림)만 부른 응답은 결과를 다시 보낼 필요가 없어 마지막 호출이어도 받는다
    const finishing =
      reply.toolUses.some(
        (use) =>
          use.name === ANSWER_TOOL_NAME || SERVER_ANSWER_TOOLS.has(use.name),
      ) && reply.toolUses.every((use) => FINISHING_TOOLS.has(use.name));
    // 몸무게 변화 기간이 틀렸으면 결과를 돌려줘 AI가 고치게 한다 (끝내지 않음)
    let retry = false;
    if (call === MAX_ASSISTANT_CALLS && !finishing) {
      return { ok: false, reason: "too_many_steps" };
    }

    // 도구 결과는 부른 순서대로 돌려준다. 하루 기준 도구만 같은 응답의 다른 도구 뒤에 돌린다(그 몸무게·몸 정보를 적용한 상태로 계산)
    const slots: (Anthropic.ToolResultBlockParam | undefined)[] = [];
    // 새 재료 도구는 맨 앞에 돌린다: 같은 응답의 상시 재고·검색어 도구가 그 새 재료를 가리킬 수 있게 (B3-64)
    const rank = (name: string) =>
      name === CREATE_INGREDIENT_TOOL_NAME
        ? -1
        : Number(name === STANDARD_TOOL_NAME);
    const order = reply.toolUses
      .map((use, index) => ({ use, index }))
      .sort((a, b) => rank(a.use.name) - rank(b.use.name));
    for (const { use, index } of order) {
      // logged: 기록에 남길 서버 결과 (생략하면 AI에게 돌려준 결과 그대로, api-v3 19.1 도구별 result)
      const put = (block: Anthropic.ToolResultBlockParam, logged?: unknown) => {
        slots[index] = block;
        deps.log?.toolResult(call, index, logged ?? toolResultLogOf(block));
      };
      if (use.name === STEPS_TOOL_NAME) {
        const parsed = StepsInput.safeParse(use.input);
        if (parsed.success) {
          const steps = await recipeStepsAnswer(
            deps.db,
            deps.userId,
            parsed.data.recipeName,
          );
          if (steps.ok) {
            // 서버가 만든 답이라 그 글 자체가 답 검사의 근거다
            answer = steps.text;
            sources.push(steps.text);
          } else {
            reported.push(steps.note);
          }
        }
        put({
          type: "tool_result",
          tool_use_id: use.id,
          content: JSON.stringify({ ok: parsed.success }),
          is_error: !parsed.success,
        });
        continue;
      }
      if (
        use.name === WEIGHT_CHANGE_TOOL_NAME &&
        features.includes(BODY_INFO_FEATURE)
      ) {
        bodyGate ??= bodyToolGate(deps.userId, deps.db);
        const gate = await bodyGate;
        // ② 없음: 몸 정보 도구와 같이 이 턴 전체를 거절한다 (B3-63 5번)
        if (gate === "no_ai") {
          deps.log?.toolResult(call, index, BODY_AI_CONSENT_REQUIRED_RESULT);
          return { ok: "body_ai_consent_required" };
        }
        if (gate === "no_storage") {
          // ① 없음: 몸무게 기록 줄의 사유와 같은 문구로 몸 정보 화면 안내 (빌드 8이 그린다)
          reported.push(
            note("body_consent_required", {
              screen: "settings",
              actionType: "record_weight",
            }),
          );
          put({
            type: "tool_result",
            tool_use_id: use.id,
            content: JSON.stringify({
              ok: false,
              reason: "body_consent_required",
            }),
          });
          continue;
        }
        const result = await answerWeightChange(use.input, {
          userId: deps.userId,
          today: deps.today,
          db: deps.db,
        });
        if (result.ok) {
          // 서버가 지은 답이라 그 글 자체가 답 검사의 근거다. AI에게는 숫자 없는 결과만 간다
          answer = result.answer;
          weightAnswered = true;
          sources.push(result.answer);
          deps.log?.weightChangeAnswer();
        } else {
          retry = true;
        }
        put(
          {
            type: "tool_result",
            tool_use_id: use.id,
            content: weightChangeResultForAi(result),
            is_error: !result.ok,
          },
          // 서버가 지은 답 글은 몸무게 숫자라 통째로 가린다 (19.1)
          result.ok ? { ok: true, answer: MASKED } : undefined,
        );
        continue;
      }
      if (use.name === ANSWER_TOOL_NAME) {
        const parsed = AnswerInput.safeParse(use.input);
        // 답을 두 번 내면 나중 답이 남는다. 서버가 지은 몸무게 변화 답은 AI 답이 덮지 않는다
        if (parsed.success && !weightAnswered) answer = parsed.data.text;
        put({
          type: "tool_result",
          tool_use_id: use.id,
          content: JSON.stringify({ ok: parsed.success }),
          is_error: !parsed.success,
        });
        continue;
      }
      if (isAssistantReadTool(use.name)) {
        const read = await runAssistantReadTool(use.name, use.input, {
          userId: deps.userId,
          today: deps.today,
          db: deps.db,
        });
        const content = JSON.stringify(read.ok ? read.data : read);
        if (read.ok) sources.push(content);
        // 읽은 값은 문맥과 같은 것이라 남기지 않는다 (19.1, Q-V3-59 A)
        put(
          {
            type: "tool_result",
            tool_use_id: use.id,
            content,
            is_error: !read.ok,
          },
          { ok: read.ok, chars: content.length },
        );
        continue;
      }
      if (
        use.name === MENU_TOOL_NAME &&
        features.includes(CONVERSATION_FEATURE)
      ) {
        // 여기까지 왔으면 입력 모양이 틀렸다 (맞으면 위에서 끝났다). 대화 기능이 없으면 아래에서 unknown_tool
        put({
          type: "tool_result",
          tool_use_id: use.id,
          content: JSON.stringify({ ok: false, reason: "invalid_input" }),
          is_error: true,
        });
        continue;
      }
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
        put({
          type: "tool_result",
          tool_use_id: use.id,
          content: JSON.stringify({ ok: parsed.success }),
          is_error: !parsed.success,
        });
        continue;
      }
      const parsed = parseAssistantToolCall(
        use.name,
        use.input,
        deps,
        input.features ?? [],
      );
      if (!parsed.ok) {
        put({
          type: "tool_result",
          tool_use_id: use.id,
          content: JSON.stringify({ ok: false, reason: parsed.reason }),
          is_error: true,
        });
        continue;
      }
      const key = targetKey(parsed.request);
      const body = isBodyRequest(parsed.request);
      if (body) {
        bodyGate ??= bodyToolGate(deps.userId, deps.db);
        const gate = await bodyGate;
        // ② 없음: 이 턴은 몸 정보를 AI에 보내지 않고 끝낸다 (그 요청의 문맥에는 이미 몸 정보가 없다, body-context.ts)
        if (gate === "no_ai") {
          deps.log?.toolResult(call, index, BODY_AI_CONSENT_REQUIRED_RESULT);
          return { ok: "body_ai_consent_required" };
        }
        if (gate === "no_storage") {
          // ① 없음: 몸 정보 화면으로 안내하고 아무것도 돌려 보지 않는다 (팀 기본값 4)
          refused.set(
            key,
            note("body_consent_required", {
              screen: "settings",
              actionType: parsed.request.type,
            }),
          );
          put({
            type: "tool_result",
            tool_use_id: use.id,
            content: JSON.stringify({
              ok: false,
              reason: "body_consent_required",
            }),
          });
          continue;
        }
      }
      const others = accepted.filter((request) => targetKey(request) !== key);
      const previews = await previewAssistantActions(
        [...recalculatedStandard(others), parsed.request],
        { today: deps.today, userId: deps.userId },
        deps.db,
      );
      const preview = previews.at(-1);
      if (preview === undefined) throw new Error("미리 보기 결과가 없다");
      if (preview.outcome.ok) {
        accepted = [...others, preview.action];
        calledAt.set(targetKey(preview.action), call * 1_000 + index);
        refused.delete(key);
      } else {
        refused.set(key, noteFor(preview.action, preview.outcome));
      }
      const content = body
        ? bodyToolResultText(preview)
        : toolResultText(preview);
      // 몸 정보 줄의 결과는 AI에게 보여도 되는 값만 있어 답 검사의 근거가 된다 (계산한 하루 기준을 답에 써도 되게)
      if (body) sources.push(content);
      put(
        {
          type: "tool_result",
          tool_use_id: use.id,
          content,
        },
        previewLogOf(preview),
      );
    }
    if (finishing && !retry) break;
    const results = slots.filter((block) => block !== undefined);
    messages.push({ role: "assistant", content: reply.content });
    messages.push({ role: "user", content: results });
  }

  accepted.sort(
    (a, b) =>
      (calledAt.get(targetKey(a)) ?? 0) - (calledAt.get(targetKey(b)) ?? 0),
  );
  const acceptedKeys = new Set(accepted.map(targetKey));
  const notes = [
    ...[...refused.entries()]
      .filter(([key]) => !acceptedKeys.has(key))
      .map(([, note]) => note),
    ...reported,
  ];
  return { ok: true, requests: accepted, notes, answer, sources };
}

/** 새 재료 요청(정해진 줄 포함)의 이름 열쇠. 아니면 null. */
function newIngredientKeyOf(request: AssistantActionRequest): string | null {
  if (
    request.type === "new_ingredient" ||
    request.type === "create_ingredient"
  ) {
    return normalizeEntityName(request.name);
  }
  return null;
}

/** 그 새 재료에 기대는(기댈) 상시 재고·검색어 줄인가. 이름 열쇠를 돌려준다. */
function dependentKeyOf(request: AssistantActionRequest): string | null {
  switch (request.type) {
    case "set_staple_by_name":
    case "update_ingredient":
      return normalizeEntityName(request.ingredientName);
    case "set_new_ingredient_staple":
    case "set_new_ingredient_query":
      return normalizeEntityName(request.ingredientName);
    default:
      return null;
  }
}

/**
 * 새 재료 줄을 그 재료를 쓰는 줄 바로 앞에 둔다 (B3-64, design-v3 57.1 "줄 순서"): 새 재료 → 그 재료의 상시 재고·검색어 → 다음 새 재료 → ….
 * 새 재료 줄은 그 묶음에서 가장 앞선 자리에 온다. 새 재료와 상관없는 줄의 순서는 그대로다.
 */
function withNewIngredientsFirst(
  requests: readonly AssistantActionRequest[],
): AssistantActionRequest[] {
  const newKeys = new Set(
    requests.map(newIngredientKeyOf).filter((key) => key !== null),
  );
  if (newKeys.size === 0) return [...requests];
  const placed = new Set<string>();
  const result: AssistantActionRequest[] = [];
  for (const request of requests) {
    const key = newIngredientKeyOf(request) ?? dependentKeyOf(request);
    if (key === null || !newKeys.has(key)) {
      result.push(request);
      continue;
    }
    if (placed.has(key)) continue;
    placed.add(key);
    const group = requests.filter(
      (other) =>
        newIngredientKeyOf(other) === key || dependentKeyOf(other) === key,
    );
    result.push(
      ...group.filter((other) => newIngredientKeyOf(other) !== null),
      ...group.filter((other) => newIngredientKeyOf(other) === null),
    );
  }
  return result;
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

/**
 * 레시피 초안 길 (B2-22·B2-33). 초안이면 { ok: true, recipeDraft }, 만들지 못하면 사유 하나가 든 빈 목록이다
 * (링크를 읽지 못함·막힌 주소 등은 quote에 그 주소가 온다. 앱은 "글을 붙여 넣어 주세요" 문구를 고른다).
 */
async function recipeDraftResult(
  source: RecipeDraftSource,
  deps: Deps,
  link: string | null,
  skippedOthers: boolean,
): Promise<CreateAssistantProposalResult> {
  const askModel = deps.askRecipeModel ?? askClaudeRecipeDraft;
  deps.log?.draftStarted(source);
  deps.log?.draftPrompt(RECIPE_DRAFT_SYSTEM);
  const result = await createRecipeDraft(source, {
    userId: deps.userId,
    db: deps.db,
    askModel: deps.log ? deps.log.counted(askModel) : askModel,
    fetchOptions: deps.fetchOptions,
    log: deps.log,
  });
  if (result.ok) {
    const { draft } = result;
    const recipeDraft = {
      ...draft,
      notes: {
        ...draft.notes,
        skippedOtherRequests: draft.notes.skippedOtherRequests || skippedOthers,
      },
    };
    deps.log?.draftFinished({ ok: true, draft: recipeDraft });
    return { ok: true, recipeDraft };
  }
  deps.log?.draftFinished(result);
  if (result.reason === "ai_failed") {
    // AI 서비스 실패면 그 코드가 이미 있다. 없으면 형식이 틀린 답(null)이다
    deps.log?.failed("invalid_output");
    return { ok: false, reason: "ai_failed" };
  }
  return {
    ok: true,
    proposal: {
      lines: [],
      notes: [note(result.reason, { quote: link })],
      answer: null,
    },
  };
}

/**
 * 문장 하나를 할 일 목록으로 만든다 (v2 그대로). DB에는 아무것도 남지 않는다.
 * 되묻기 도구는 주지 않는다(features의 "conversation"을 뗀다). 되묻기까지 받는 길은 createAssistantTurn이다.
 */
export async function createAssistantProposal(
  input: CreateAssistantProposalInput,
  options: CreateAssistantProposalDeps,
): Promise<CreateAssistantProposalResult> {
  const result = await createAssistantTurn(
    {
      ...input,
      features: input.features?.filter(
        (feature) =>
          feature !== CONVERSATION_FEATURE && feature !== BODY_INFO_FEATURE,
      ),
    },
    options,
  );
  if ("clarification" in result) {
    throw new Error("되묻기 도구를 주지 않았는데 되묻기가 왔다");
  }
  if (!result.ok && result.reason === "body_ai_consent_required") {
    throw new Error("몸 정보 도구를 주지 않았는데 ② 필요가 왔다");
  }
  return result;
}

/**
 * AI 한 턴 (B3-38): 문장(과 앞 턴들) → 할 일 목록·답·초안, 또는 되묻기. DB에는 아무것도 남지 않는다.
 * 되묻기는 features에 "conversation"이 있을 때만 나온다. 대화 기록은 부르는 쪽(data/assistant/conversation-turn.ts)이 남긴다.
 */
export async function createAssistantTurn(
  input: CreateAssistantProposalInput,
  options: CreateAssistantProposalDeps,
): Promise<AssistantTurnResult> {
  const deps: Deps = { ...options, db: options.db ?? getDb() };
  // 링크가 든 글은 AI 도구 루프 없이 바로 레시피 초안으로 (10.8, B2-33)
  const links = linksIn(input.text);
  const link = links[0];
  if (link !== undefined) {
    // 첫 링크만 읽는다. 두 번째 뒤 링크는 읽지 않고 초안에 알린다 (B2-33 11번)
    const words = links.reduce(
      (rest, each) => rest.replace(each, " "),
      input.text,
    );
    return recipeDraftResult(
      { kind: "link", url: link, words: words.replace(/\s+/g, " ") },
      deps,
      link,
      links.length > 1,
    );
  }
  const loop = await runToolLoop(input, deps);
  if (loop.ok === "clarification") {
    return { ok: true, clarification: { question: loop.question } };
  }
  if (loop.ok === "body_ai_consent_required") {
    return { ok: false, reason: "body_ai_consent_required" };
  }
  if (loop.ok === "recipe") {
    // 초안 호출도 한 문장의 AI 호출 상한(4번)에 든다
    if (loop.calls >= MAX_ASSISTANT_CALLS) {
      return { ok: false, reason: "too_many_steps" };
    }
    return recipeDraftResult(loop.source, deps, null, loop.skippedOthers);
  }
  if (!loop.ok) return loop;

  // v2 Q9 B: 예외(표시)가 든 초안 주는 새로 짜기 한 줄. 확정된 주와 기억해 두기(식단 없음)는 붙이지 않는다.
  // 사용자가 같은 주를 다시 짜 달라고도 했으면 그 줄 하나로 합치고, 예외 뒤라 오늘보다 앞선 날은 그대로 둔다 (Q61 A).
  const exceptionWeeks = new Set(
    loop.requests.flatMap((request) =>
      request.type === "mark_meal_out" ? [weekStartOf(request.date)] : [],
    ),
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
    const saved = await loadSavedWeek(deps.db, deps.userId, weekStart);
    if (saved?.status !== "draft") continue;
    rest.add(weekStart);
    requests.push({
      type: "regenerate_week",
      weekStart,
      seed: (deps.seed ?? newRegenerateSeed)(),
      keepPastDays: true,
    });
  }
  // 몸 정보 저장 줄에는 하루 기준 줄을 붙인다 (B3-44 1번). 하루 기준은 목록 맨 뒤에서 다시 계산한다
  if (
    requests.some((request) => request.type === "save_body_profile") &&
    !requests.some(isDailyStandardRequest)
  ) {
    requests.push({ type: "recalculate_daily_standard" });
  }
  const ordered = withNewIngredientsFirst(
    recalculatedStandard(requests)
      .map((request, index) => ({ request, index }))
      .sort(
        (a, b) => phaseOf(a.request) - phaseOf(b.request) || a.index - b.index,
      )
      .map(({ request }) => request),
  );

  const previews = await previewAssistantActions(
    ordered,
    { today: deps.today, userId: deps.userId },
    deps.db,
  );
  const lines: AssistantProposalLine[] = [];
  const notes: AssistantProposalNote[] = [...loop.notes];
  for (const preview of previews) {
    if (!preview.outcome.ok) {
      notes.push(noteFor(preview.action, preview.outcome));
      continue;
    }
    const isRest =
      preview.action.type === "regenerate_week" &&
      rest.has(preview.action.weekStart);
    const id = `line-${lines.length + 1}`;
    const { action } = preview;
    // 기대는 줄에 그 새 재료 줄의 id (B3-64, design-v3 57.2). 새 재료 줄은 바로 앞에 있다(withNewIngredientsFirst)
    const dependsOn = isNewIngredientDependent(action)
      ? lines.find(
          (line) =>
            line.preview.action.type === "create_ingredient" &&
            line.preview.action.name === action.ingredientName,
        )?.id
      : undefined;
    lines.push({
      id,
      preview,
      notices: isBodyAction(action) ? [] : noticesOf(action, isRest),
      ...(dependsOn === undefined ? {} : { dependsOnLineId: dependsOn }),
    });
  }
  // 같은 이름 재료가 이미 있어 새 재료를 만들지 않은 것은 AI에게 알리는 값이다. 그 재료로 한 줄이 있으면 목록 사유에서 뺀다 (B3-64 2번)
  if (lines.length > 0) {
    const kept = notes.filter((item) => item.reason !== "ingredient_exists");
    notes.splice(0, notes.length, ...kept);
  }

  let answer: string | null = null;
  if (loop.answer !== null) {
    const checked = checkAssistantAnswer(loop.answer, loop.sources);
    deps.log?.answerChecked(loop.answer, checked);
    if (checked.ok) answer = checked.text;
    else notes.push(note("answer_unverified"));
  }

  if (lines.length === 0 && notes.length === 0 && answer === null) {
    notes.push(note("not_understood"));
  }
  return { ok: true, proposal: { lines, notes, answer } };
}
