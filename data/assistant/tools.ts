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
import { BODY_INFO_FEATURE } from "../../domain/assistant-body-action.ts";
import { BUNDLE_BA_CHAT_FEATURE } from "../../domain/assistant-ingredient-action.ts";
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

const BODY_NOTE =
  "몸 정보 일이다. 숫자(하루 칼로리·단백질)는 서버의 계산 함수만 낸다: 직접 계산하지 않고, 결과에 없는 숫자를 답에 쓰지 않는다. body_consent_required(몸 정보 저장 동의 없음)는 그대로 두면 앱이 몸 정보 화면을 안내한다.";

/**
 * 몸 정보 도구 (v3 B3-44, domain/assistant-body-action.ts). 앱이 요청 본문 features에 BODY_INFO_FEATURE를 실었을 때만 AI에게 준다.
 * 도구 목록의 **맨 뒤**(되묻기 도구 뒤)에 붙인다 — proposal.ts가 붙인다. 셋 다 strict를 끈다: 저장·기록은 항목이 많고 null이 많아서,
 * 다시 계산은 입력이 없고 strict 도구 20개 한도에 걸려서(BUG-NA-1). 받은 입력은 Zod로 다시 본다.
 * AI는 사용자가 말한 값만 넘기고, 저장된 몸 정보와 합치기·기간을 주로 바꾸기·하루 기준 계산은 서버가 한다 (공통 사실 3).
 */
