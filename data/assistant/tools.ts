import "server-only";

/**
 * T1 대화 입력의 AI 도구 (B2-18, docs/api-v2.md 10.6). 서버 전용이다.
 *
 * - 도구는 매주 동작 7개다: 외식·스킵 표시, 교체, 해제, 새로 짜기, 확정, 장보기 "집에 있음", 평가.
 *   설정·레시피 도구는 B2-29, 읽기 도구는 B2-30, 기억해 둔 일정은 B2-31이다.
 * - 도구 하나 = 할 일 한 줄(domain/assistant-action.ts)을 만들어 **미리 돌려 보기만** 한다 (previewAssistantActions).
 *   AI에게 저장 도구는 없다. 저장은 사람이 확인한 뒤 B2-21의 적용에서만 일어난다 (v2-Q8).
 * - 같은 대화에서 앞서 받아들인 줄(context.pending)이 있으면 그 위에서 돌려 본다 (예: 외식 두 개 뒤 새로 짜기).
 * - 도구 정의는 Route Handler가 아니라 여기 한 곳에 둔다. 나중에 MCP 입구를 열 때 그대로 쓴다 (decisions 121행).
 * - 입력 스키마는 Zod로 쓰고, Claude에게는 SDK의 변환(zodOutputFormat의 JSON 스키마, 숫자 범위 같은 지원 안 되는 조건을 뺀 것)을
 *   strict: true로 보낸다. 받은 입력은 Zod로 다시 검사한다 (strict여도 서버에서 한 번 더 본다).
 */
import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { getDb } from "../../db/client.ts";
import type { Database } from "../../db/database.ts";
import type { UserId } from "../../domain/account.ts";
import {
  type AssistantActionPreview,
  type AssistantActionRequest,
  BUNDLE_GA_CHAT_FEATURE,
} from "../../domain/assistant-action.ts";
import { isDateString, isWeekStart } from "../../domain/date.ts";
import { newRegenerateSeed, previewAssistantActions } from "./actions.ts";

/** 도구를 부를 때 서버가 넘기는 것. AI가 정하지 않는다. */
export type AssistantToolContext = {
  /** 요청의 주인 (v3 B3-09). */
  userId: UserId;
  /** 앱용 API의 오늘 (getTodayForApi). */
  today: string;
  /** 같은 문장에서 이미 받아들인 줄. 새 줄은 이 줄들을 적용한 상태 위에서 미리 본다. */
  pending: readonly AssistantActionRequest[];
  db?: Database;
  /** 테스트에서 새로 짜기 시드를 고정할 때만. */
  seed?: () => number;
  /** 앱이 알린 기능 (B3-33). BUNDLE_GA_CHAT_FEATURE가 있어야 묶음 가의 도구를 쓸 수 있다. */
  features?: readonly string[];
};

/**
 * 도구 결과.
 * - ok true: 줄 하나를 미리 본 결과. preview.outcome.ok가 false면 기존 함수의 거절(사유 코드 그대로)이고 줄이 되지 않는다.
 * - ok false: 도구 단계의 거절. unknown_tool(없는 도구 이름), invalid_input(입력 모양이 틀림).
 */
export type AssistantToolResult =
  | { ok: true; preview: AssistantActionPreview }
  | { ok: false; reason: "unknown_tool" | "invalid_input" };

const DateText = z
  .string()
  .describe("칸의 날짜 YYYY-MM-DD (한국 날짜)")
  .refine(isDateString);
const WeekStartText = z
  .string()
  .describe("그 주의 월요일 날짜 YYYY-MM-DD")
  .refine(isWeekStart);
const MealSlot = z.enum(["lunch", "snack", "dinner"]).describe("끼니");
const PositiveId = z.number().int().positive();

/** 할 일을 만들 때 쓰는 것: 새로 짜기 시드만. */
type ToolActionContext = Pick<AssistantToolContext, "seed">;

