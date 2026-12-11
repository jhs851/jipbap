import "server-only";

/**
 * T1 할 일 목록 적용 (B2-21, docs/api-v2.md 10.9). 서버 전용이다. AI를 부르지 않는다.
 *
 * - 확인 화면에서 남긴 줄들을 받은 순서대로, **트랜잭션 하나에서** 기존 쓰기 함수로 저장한다 (runAssistantAction, 4번).
 * - 줄마다 미리 볼 때의 기준(basis)과 지금 상태를 비교한다 (domain/assistant-action.ts의 AssistantLineBasis).
 *   돌리기 직전 상태가 다르면(목록을 만든 뒤 바뀜, 앞 줄을 뺌) 또는 돌린 결과가 미리 본 것과 다르면 changed_since_proposal.
 * - **한 줄이라도 거절되면 아무 줄도 저장하지 않는다** (함께 취소, 3번). 거절된 줄들과 사유를 모두 돌려준다.
 *   외식·스킵을 고르지 않은 줄(kind null)이 있으면 DB에 닿기 전에 거절한다 (8번).
 * - 예상 못 한 오류는 예외다. 트랜잭션이 통째로 되돌려진다.
 * - 대화의 할 일이면(conversationId, B3-38) 같은 트랜잭션에서 맨 먼저 대화에 "적용함"을 남긴다(recordConversationApplied).
 *   끝난 대화면 conversation_ended, 없는·남의 대화면 not_found이고 아무것도 저장하지 않는다. 줄이 거절되면 그 기록도 함께 취소된다.
 */
import { z } from "zod";
import { getDb } from "../../db/client.ts";
import type { Database } from "../../db/database.ts";
import type { UserId } from "../../domain/account.ts";
import {
  type ApplyAssistantActionsResult,
  type ApplyLine,
  type ApplyRejection,
  type AssistantAction,
  basisPartOf,
  weekStartOfAction,
} from "../../domain/assistant-action.ts";
import { isBodyAction } from "../../domain/assistant-body-action.ts";
import { isNewIngredientDependent } from "../../domain/assistant-ingredient-action.ts";
import type { ConversationApplyRejection } from "../../domain/conversation.ts";
import { isDateString, isWeekStart } from "../../domain/date.ts";
import {
  INGREDIENT_CATEGORIES,
  INGREDIENT_UNITS,
} from "../../domain/ingredient.ts";
import { recordConversationApplied } from "../conversations.ts";
import { lockPlanWrites } from "../week-store.ts";
import {
  isStateAction,
  isWeekAction,
  loadStateOf,
  runAssistantAction,
} from "./actions.ts";
import { runBodyAction } from "./body-actions.ts";
import { hasIngredientNamed } from "./ingredient-actions.ts";
import { loadWeekSnapshot } from "./week-snapshot.ts";

/** 한 번에 적용할 수 있는 줄 수. 한 문장의 목록은 몇 줄이다 (be 판단). */
export const MAX_APPLY_LINES = 30;

const Slot = z.enum(["lunch", "snack", "dinner"]);
const DateText = z.string().refine(isDateString);
const WeekStartText = z.string().refine(isWeekStart);
const Id = z.number().int().positive();
const OutKind = z.enum(["eat_out", "skip"]).nullable();

/** 적용이 받는 할 일 (정해진 할 일만. "다른 걸로" 교체처럼 정해지지 않은 줄은 받지 않는다). */
const Weekday = z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);
const LooseNumber = z.number();