export const BODY_TOOLS: readonly AssistantTool[] = [
  defineTool({
    name: "propose_save_body_profile",
    strict: false,
    description: `몸 정보(태어난 해, 계산용 성별, 키, 지금 몸무게, 활동량, 근력 운동, 목표)를 저장하는 줄을 만든다 (기존 saveBodyProfile). 몸 정보를 말하며 하루 기준을 정해 달라·몸 정보를 바꿔 달라고 하면 부른다. 서버가 저장된 몸 정보와 합치고, 하루 기준(칼로리·단백질) 바꾸기 줄을 뒤에 붙인다. 사용자가 이 대화에서 말한 값만 넣고 말하지 않은 칸은 null이다(짐작하지 않는다). 숫자는 말한 그대로 넣는다(91년생은 birthYear 1991, 175에 75킬로는 heightCm 175·weightKg 75). 지금 몸무게(weightKg)는 사용자가 말해야 한다. 목표 기간은 말한 단위 그대로: '12주'는 goalWeeks, '3개월'은 goalMonths, '내년 3월까지'처럼 날짜면 goalUntil(YYYY-MM-DD, 달까지면 그 달의 마지막 날). 주로 바꾸는 셈은 서버가 한다. 활동량 activity: sedentary(앉아서 지냄, 운동을 거의 안 하는 사무직), active(사무직보다 많이 움직이거나 앉아서 일하고 규칙적으로 운동), very_active(힘든 일이나 힘든 운동을 늘 함). 근력 운동을 하는지는 strengthTraining. 목표 goalKind: maintain 유지, lose 감량, gain 증량(양은 goalAmountKg). 모자란 칸이 있으면 invalid_input과 errors(field, code required)가 온다: 그 칸들을 ask_clarification 한 번으로 함께 묻고, 답을 받으면 앞 말의 값까지 모두 넣어 다시 부른다. out_of_range·too_precise는 고치지 말고 그대로 둔다(서버가 사용자에게 알린다). ${BODY_NOTE} ${COMMON_NOTE}`,
    input: z
      .object({
        birthYear: z.number().nullable(),
        sex: z.enum(["male", "female"]).nullable(),
        heightCm: z.number().nullable(),
        weightKg: z.number().nullable(),
        skeletalMuscleKg: z.number().nullable(),
        bmrKcal: z
          .number()
          .nullable()
          .describe("사용자가 잰 기초대사량(인바디 등). 말하지 않으면 null"),
        bmrMeasuredOn: z
          .string()
          .nullable()
          .describe("기초대사량을 잰 날 YYYY-MM-DD"),
        activity: z.enum(["sedentary", "active", "very_active"]).nullable(),
        strengthTraining: z.boolean().nullable(),
        goalKind: z.enum(["maintain", "lose", "gain"]).nullable(),
        goalAmountKg: z.number().nullable(),
        goalWeeks: z.number().nullable(),
        goalMonths: z.number().nullable(),
        goalUntil: z.string().nullable(),
      })
      .strict(),
    toAction: (input) => ({
      type: "update_body_profile",
      changes: {
        birthYear: input.birthYear,
        sex: input.sex,
        heightCm: input.heightCm,
        weightKg: input.weightKg,
        skeletalMuscleKg: input.skeletalMuscleKg,
        bmrKcal: input.bmrKcal,
        bmrMeasuredOn: input.bmrMeasuredOn,
        activity: input.activity,
        strengthTraining: input.strengthTraining,
        goalKind: input.goalKind,
        goalAmountKg: input.goalAmountKg,
        goalPeriod: {
          weeks: input.goalWeeks,
          months: input.goalMonths,
          until: input.goalUntil,
        },
      },
    }),
  }),
  defineTool({
    name: "propose_record_weight",
    strict: false,
    description: `몸무게 기록 한 줄을 넣거나 고치는 줄을 만든다 (기존 saveWeightRecord, 날짜마다 한 줄). '오늘 72.4킬로'나 단위 없이 '72.4'처럼 몸무게를 말하면 kg로 넣는다. 날짜를 말하지 않으면 오늘이다. 골격근량을 말했으면 skeletalMuscleKg, 아니면 null. 미래 날짜는 future_date. 하루 기준을 다시 계산해 달라는 말이 함께 있거나, 다시 계산을 위해 지금 몸무게를 물어 답을 받은 것이면 propose_recalculate_daily_standard도 함께 부른다. 결과가 invalid_input(weightKg out_of_range 등, 받는 범위 30~300 kg 밖)이면 값을 짐작해 고치지 않고, 끝내지도 않는다: ask_clarification으로 지금 몸무게를 다시 묻는다(범위를 함께 알린다). ${BODY_NOTE} ${COMMON_NOTE}`,
    input: z
      .object({
        date: DateText,
        weightKg: z.number(),
        skeletalMuscleKg: z.number().nullable(),
      })
      .strict(),
    toAction: (input) => ({
      type: "record_weight",
      date: input.date,
      weightKg: input.weightKg,
      skeletalMuscleKg: input.skeletalMuscleKg,
    }),
  }),
  defineTool({
    name: "propose_recalculate_daily_standard",
    // 입력이 없어 strict가 지킬 것이 없다. strict 도구는 요청 하나에 20개까지라 끈다 (BUG-NA-1, data/ai/tool-limits.ts).
    // 숫자는 이 도구의 입력이 아니라 서버의 계산(applyBodyRecommendation)이 낸다 (공통 사실 3).
    strict: false,
    description: `저장된 몸 정보와 지금 몸무게로 하루 기준(칼로리·단백질)을 다시 계산해 바꾸는 줄을 만든다 (기존 applyBodyRecommendation, 몸 정보 화면의 공식 추천과 같은 계산). '기준 다시 계산해 줘'에 부른다. 같은 응답에서 부른 몸무게 기록·몸 정보 저장을 적용한 상태로 계산한다. 결과에 numbersShownToUserOnly가 있으면 숫자는 확인 화면에만 보이므로 답에 숫자를 쓰지 않는다. stale_weight(지금 몸무게가 오래됨)와 no_current_weight(몸무게 기록이 하나도 없음)면 ask_clarification으로 지금 몸무게를 묻는다(몸무게를 짐작해 넣지 않는다). 물어서 받은 답이 몸무게가 아니거나 함께 부른 몸무게 기록이 invalid_input이면 끝내지 말고 다시 묻는다. no_body_profile·age_out_of_range·recommendation_out_of_range·already_set은 그대로 두면 서버가 사용자에게 알린다. ${BODY_NOTE} ${COMMON_NOTE}`,
    input: z.object({}).strict(),
    toAction: () => ({ type: "recalculate_daily_standard" }),
  }),
];

/**
 * 묶음 바의 대화 도구 (v3 B3-64): 새 재료 만들기. 앱이 features에 BUNDLE_BA_CHAT_FEATURE를 실었을 때만 준다(빌드 8은 새 재료 줄을
 * 그리지 못한다). 도구 목록 **맨 뒤**에 붙인다 — proposal.ts가 붙인다. strict 도구 20개 한도(BUG-NA-1) 때문에 strict를 끈다.
 * 상시 재고·검색어는 기존 도구(propose_set_staple·propose_update_ingredient)를 그 이름으로 함께 부르게 한다: 서버가 같은 목록의
 * 새 재료를 가리키는 줄로 바꾼다(기대는 줄, data/assistant/ingredient-actions.ts).
 */