type ToolSpec<Schema extends z.ZodType> = {
  name: string;
  description: string;
  input: Schema;
  /**
   * API의 strict(입력이 스키마를 꼭 지킴)를 켤지. 요청 하나의 strict 도구 전체에 null·union 항목이 16개까지라서
   * (2026-11-30 실제 호출의 400 "too many parameters with union types"), 항목이 많은 설정·레시피 도구(B2-29)는 끈다.
   * 끈 도구도 받은 입력을 서버가 Zod로 검사한다(틀리면 invalid_input을 AI에게 돌려준다). 생략하면 켠다.
   */
  strict?: boolean;
  toAction: (
    input: z.infer<Schema>,
    context: ToolActionContext,
  ) => AssistantActionRequest;
};

/** 도구 하나의 정의. 타입을 지운 모양으로 목록에 넣는다. */
type AssistantTool = {
  name: string;
  description: string;
  input: z.ZodType;
  strict: boolean;
  toAction: (
    input: unknown,
    context: ToolActionContext,
  ) => AssistantActionRequest;
};

function defineTool<Schema extends z.ZodType>(
  spec: ToolSpec<Schema>,
): AssistantTool {
  return {
    name: spec.name,
    description: spec.description,
    input: spec.input,
    strict: spec.strict ?? true,
    toAction: (input, context) =>
      spec.toAction(input as z.infer<Schema>, context),
  };
}

const COMMON_NOTE =
  "저장하지 않고 적용하면 무엇이 바뀌는지만 계산한다. 사용자가 확인 화면에서 적용해야 저장된다. 거절되면 reason 코드가 온다.";