const ActionSchema: z.ZodType<AssistantAction> = z.discriminatedUnion("type", [
  // 설정·레시피 줄 (B2-29). 숫자의 범위는 기존 함수가 다시 검사한다.
  z
    .object({
      type: z.literal("save_settings"),
      dailyKcal: LooseNumber,
      dailyProteinG: LooseNumber,
      cheatWeekday: Weekday,
      cheatSlot: Slot,
    })
    .strict(),
  z
    .object({
      type: z.literal("save_carb_fat_standard"),
      dailyCarbG: LooseNumber,
      dailyFatG: LooseNumber,
    })
    .strict(),
  z
    .object({ type: z.literal("save_disliked_ingredients"), text: z.string() })
    .strict(),
  // 평가 요청 알림 (B2-29 4번). 시각의 모양·범위는 saveRatingReminders가 다시 검사한다.
  z
    .object({
      type: z.literal("save_rating_reminders"),
      ratingReminders: z
        .object({
          lunch: z.object({ enabled: z.boolean(), time: z.string() }).strict(),
          dinner: z.object({ enabled: z.boolean(), time: z.string() }).strict(),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      type: z.literal("set_staple"),
      ingredientId: Id,
      isStaple: z.boolean(),
    })
    .strict(),
  z
    .object({
      type: z.literal("set_ingredient_query"),
      ingredientId: Id,
      coupangQuery: z.string(),
    })
    .strict(),
  z
    .object({
      type: z.literal("update_recipe"),
      recipeId: Id,
      input: z
        .object({
          name: z.string(),
          mainProtein: z
            .enum(["beef", "pork", "chicken", "seafood", "tofu"])
            .nullable(),
          slot: Slot,
          kcal: LooseNumber,
          proteinG: LooseNumber,
          carbG: LooseNumber.nullable(),
          fatG: LooseNumber.nullable(),
          ingredients: z.array(
            z
              .object({
                kind: z.literal("existing"),
                ingredientId: Id,
                amount: LooseNumber.nullable(),
              })
              .strict(),
          ),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      type: z.literal("set_recipe_active"),
      recipeId: Id,
      isActive: z.boolean(),
    })
    .strict(),
  // 몸 정보 (B3-44). 값의 범위·소수·① 동의는 저장 함수(saveBodyProfile·saveWeightRecord)가 다시 검사하고,
  // 하루 기준은 applyBodyRecommendation이 다시 계산해 같을 때만 저장한다.
  z
    .object({
      type: z.literal("save_body_profile"),
      input: z
        .object({
          birthYear: LooseNumber.nullable(),
          sex: z.enum(["male", "female"]).nullable(),
          heightCm: LooseNumber.nullable(),
          heightSource: z.enum(["manual", "health"]).nullable(),
          weightKg: LooseNumber.nullable(),
          skeletalMuscleKg: LooseNumber.nullable(),
          bmrKcal: LooseNumber.nullable(),
          bmrMeasuredOn: z.string().nullable(),
          activity: z.enum(["sedentary", "active", "very_active"]).nullable(),
          strengthTraining: z.boolean().nullable(),
          goalKind: z.enum(["maintain", "lose", "gain"]).nullable(),
          goalAmountKg: LooseNumber.nullable(),
          goalWeeks: LooseNumber.nullable(),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      type: z.literal("record_weight"),
      date: DateText,
      weightKg: LooseNumber,
      skeletalMuscleKg: LooseNumber.nullable(),
    })
    .strict(),
  z
    .object({
      type: z.literal("apply_daily_standard"),
      kcal: z.number().int(),
      proteinG: z.number().int(),
    })
    .strict(),
  // 묶음 바 (B3-64): 새 재료와 그 재료에 기대는 줄. 이름 검사·같은 이름은 적용 때 다시 본다(기준과 DB 고유 조건)
  z
    .object({
      type: z.literal("create_ingredient"),
      name: z.string(),
      category: z.enum(INGREDIENT_CATEGORIES),
      unit: z.enum(INGREDIENT_UNITS).nullable(),
    })
    .strict(),
  z
    .object({
      type: z.literal("set_new_ingredient_staple"),
      ingredientName: z.string(),
      isStaple: z.boolean(),
    })
    .strict(),
  z
    .object({
      type: z.literal("set_new_ingredient_query"),
      ingredientName: z.string(),
      coupangQuery: z.string(),
    })
    .strict(),
  // 묶음 가 (B3-33): 휴지통 숨기기, 남은 끼니 넣기
  z
    .object({
      type: z.literal("set_recipe_hidden"),
      recipeId: Id,
      hidden: z.literal(true),
    })
    .strict(),
  z
    .object({
      type: z.literal("place_leftover"),
      date: DateText,
      slot: Slot,
      targetDate: DateText,
      targetSlot: Slot,
    })
    .strict(),
  z
    .object({
      type: z.literal("mark_meal_out"),
      date: DateText,
      slot: Slot,
      kind: OutKind,
    })
    .strict(),
  z
    .object({
      type: z.literal("swap_meal"),
      date: DateText,
      slot: Slot,
      recipeId: Id,
    })
    .strict(),
  z
    .object({
      type: z.literal("release_meal_out"),
      date: DateText,
      slot: Slot,
    })
    .strict(),
  z
    .object({
      type: z.literal("regenerate_week"),
      weekStart: WeekStartText,
      seed: z.number().int().nonnegative(),
      keepPastDays: z.boolean(),
    })
    .strict(),
  z
    .object({ type: z.literal("confirm_week"), weekStart: WeekStartText })
    .strict(),
  z
    .object({
      type: z.literal("set_shopping_check"),
      weekStart: WeekStartText,
      ingredientId: Id,
      haveAtHome: z.boolean(),
    })
    .strict(),
  z
    .object({
      type: z.literal("rate_meal"),
      date: DateText,
      slot: Slot,
      rating: z.enum(["again", "meh"]).nullable(),
    })
    .strict(),
  z
    .object({
      type: z.literal("remember_meal_out"),
      date: DateText,
      slot: Slot,
      kind: OutKind,
    })
    .strict(),
]);

const LinesSchema = z
  .array(
    z
      .object({
        action: ActionSchema,
        basis: z.object({ before: z.string(), after: z.string() }).strict(),
      })
      .strict(),
  )
  .min(1)
  .max(MAX_APPLY_LINES);

/** 본문의 lines를 읽는다. 모양이 틀리면 null. */
export function readApplyLines(input: unknown): ApplyLine[] | null {
  const parsed = LinesSchema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

/** 대화가 끝났거나 없어 되돌린다. 바깥으로 나가지 않는다. */
class ConversationRollback extends Error {
  readonly reason: ConversationApplyRejection["reason"];
  constructor(reason: ConversationApplyRejection["reason"]) {
    super("대화 적용을 되돌린다");
    this.reason = reason;
  }
}

/** 되돌리기 위해 던지는 값. 바깥으로 나가지 않는다. */
class ApplyRollback extends Error {
  readonly rejected: ApplyRejection[];
  constructor(rejected: ApplyRejection[]) {
    super("적용을 되돌린다");
    this.rejected = rejected;
  }
}

function needsOutKind(action: AssistantAction): boolean {
  return (
    (action.type === "mark_meal_out" || action.type === "remember_meal_out") &&
    action.kind === null
  );
}

/**
 * 한 줄을 기존 쓰기 함수로 돌린다. 거절이면 그 줄의 거절, 아니면 null.
 * 몸 정보 줄의 칸 오류(invalid_input)는 저장 주소와 같은 errors를 함께 싣는다(화면 명세 50.3 칸 문구, F3-31).
 */
async function runLine(
  tx: Database,
  index: number,
  action: AssistantAction,
  options: { userId: UserId; today: string },
): Promise<ApplyRejection | null> {
  if (isBodyAction(action)) {
    const outcome = await runBodyAction(
      tx,
      options.userId,
      action,
      options.today,
    );
    if (outcome.ok) return null;
    return "errors" in outcome
      ? { index, reason: outcome.reason, errors: outcome.errors }
      : { index, reason: outcome.reason };
  }
  const outcome = await runAssistantAction(tx, action, {
    ...options,
    mode: "apply",
  });
  return outcome.ok ? null : { index, reason: outcome.reason };
}

/**
 * 할 일 목록을 적용한다. lines는 readApplyLines로 읽은 것이다.
 * 전부 저장되거나 전부 저장되지 않는다.
 */
export async function applyAssistantActions(
  lines: readonly ApplyLine[],
  options: { today: string; userId: UserId; conversationId?: number },
  db: Database = getDb(),
): Promise<ApplyAssistantActionsResult | ConversationApplyRejection> {
  const { userId } = options;
  if (lines.length === 0 || lines.length > MAX_APPLY_LINES) {
    return { ok: false, reason: "invalid_input" };
  }
  const unchosen = lines.flatMap((line, index) =>
    needsOutKind(line.action)
      ? [{ index, reason: "out_kind_not_chosen" as const }]
      : [],
  );
  if (unchosen.length > 0) {
    return { ok: false, reason: "rejected", rejected: unchosen };
  }

  try {
    await db.transaction(async (tx) => {
      await lockPlanWrites(tx, userId);
      if (options.conversationId !== undefined) {
        const recorded = await recordConversationApplied(
          userId,
          options.conversationId,
          lines,
          tx,
        );
        if (!recorded.ok) throw new ConversationRollback(recorded.reason);
      }
      const rejected: ApplyRejection[] = [];
      for (const [index, line] of lines.entries()) {
        const { action, basis } = line;
        const stateOf = async () => {
          if (isStateAction(action)) {
            return JSON.stringify(
              await loadStateOf(tx, userId, action, options.today),
            );
          }
          if (!isWeekAction(action)) throw new Error("식단 줄이어야 한다");
          const weekStart = weekStartOfAction(action);
          if (weekStart === null) throw new Error("주가 없는 식단 줄");
          return basisPartOf(
            action,
            await loadWeekSnapshot(tx, userId, weekStart),
          );
        };
        const stateBefore = await stateOf();
        // 새 재료 줄을 빼고 기대는 줄만 적용하면 그 재료가 없다: 따로 알린다 (B3-64, design-v3 57.5-5)
        if (
          isNewIngredientDependent(action) &&
          stateBefore !== basis.before &&
          !(await hasIngredientNamed(tx, userId, action.ingredientName))
        ) {
          rejected.push({ index, reason: "new_ingredient_missing" });
          continue;
        }
        if (stateBefore !== basis.before) {
          rejected.push({ index, reason: "changed_since_proposal" });
          continue;
        }
        const rejection = await runLine(tx, index, action, {
          userId,
          today: options.today,
        });
        if (rejection !== null) {
          rejected.push(rejection);
          continue;
        }
        if ((await stateOf()) !== basis.after) {
          rejected.push({ index, reason: "changed_since_proposal" });
        }
      }
      if (rejected.length > 0) throw new ApplyRollback(rejected);
    });
  } catch (error) {
    if (error instanceof ApplyRollback) {
      return { ok: false, reason: "rejected", rejected: error.rejected };
    }
    if (error instanceof ConversationRollback) {
      return { ok: false, reason: error.reason };
    }
    throw error;
  }
  return { ok: true, applied: lines.length };
}