export const BUNDLE_BA_TOOLS: readonly AssistantTool[] = [
  defineTool({
    name: "propose_create_ingredient",
    strict: false,
    description: `앱에 없는 재료를 새로 만드는 줄을 만든다 (설정의 새 재료와 같은 규칙). 사용자가 상시 재고에 넣거나 쿠팡 검색어를 붙이려는 재료가 문맥의 '상시 재고'·'그 밖의 재료'에 없을 때 부른다. 이 도구만 부르지 말고, 같은 응답에서 그 일의 도구(propose_set_staple 또는 propose_update_ingredient)도 같은 이름으로 함께 부른다(예: 간장 상시 재고에 넣어 줘 → propose_create_ingredient(간장) + propose_set_staple(간장, true)). 재료가 여럿이면 재료마다 둘씩 부른다. name은 사용자가 말한 재료 이름 그대로다. category: protein(고기·생선·달걀·두부·유제품처럼 단백질 재료), carb(밥·면·빵·떡·감자처럼 탄수화물), veg_seasoning(채소·과일·버섯·양념·장·소스·기름). unit은 사용자가 단위를 말했을 때만 넣는다(g, ml, 개, 모, 봉, 스쿱, 쪽 가운데 그대로). 말하지 않았으면 null이다(분량 없음). 단위를 짐작해 넣지 않는다. 사용자가 말한 단위가 목록에 없으면(큰술, 컵 등) 그 말 그대로 넣는다: unsupported_unit이 오면 ask_clarification으로 'g·ml·개·모·봉·스쿱·쪽 가운데 무엇으로 할지, 분량을 적지 않을 재료면 분량 없음'을 묻는다. ingredient_exists면 이미 있는 재료다: 새로 만들지 않고 그 재료로 다른 도구만 부른다. ${COMMON_NOTE}`,
    input: z
      .object({
        name: z.string(),
        category: z.enum(["protein", "carb", "veg_seasoning"]),
        unit: z
          .string()
          .nullable()
          .describe("사용자가 말한 단위. 말하지 않았으면 null(분량 없음)"),
      })
      .strict(),
    toAction: (input) => ({
      type: "new_ingredient",
      name: input.name,
      category: input.category,
      unit: input.unit,
    }),
  }),
];

/** 그 요청에서 쓸 수 있는 도구 (몸 정보 도구 빼고, Claude에 보내는 앞부분 목록). */
function toolsFor(features: readonly string[]): readonly AssistantTool[] {
  return features.includes(BUNDLE_GA_CHAT_FEATURE)
    ? [...ASSISTANT_TOOLS, ...BUNDLE_GA_TOOLS]
    : ASSISTANT_TOOLS;
}

/** 그 요청에서 AI가 부를 수 있는 도구 전부 (몸 정보 도구는 BODY_INFO_FEATURE를 알린 요청에만). */
function callableToolsFor(
  features: readonly string[],
): readonly AssistantTool[] {
  return [
    ...toolsFor(features),
    ...(features.includes(BODY_INFO_FEATURE) ? BODY_TOOLS : []),
    ...(features.includes(BUNDLE_BA_CHAT_FEATURE) ? BUNDLE_BA_TOOLS : []),
  ];
}

function toClaudeTool(tool: AssistantTool): Anthropic.Tool {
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
}

/** 몸 정보 도구의 Claude 정의 (B3-44). 도구 목록 맨 뒤에 붙인다(앞부분 캐시와 옛 빌드의 목록이 그대로). */
export function claudeAssistantBodyTools(): Anthropic.Tool[] {
  return BODY_TOOLS.map(toClaudeTool);
}

/** 묶음 바 도구의 Claude 정의 (B3-64). 도구 목록 맨 뒤에 붙인다. */
export function claudeAssistantBundleBaTools(): Anthropic.Tool[] {
  return BUNDLE_BA_TOOLS.map(toClaudeTool);
}

/** 몸 정보 도구 이름인가. */
export function isBodyToolName(name: string): boolean {
  return BODY_TOOLS.some((tool) => tool.name === name);
}

/** Claude Messages API에 보낼 도구 정의 (매주 동작 도구는 strict, 설정·레시피 도구는 strict 아님). 매번 같은 값이라 캐시 앞부분에 둘 수 있다. */
export function claudeAssistantTools(
  features: readonly string[] = [],
): Anthropic.Tool[] {
  return toolsFor(features).map(toClaudeTool);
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
  const tool = callableToolsFor(features).find((other) => other.name === name);
  if (tool === undefined) return { ok: false, reason: "unknown_tool" };
  const parsed = tool.input.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid_input" };
  return {
    ok: true,
    request: tool.toAction(parsed.data, context),
  };
}