/** 매주 동작 도구 7개 (B2-18 1번)와 설정·레시피 도구 7개 (B2-29). 순서가 Claude에 보내는 순서다 (캐시가 깨지지 않게 바꾸지 않는다). */
export const ASSISTANT_TOOLS: readonly AssistantTool[] = [
  defineTool({
    name: "propose_mark_meal_out",
    description: `끼니 하나를 외식이나 스킵으로 표시하는 줄을 만든다 (기존 saveMealOut). 문장에 외식인지 굶는지(스킵)가 드러나지 않으면(예: 회식, 약속) kind를 null로 둔다. 식단이 아직 없는 뒤 주(4주 뒤의 주까지)의 끼니면 서버가 "기억해 두기" 줄(rememberMealOut)로 바꾼다. 치팅 칸은 cheat_cell, 지난 끼니는 past_week·past_meal, 식단이 없는 이번 주는 no_plan, 4주 뒤의 주보다 뒤는 too_far_ahead로 거절된다. ${COMMON_NOTE}`,
    input: z
      .object({
        date: DateText,
        slot: MealSlot,
        kind: z
          .enum(["eat_out", "skip"])
          .nullable()
          .describe("eat_out: 밖에서 먹음, skip: 먹지 않음, null: 문장에 없음"),
      })
      .strict(),
    toAction: (input) => ({
      type: "mark_meal_out",
      date: input.date,
      slot: input.slot,
      kind: input.kind,
    }),
  }),
  defineTool({
    name: "propose_swap_meal",
    description: `레시피 칸 하나를 그 칸의 교체 후보 레시피로 바꾸는 줄을 만든다 (기존 saveMealSwap). 사용자가 메뉴를 말하면 그 레시피 id를 그대로 넣는다(후보가 아니어도). 후보가 아니면 not_a_candidate, 후보가 없으면 no_candidates, 외식·스킵 칸이면 not_recipe_cell, 치팅 칸이면 cheat_cell로 거절된다. 간식이 함께 바뀔 수 있다. ${COMMON_NOTE}`,
    input: z
      .object({
        date: DateText,
        slot: MealSlot,
        recipeId: PositiveId.nullable().describe(
          "바꿔 넣을 레시피 id. 메뉴를 말하지 않고 '다른 걸로'면 null (그 칸의 첫 교체 후보가 들어간다)",
        ),
      })
      .strict(),
    toAction: (input) => ({
      type: "swap_meal",
      date: input.date,
      slot: input.slot,
      recipeId: input.recipeId,
    }),
  }),
  defineTool({
    name: "propose_release_meal_out",
    description: `외식·스킵으로 표시된 칸을 해제하는 줄을 만든다 (기존 releaseMealOut). 들어갈 메뉴는 규칙에 맞게 서버가 고르고 결과에 온다. 넣을 메뉴가 없으면 no_recipe_fits, 표시된 칸이 아니면 not_marked_out. ${COMMON_NOTE}`,
    input: z.object({ date: DateText, slot: MealSlot }).strict(),
    toAction: (input) => ({
      type: "release_meal_out",
      date: input.date,
      slot: input.slot,
    }),
  }),
  defineTool({
    name: "propose_regenerate_week",
    description: `한 주를 새로 짜는 줄을 만든다 (기존 regenerateWeekPlan). 외식·스킵 칸은 남고 나머지 칸(교체해 둔 칸 포함)이 새 메뉴로 바뀐다. 확정된 주는 confirmed_week, 과거 주는 past_week. 결과의 바뀌는 칸과 새 메뉴가 적용하면 그대로 저장된다. ${COMMON_NOTE}`,
    input: z.object({ weekStart: WeekStartText }).strict(),
    toAction: (input, context) => ({
      type: "regenerate_week",
      weekStart: input.weekStart,
      seed: (context.seed ?? newRegenerateSeed)(),
      // 사용자가 "다시 짜 줘"라고 시킨 새로 짜기는 화면의 버튼과 같다. 예외 뒤에 붙는 줄(B2-19)은 서버가 따로 만든다.
      keepPastDays: false,
    }),
  }),
  defineTool({
    name: "propose_confirm_week",
    description: `한 주의 초안을 확정하는 줄을 만든다 (기존 confirmWeekPlan). 식단이 없으면 no_plan, 과거 주는 past_week. ${COMMON_NOTE}`,
    input: z.object({ weekStart: WeekStartText }).strict(),
    toAction: (input) => ({ type: "confirm_week", weekStart: input.weekStart }),
  }),
  defineTool({
    name: "propose_shopping_check",
    description: `확정된 주의 장보기 품목 하나에 "집에 있음" 체크(haveAtHome true)나 해제(false)를 하는 줄을 만든다 (기존 saveShoppingCheck). 그 주 장보기 목록에 없는 품목은 not_on_shopping_list, 확정된 식단이 없으면 no_confirmed_plan. ${COMMON_NOTE}`,
    input: z
      .object({
        weekStart: WeekStartText,
        ingredientId: PositiveId.describe("장보기 품목의 재료 id"),
        haveAtHome: z.boolean(),
      })
      .strict(),
    toAction: (input) => ({
      type: "set_shopping_check",
      weekStart: input.weekStart,
      ingredientId: input.ingredientId,
      haveAtHome: input.haveAtHome,
    }),
  }),
  defineTool({
    name: "propose_rate_meal",
    description: `먹은 끼니(이번 주의 오늘과 지난 날의 점심·저녁 레시피 칸)에 평가를 남기는 줄을 만든다 (기존 saveMealRating, rating null이면 clearMealRating으로 지움). again: 또 먹을래, meh: 별로. 미래 끼니는 future_meal, 간식은 snack_not_rated, 과거 주는 past_week. ${COMMON_NOTE}`,
    input: z
      .object({
        date: DateText,
        slot: MealSlot,
        rating: z.enum(["again", "meh"]).nullable(),
      })
      .strict(),
    toAction: (input) => ({
      type: "rate_meal",
      date: input.date,
      slot: input.slot,
      rating: input.rating,
    }),
  }),
  // ── 설정·레시피 (B2-29) ──
  defineTool({
    name: "propose_update_settings",
    strict: false,
    description: `하루 칼로리·단백질 기준과 치팅 요일·끼니를 바꾸는 줄을 만든다 (기존 saveSettings). 바꾸지 않는 항목은 null. 사용자가 말한 숫자를 그대로 넣는다(범위는 서버가 본다: 칼로리 1,000~5,000, 단백질 30~400, 정수만, 치팅 끼니는 점심·저녁만). 지금 값과 같으면 already_set. ${COMMON_NOTE}`,
    input: z
      .object({
        dailyKcal: z.number().nullable(),
        dailyProteinG: z.number().nullable(),
        cheatWeekday: z
          .enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"])
          .nullable(),
        cheatSlot: MealSlot.nullable(),
      })
      .strict(),
    toAction: (input) => ({ type: "update_settings", ...input }),
  }),
  defineTool({
    name: "propose_update_carb_fat_standard",
    strict: false,
    description: `하루 탄수화물·지방 기준(g)을 바꾸는 줄을 만든다 (기존 saveCarbFatStandard). 바꾸지 않는 항목은 null. ${COMMON_NOTE}`,
    input: z
      .object({
        dailyCarbG: z.number().nullable(),
        dailyFatG: z.number().nullable(),
      })
      .strict(),
    toAction: (input) => ({ type: "update_carb_fat_standard", ...input }),
  }),
  defineTool({
    name: "propose_set_disliked_ingredients",
    strict: false,
    description: `싫어하는 재료 문장을 바꾸는 줄을 만든다 (기존 saveDislikedIngredients). 문맥의 지금 문장을 바탕으로 바뀐 뒤의 **문장 전체**를 text에 넣는다 (예: 버섯을 더하면 지금 문장에 버섯을 덧붙인 전문). 500자까지. ${COMMON_NOTE}`,
    input: z.object({ text: z.string() }).strict(),
    toAction: (input) => ({
      type: "save_disliked_ingredients",
      text: input.text,
    }),
  }),
  defineTool({
    name: "propose_update_rating_reminders",
    strict: false,
    description: `끼니 뒤 평가 요청 알림의 켜짐(enabled)과 시각(time)을 바꾸는 줄을 만든다 (기존 saveRatingReminders). 바꾸지 않는 항목은 null. 시각은 24시간제 "HH:MM"로 넣는다: 점심 1시 = "13:00", 점심 10시 = "10:00", 저녁 9시 반 = "21:30", 저녁 5시 반 = "17:30", 1시 15분 = "13:15". 범위와 30분 단위는 고치지 말고 서버에 맡긴다(점심 11:00~16:00, 저녁 18:00~23:30, 30분 단위, 벗어나면 서버가 사유로 돌려준다). 알림을 끄라는 말은 enabled false이고 시각은 null(꺼도 시각은 남는다). ${COMMON_NOTE}`,
    input: z
      .object({
        lunchEnabled: z.boolean().nullable(),
        lunchTime: z.string().nullable(),
        dinnerEnabled: z.boolean().nullable(),
        dinnerTime: z.string().nullable(),
      })
      .strict(),
    toAction: (input) => ({ type: "update_rating_reminders", ...input }),
  }),
  defineTool({
    name: "propose_set_staple",
    strict: false,
    description: `재료를 상시 재고에 넣거나(isStaple true) 빼는(false) 줄을 만든다 (기존 setStapleIngredient). 재료는 이름으로 말한다. 김치·다진마늘·고추장·올리브유·소금·후추는 뺄 수 없다(not_removable). ${COMMON_NOTE}`,
    input: z
      .object({ ingredientName: z.string(), isStaple: z.boolean() })
      .strict(),
    toAction: (input) => ({ type: "set_staple_by_name", ...input }),
  }),
  defineTool({
    name: "propose_update_ingredient",
    strict: false,
    description: `재료의 쿠팡 검색어를 바꾸는 줄을 만든다 (기존 재료 검색어 고치기). 재료는 이름으로 말한다. 사용자가 재료의 영양 값(100 g당 단백질 등)을 바꾸라고 하면 changesNutrition true로 부른다(서버가 "고칠 수 없음"으로 알린다). ${COMMON_NOTE}`,
    input: z
      .object({
        ingredientName: z.string(),
        coupangQuery: z.string().nullable(),
        changesNutrition: z.boolean(),
      })
      .strict(),
    toAction: (input) => ({ type: "update_ingredient", ...input }),
  }),
  defineTool({
    name: "propose_update_recipe",
    strict: false,
    description: `레시피의 이름·주 단백질·칼로리·단백질·탄수·지방을 바꾸는 줄을 만든다 (기존 updateRecipe). 레시피는 사용자가 말한 이름 그대로 recipeName에 넣는다(서버가 찾는다. 여럿이면 목록과 함께 알린다). 끼니를 말했으면 slot에. 바꾸지 않는 항목은 null. 슬롯을 바꾸라고 하면 newSlot에 넣는다(서버가 slot_locked로 알린다). 재료 줄은 바꾸지 않는다. ${COMMON_NOTE}`,
    input: z
      .object({
        recipeName: z.string(),
        slot: MealSlot.nullable(),
        newSlot: MealSlot.nullable(),
        name: z.string().nullable(),
        mainProtein: z
          .enum(["beef", "pork", "chicken", "seafood", "tofu"])
          .nullable(),
        kcal: z.number().nullable(),
        proteinG: z.number().nullable(),
        carbG: z.number().nullable(),
        fatG: z.number().nullable(),
      })
      .strict(),
    toAction: (input) => ({
      type: "update_recipe_by_name",
      recipeName: input.recipeName,
      slot: input.slot,
      newSlot: input.newSlot,
      changes: {
        name: input.name,
        mainProtein: input.mainProtein,
        kcal: input.kcal,
        proteinG: input.proteinG,
        carbG: input.carbG,
        fatG: input.fatG,
      },
    }),
  }),
  defineTool({
    name: "propose_set_recipe_active",
    strict: false,
    description: `레시피를 비활성화(isActive false, "빼 줘")하거나 다시 활성화(true, "다시 써 줘")하는 줄을 만든다 (기존 setRecipeActive). 비활성 레시피는 새로 짜기·교체 후보에서 빠진다. 레시피는 이름으로 말한다. ${COMMON_NOTE}`,
    input: z
      .object({
        recipeName: z.string(),
        slot: MealSlot.nullable(),
        isActive: z.boolean(),
      })
      .strict(),
    toAction: (input) => ({ type: "set_recipe_active_by_name", ...input }),
  }),
];

