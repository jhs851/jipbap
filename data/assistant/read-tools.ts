import "server-only";

/**
 * T1 묻는 말에 답하기의 읽기 도구 (B2-30, docs/api-v2.md 10.11). 서버 전용이다. 저장하지 않는다.
 *
 * - 도구는 기존 읽기 함수의 얇은 포장이다: 식단(getWeekPlanView, B2-02), 장보기(getShoppingListViewForApp, B2-06),
 *   레시피(getRecipeListView, B2-07), 평가 이력(getMenuRatingHistory, B2-13), 기억해 둔 일정(getRememberedMeals, B2-31),
 *   설정(getSettingsView, B2-08), 재료 영양(getRecipeFormIngredients, B2-26). 값을 다시 계산하지 않고 그 결과에서 답에 필요한 칸만 골라 짧은 JSON으로 준다.
 * - 과거 주도 읽는다 (B2-30 10번). 식단이 없는 주는 plan: null, 확정된 식단이 없는 주의 장보기는 list: null이다.
 * - 결과 글은 답 검사(domain/assistant-answer.ts)의 근거가 된다. 답의 숫자는 이 글에 있어야 한다.
 * - AI 서비스 없이 테스트가 직접 부른다 (B2-30 6번).
 */
import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Database } from "../../db/database.ts";
import type { UserId } from "../../domain/account.ts";
import { matchByName } from "../../domain/assistant-settings-action.ts";
import { isWeekStart } from "../../domain/date.ts";
import { isMeasuredUnit } from "../../domain/ingredient.ts";
import { weekDailyAverage } from "../../domain/week-daily-average.ts";
import { getMenuRatingHistory } from "../meal-rating.ts";
import { getRecipeFormIngredients, getRecipeListView } from "../recipes.ts";
import { getRememberedMeals } from "../remembered-meals.ts";
import { getSettingsView } from "../settings.ts";
import { getShoppingListViewForApp } from "../shopping-list.ts";
import { getWeekPlanView } from "../week-plan.ts";

export type AssistantReadContext = {
  /** 요청의 주인 (v3 B3-09). */
  userId: UserId;
  /** 앱용 API의 오늘 (getTodayForApi). 과거·이번·미래 주를 가른다. */
  today: string;
  db: Database;
};

/**
 * 읽기 도구 결과. ok true면 data가 AI에게 그대로 가는 값이다.
 * ok false: unknown_tool(없는 이름), invalid_input(입력 모양이 틀림, 예: 월요일이 아닌 주).
 */
export type AssistantReadResult =
  | { ok: true; data: unknown }
  | { ok: false; reason: "unknown_tool" | "invalid_input" };

const WeekStartText = z
  .string()
  .describe("그 주의 월요일 날짜 YYYY-MM-DD (문맥의 날짜표에서 고른다)")
  .refine(isWeekStart);
const WeekInput = z.object({ weekStart: WeekStartText }).strict();
const NoInput = z.object({}).strict();

type ReadTool = {
  name: string;
  description: string;
  input: z.ZodType;
  read: (input: unknown, context: AssistantReadContext) => Promise<unknown>;
};

function defineReadTool<Schema extends z.ZodType>(spec: {
  name: string;
  description: string;
  input: Schema;
  read: (
    input: z.infer<Schema>,
    context: AssistantReadContext,
  ) => Promise<unknown>;
}): ReadTool {
  return {
    ...spec,
    read: (input, context) => spec.read(input as z.infer<Schema>, context),
  };
}

const READ_NOTE =
  "읽기만 한다. 저장하지 않는다. 결과의 숫자를 그대로 답에 쓴다 (계산해서 새 숫자를 만들지 않는다).";

async function readWeekPlan(weekStart: string, context: AssistantReadContext) {
  const view = await getWeekPlanView(context.userId, weekStart, context.db, {
    today: context.today,
  });
  // 하루 기준 (지금 설정). 판정은 칼로리 90~110%, 단백질 90% 이상이다
  const standard = view.standard;
  if (view.plan === null) {
    return { weekStart, period: view.period, standard, plan: null };
  }
  const datesBy = (status: "met" | "missed" | "excluded") =>
    view.plan?.days
      .filter((day) => day.verdict.status === status)
      .map((day) => day.date) ?? [];
  const days = view.plan.days.map((day) => ({
    date: day.date,
    weekday: day.weekday,
    status: day.verdict.status,
    reasons: day.verdict.reasons,
    kcal: day.verdict.kcal,
    proteinG: day.verdict.proteinG,
    carbG: day.carbFat.carbG,
    fatG: day.carbFat.fatG,
    meals: day.meals.map((meal) => ({
      slot: meal.slot,
      kind: meal.kind,
      menu: meal.recipe?.name ?? null,
      kcal: meal.recipe?.kcal ?? null,
      proteinG: meal.recipe?.proteinG ?? null,
      rating: meal.rating,
    })),
  }));
  return {
    weekStart,
    period: view.period,
    standard,
    plan: {
      status: view.plan.status,
      // 하루 평균 (B3-57): 판정한 날만 평균, 판정 제외 날은 뺀다. 넣을 날이 없으면 null (domain/week-daily-average.ts)
      dailyAverage: weekDailyAverage(days),
      // 판정에서 빠진 날(외식·스킵·치팅이 있는 날)은 모자란 날이 아니다 (SPEC 3장 규칙 5 판정)
      metDays: datesBy("met"),
      missedDays: datesBy("missed"),
      excludedDays: datesBy("excluded"),
      days,
    },
  };
}