/**
 * 묶음 가의 대화 도구 (v3 B3-33): 휴지통으로 숨기기, 남은 끼니 넣기. 앱이 요청 본문 features에 BUNDLE_GA_CHAT_FEATURE를 실었을 때만
 * AI에게 준다 (그 줄을 그릴 줄 모르는 옛 앱이 모르는 줄을 받지 않게). 앞 목록 뒤에 붙여 캐시 앞부분을 바꾸지 않는다.
 */
export const BUNDLE_GA_TOOLS: readonly AssistantTool[] = [
  defineTool({
    name: "propose_hide_recipe",
    strict: false,
    description: `레시피를 휴지통으로 숨기는 줄을 만든다 (기존 setRecipeHidden, "지워 줘"·"삭제해 줘"). 숨긴 레시피는 레시피 목록·새로 짜기·교체 후보에서 빠지고, 이미 식단에 든 칸과 지난 기록은 그대로다. 휴지통에서 되살릴 수 있다. 레시피는 이름으로 말한다. 이름에 맞는 레시피가 없으면 recipe_not_found, 여럿이면 recipe_ambiguous. ${COMMON_NOTE}`,
    input: z
      .object({
        recipeName: z.string(),
        slot: MealSlot.nullable(),
      })
      .strict(),
    toAction: (input) => ({ type: "hide_recipe_by_name", ...input }),
  }),
  defineTool({
    name: "propose_place_leftover",
    description: `두 끼 레시피의 남은 한 끼를 먹을 칸에 넣는 줄을 만든다 (기존 placeLeftover). date·slot은 처음 끼니 칸(문맥에서 '두 끼, 처음 끼니'인 칸), targetDate·targetSlot은 먹을 칸. 그 칸의 원래 메뉴는 빠지고 재료도 장보기에서 빠진다. 이미 넣었으면 옮긴다. 다음 날이면 consecutive_days, 같은 날이면 same_day 경고가 결과에 온다(막지 않는다). 같은 주, 처음 끼니 뒤의 점심·저녁 칸만 된다: other_week, not_after_first_meal, not_lunch_dinner, not_recipe_cell(치팅·외식·스킵), not_two_meal(처음 끼니가 아님)로 거절된다. ${COMMON_NOTE}`,
    input: z
      .object({
        date: DateText,
        slot: MealSlot,
        targetDate: DateText,
        targetSlot: MealSlot,
      })
      .strict(),
    toAction: (input) => ({
      type: "place_leftover",
      date: input.date,
      slot: input.slot,
      targetDate: input.targetDate,
      targetSlot: input.targetSlot,
    }),
  }),
];

/** 그 요청에서 쓸 수 있는 도구. */
function toolsFor(features: readonly string[]): readonly AssistantTool[] {
  return features.includes(BUNDLE_GA_CHAT_FEATURE)
    ? [...ASSISTANT_TOOLS, ...BUNDLE_GA_TOOLS]
    : ASSISTANT_TOOLS;
}

/** Claude Messages API에 보낼 도구 정의 (매주 동작 도구는 strict, 설정·레시피 도구는 strict 아님). 매번 같은 값이라 캐시 앞부분에 둘 수 있다. */
export function claudeAssistantTools(
  features: readonly string[] = [],
): Anthropic.Tool[] {
  return toolsFor(features).map((tool) => {
    const { schema } = zodOutputFormat(tool.input);
    if (schema.type !== "object") {
      throw new Error(`도구 입력은 객체여야 한다: ${tool.name}`);
    }
    return {
      name: tool.name,
      description: tool.description,
      input_schema: schema as Anthropic.Tool.InputSchema,
      strict: tool.strict,
    };
  });
}

/**
 * 도구 하나를 부른다. AI가 보낸 이름과 입력을 받아 줄 하나를 미리 본다. DB에는 아무것도 남지 않는다.
 * AI 서비스 없이 테스트가 직접 부른다 (B2-18 4번).
 */