async function readShoppingList(
  weekStart: string,
  context: AssistantReadContext,
) {
  const view = await getShoppingListViewForApp(
    context.userId,
    weekStart,
    context.db,
    {
      today: context.today,
    },
  );
  if (view.list === null) {
    // 확정된 식단이 없으면 장보기 목록이 없다 (초안뿐이어도, B2-30 3번)
    return { weekStart, period: view.period, list: null };
  }
  return {
    weekStart,
    period: view.period,
    list: view.list.categories.flatMap((group) =>
      group.items.map((item) => {
        // 분량 빈 줄(B3-72 9번): 숫자 없이 "분량 비어 있음"과 그 레시피 이름만 간다. 빈 줄 몫의 분량은 어디에도 없다
        const blank =
          item.kind !== "stock_check" &&
          item.blankAmountRecipeNames !== undefined
            ? {
                blankAmount: "분량 비어 있음",
                blankAmountRecipes: item.blankAmountRecipeNames,
              }
            : {};
        return item.kind === "stock_check" || item.kind === "no_amount"
          ? {
              name: item.name,
              category: item.category,
              kind: item.kind,
              haveAtHome: item.haveAtHome,
              ...blank,
            }
          : {
              name: item.name,
              category: item.category,
              kind: "quantity" as const,
              unit: item.unit,
              neededAmount: item.neededAmount,
              buyAmount: item.purchase.amount,
              packs: item.purchase.packs,
              haveAtHome: item.haveAtHome,
              ...blank,
            };
      }),
    ),
  };
}

const IngredientNutritionInput = z
  .object({
    ingredientName: z
      .string()
      .describe(
        "사용자가 말한 재료 이름 그대로 (예: 두부, 목살). 서버가 찾는다",
      ),
    amount: z
      .number()
      .nullable()
      .describe(
        "사용자가 기준 분량이 아닌 분량을 물었을 때만 그 분량 (그 재료의 단위로, 예: 목살 200 g이면 200). 아니면 null",
      ),
  })
  .strict();

/** 분량을 곱한 값. 저장된 값과 같은 소수 둘째 자리까지 (소수 오차를 먼저 정리한다). */
function scaled(value: number, factor: number): number {
  return Math.round(Math.round(value * factor * 1e6) / 1e4) / 100;
}

/**
 * 재료 영양 (2026-11-30 심바 지시, B2-26 재료 표). 앱에 있는 값만 준다. 이름은 B2-29와 같은 방법으로 찾는다
 * (공백·대소문자 무시, 같은 이름이 없으면 그 말이 든 이름들). 분량을 물으면 서버가 곱해 forAmount로 준다
 * (AI가 계산하면 답 검사에 걸리므로 계산은 서버가 한다).
 */
async function readIngredientNutrition(
  input: z.infer<typeof IngredientNutritionInput>,
  context: AssistantReadContext,
) {
  const matched = matchByName(
    await getRecipeFormIngredients(context.userId, context.db),
    input.ingredientName,
  );
  return {
    query: input.ingredientName,
    // 빈 배열이면 앱에 없는 재료다
    ingredients: matched.map((item) => {
      const { nutrition } = item;
      const factor =
        nutrition === null || input.amount === null || input.amount <= 0
          ? null
          : isMeasuredUnit(nutrition.basis.unit)
            ? input.amount / 100
            : input.amount;
      return {
        name: item.name,
        unit: item.unit,
        // 단위가 없는 재료(김치 등 5개)는 분량을 정하지 않아 영양 값도 없다
        noAmount: item.noAmount,
        // null이면 "값 없음" (0과 다르다)
        perBasis:
          nutrition === null
            ? null
            : {
                basisAmount: nutrition.basis.amount,
                basisUnit: nutrition.basis.unit,
                kcal: nutrition.kcal,
                proteinG: nutrition.proteinG,
                carbG: nutrition.carbG,
                fatG: nutrition.fatG,
              },
        source: item.nutritionSource,
        forAmount:
          nutrition === null || factor === null
            ? null
            : {
                amount: input.amount,
                unit: nutrition.basis.unit,
                kcal: scaled(nutrition.kcal, factor),
                proteinG: scaled(nutrition.proteinG, factor),
                carbG: scaled(nutrition.carbG, factor),
                fatG: scaled(nutrition.fatG, factor),
              },
      };
    }),
  };
}

/** 읽기 도구 7개. 순서가 Claude에 보내는 순서다 (캐시가 깨지지 않게 바꾸지 않는다). */
export const ASSISTANT_READ_TOOLS: readonly ReadTool[] = [
  defineReadTool({
    name: "read_week_plan",
    description: `한 주의 식단을 읽는다 (기존 getWeekPlanView). 하루 기준(standard: dailyKcal, dailyProteinG)과 날마다 판정(status met/missed/excluded, reasons kcal_low·kcal_high·protein_low), 하루 합계(kcal, proteinG, carbG, fatG), 세 끼(menu, kind recipe/cheat/eat_out/skip)가 온다. missedDays가 기준을 못 맞춘 날이다. excludedDays(외식·스킵·치팅이 있는 날)는 판정에서 빠진 날이라 모자란 날이 아니다. 하루 평균(칼로리·단백질·탄수·지방)을 물으면 plan.dailyAverage의 숫자 하나를 그대로 답한다(날마다 값을 나열하지 않는다). dailyAverage는 판정한 날(countedDays)만 평균한 값이고 skippedDays(외식·스킵·치팅이 있는 날)는 뺐다 — 뺀 날이 있으면 그렇다고 함께 말한다. dailyAverage가 null이면(판정한 날이 없음) 평균을 낼 수 없다고 답한다. 식단이 없으면 plan이 null이고 평균도 낼 수 없다. 과거 주도 읽힌다. ${READ_NOTE}`,
    input: WeekInput,
    read: (input, context) => readWeekPlan(input.weekStart, context),
  }),
  defineReadTool({
    name: "read_shopping_list",
    description: `한 주의 장보기 목록을 읽는다 (기존 장보기). 품목마다 필요량(neededAmount, unit), 살 양(buyAmount, packs), 집에 있음 체크가 온다. 상시 재고 품목은 kind stock_check(수량 없음). kind no_amount는 상시 재고에서 뺀 분량 없는 재료라 사야 하지만 분량이 없다(이름만 말하고 숫자를 붙이지 않는다). blankAmount("분량 비어 있음")가 있는 품목은 blankAmountRecipes의 레시피에서 그 재료의 분량이 비어 있다: quantity면 neededAmount는 분량이 있는 레시피만 더한 값이라 실제보다 적을 수 있다고 말하고, no_amount면 이름만 말한다. 비어 있는 분량을 짐작해 숫자를 만들지 않는다. 확정된 식단이 없으면(식단이 없거나 초안뿐) list가 null이다. ${READ_NOTE}`,
    input: WeekInput,
    read: (input, context) => readShoppingList(input.weekStart, context),
  }),
  defineReadTool({
    name: "read_recipes",
    description: `레시피 목록을 읽는다 (기존 레시피 풀, 휴지통의 레시피는 없다). 레시피마다 이름, 쓰일 끼니(meals: lunch·dinner·snack, 둘이면 점심·저녁 둘 다), 칼로리(kcal), 단백질(proteinG), 탄수(carbG)·지방(fatG, 값 없음은 null), 활성 여부, 두 끼 레시피인지(twoMeals)가 온다. 숫자는 한 끼 몫이다(두 끼 레시피는 재료로 만든 두 끼 몫의 반). 같은 이름이 점심만·저녁만으로 따로 있을 수 있다. 만드는 법은 answer_recipe_steps로 답한다. ${READ_NOTE}`,
    input: NoInput,
    read: async (_input, context) => {
      // 끼니 여러 개(B3-23): 같은 레시피를 한 번만 (새 묶음 sections). 두 끼 레시피(B3-25)는 한 끼 몫
      const { sections } = await getRecipeListView(context.userId, context.db);
      return {
        recipes: (sections ?? []).flatMap((section) =>
          section.recipes.map((recipe) => ({
            name: recipe.name,
            meals: recipe.meals ?? [recipe.slot],
            kcal: recipe.perMeal?.kcal ?? recipe.kcal,
            proteinG: recipe.perMeal?.proteinG ?? recipe.proteinG,
            carbG: recipe.perMeal?.carbG ?? recipe.carbG,
            fatG: recipe.perMeal?.fatG ?? recipe.fatG,
            isActive: recipe.isActive,
            twoMeals: recipe.twoMeals ?? false,
          })),
        ),
      };
    },
  }),
  defineReadTool({
    name: "read_meal_ratings",
    description: `먹은 뒤 평가의 메뉴별 이력을 읽는다 (기존 getMenuRatingHistory). 메뉴마다 또 먹을래(again)와 별로(meh) 횟수가 온다. 평가가 없는 메뉴는 없다. ${READ_NOTE}`,
    input: NoInput,
    read: async (_input, context) => ({
      menus: await getMenuRatingHistory(context.userId, context.db),
    }),
  }),
  defineReadTool({
    name: "read_remembered_meals",
    description: `아직 식단이 없는 주에 기억해 둔 외식·스킵 일정을 읽는다 (기존 getRememberedMeals). 그 주를 처음 짤 때 반영된다. unappliedReason cheat_cell은 치팅 칸이라 반영하지 못한 것이다. ${READ_NOTE}`,
    input: WeekInput,
    read: async (input, context) => ({
      weekStart: input.weekStart,
      meals: await getRememberedMeals(
        context.userId,
        input.weekStart,
        context.db,
      ),
    }),
  }),
  defineReadTool({
    name: "read_settings",
    description: `설정을 읽는다 (기존 getSettingsView). 하루 기준(dailyKcal, dailyProteinG, dailyCarbG, dailyFatG), 치팅 칸(cheatWeekday, cheatSlot), 싫어하는 재료 문장이 온다. 칼로리는 기준의 90~110%, 단백질은 90% 이상이면 기준 충족이다. ${READ_NOTE}`,
    input: NoInput,
    read: async (_input, context) => {
      const settings = await getSettingsView(context.userId, context.db);
      return {
        dailyKcal: settings.dailyKcal,
        dailyProteinG: settings.dailyProteinG,
        dailyCarbG: settings.dailyCarbG,
        dailyFatG: settings.dailyFatG,
        cheatWeekday: settings.cheatWeekday,
        cheatSlot: settings.cheatSlot,
        dislikedIngredients: settings.dislikedIngredients,
      };
    },
  }),
  defineReadTool({
    name: "read_ingredient_nutrition",
    description: `재료의 영양 정보를 읽는다 (재료 표, B2-26). 이름에 맞는 재료마다 기준 분량(g 재료는 100 g, ml 재료는 100 ml, 그 밖은 1개·1모·1스쿱 같은 1단위)당 kcal·단백질(proteinG)·탄수(carbG)·지방(fatG)과 출처(source)가 온다. perBasis가 null이면 앱에 값이 없는 재료다("값 없음"이라 답한다, 0이 아니다). ingredients가 비면 앱에 없는 재료다. 기준 분량이 아닌 분량(목살 200 g)을 물으면 amount에 그 분량을 넣고, 서버가 곱한 forAmount의 값을 그대로 쓴다. 단위가 재료 단위와 다르면(두부를 g으로) 계산하지 말고 기준 분량당 값으로 답한다. ${READ_NOTE}`,
    input: IngredientNutritionInput,
    read: (input, context) => readIngredientNutrition(input, context),
  }),
];

export function isAssistantReadTool(name: string): boolean {
  return ASSISTANT_READ_TOOLS.some((tool) => tool.name === name);
}

/** Claude Messages API에 보낼 읽기 도구 정의 (strict: true). */
export function claudeAssistantReadTools(): Anthropic.Tool[] {
  return ASSISTANT_READ_TOOLS.map((tool) => {
    const { schema } = zodOutputFormat(tool.input);
    if (schema.type !== "object") {
      throw new Error(`도구 입력은 객체여야 한다: ${tool.name}`);
    }
    return {
      name: tool.name,
      description: tool.description,
      input_schema: schema as Anthropic.Tool.InputSchema,
      strict: true,
    };
  });
}

/** 읽기 도구 하나를 부른다. DB는 바뀌지 않는다. AI 서비스 없이 테스트가 직접 부른다. */
export async function runAssistantReadTool(
  name: string,
  input: unknown,
  context: AssistantReadContext,
): Promise<AssistantReadResult> {
  const tool = ASSISTANT_READ_TOOLS.find((other) => other.name === name);
  if (tool === undefined) return { ok: false, reason: "unknown_tool" };
  const parsed = tool.input.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid_input" };
  return { ok: true, data: await tool.read(parsed.data, context) };
}