export async function runAssistantTool(
  name: string,
  input: unknown,
  context: AssistantToolContext,
): Promise<AssistantToolResult> {
  const parsed = parseAssistantToolCall(
    name,
    input,
    context,
    context.features ?? [],
  );
  if (!parsed.ok) return parsed;
  const previews = await previewAssistantActions(
    [...context.pending, parsed.request],
    { today: context.today, userId: context.userId },
    context.db ?? getDb(),
  );
  const preview = previews.at(-1);
  if (preview === undefined) throw new Error("미리 보기 결과가 없다");
  return { ok: true, preview };
}

/** 도구 이름과 입력을 하려는 일 하나로 바꾼다. 미리 보지 않는다 (대화 루프가 쌓인 줄과 함께 미리 본다). */
export function parseAssistantToolCall(
  name: string,
  input: unknown,
  context: ToolActionContext,
  features: readonly string[] = [],
):
  | { ok: true; request: AssistantActionRequest }
  | { ok: false; reason: "unknown_tool" | "invalid_input" } {
  const tool = toolsFor(features).find((other) => other.name === name);
  if (tool === undefined) return { ok: false, reason: "unknown_tool" };
  const parsed = tool.input.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid_input" };
  return {
    ok: true,
    request: tool.toAction(parsed.data, context),
  };
}
