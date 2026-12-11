/**
 * DB 스키마 (B-02). SPEC 7장의 테이블 7개.
 *
 * 이 파일을 고치면 `pnpm db:generate`가 달라진 만큼의 SQL을 db/migrations/에 만든다.
 * 테이블을 직접 고치는 SQL은 손으로 쓰지 않는다. 만든 SQL 파일은 읽어 보고 커밋한다.
 *
 * - 정해진 값만 받는 컬럼은 text + CHECK 제약이다. 값 목록은 domain/에 있다.
 * - 모든 테이블에 RLS를 켠다(정책 없음). 이유와 확인 방법은 db/README.md.
 * - 나중에 user_id를 붙일 때 바꿀 곳은 db/README.md의 표에 테이블별로 적었다.
 */
import { type SQL, sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import { AI_USAGE_KINDS } from "../domain/ai-usage.ts";
import type { ApplyLine } from "../domain/assistant-action.ts";
import {
  ASSISTANT_LOG_APPLY_STATES,
  ASSISTANT_LOG_ENTRIES,
  ASSISTANT_LOG_FAILURES,
  ASSISTANT_LOG_PATHS,
} from "../domain/assistant-log.ts";
import { CONSENT_KINDS } from "../domain/body-consent.ts";
import {
  BODY_ACTIVITIES,
  BODY_GOAL_KINDS,
  BODY_SEXES,
  BODY_VALUE_SOURCES,
} from "../domain/body-profile.ts";
import {
  CONVERSATION_MAX_TURNS,
  CONVERSATION_REPLY_KINDS,
  CONVERSATION_STATES,
  CONVERSATION_TURN_STATUSES,
  type ConversationReplyLines,
  PERSONAL_DATA_ERASURE_KINDS,
} from "../domain/conversation.ts";
import {
  COUPANG_PRODUCT_NAME_MAX_LENGTH,
  COUPANG_PRODUCT_URL_MAX_LENGTH,
} from "../domain/coupang-product.ts";
import { DISLIKED_INGREDIENTS_MAX_LENGTH } from "../domain/disliked-ingredients.ts";
import {
  INGREDIENT_CATEGORIES,
  INGREDIENT_UNITS,
} from "../domain/ingredient.ts";
import {
  NUTRITION_LIMITS,
  NUTRITION_SOURCE_MAX_LENGTH,
} from "../domain/ingredient-nutrition.ts";
import { MEAL_RATINGS, RATEABLE_SLOTS } from "../domain/meal-rating.ts";
import { PLAN_ITEM_KINDS, PLAN_STATUSES } from "../domain/plan.ts";
import {
  RATING_REMINDER_DEFAULTS,
  RATING_REMINDER_RANGES,
} from "../domain/rating-reminder.ts";
import { MAIN_PROTEINS, RECIPE_MEALS, SLOTS } from "../domain/recipe.ts";
import type { RecipeDraft } from "../domain/recipe-draft.ts";
import { RECIPE_STEPS_MAX_LENGTH } from "../domain/recipe-input.ts";
import { CHEAT_SLOTS, WEEKDAYS } from "../domain/settings.ts";
import { DISLIKED_NOT_EXCLUDED_REASONS } from "../domain/sunday-draft.ts";

/** `컬럼 in ('a', 'b', ...)` 조건을 만든다. 값은 domain/의 고정 목록이고 사용자 입력이 아니다. */
function isOneOf(column: AnyPgColumn, values: readonly string[]): SQL {
  const list = values.map((value) => `'${value}'`).join(", ");
  return sql`${column} in (${sql.raw(list)})`;
}

/**
 * 사용자별 데이터의 주인 칸 (v3, docs/v3-auth-design.md 2장). 사용자 줄을 지우면 그 사람의 줄이 함께 지워진다.
 * 마이그레이션 A(B3-06)에서 빈칸 허용으로 더했고, B(B3-07)가 심바 계정으로 채웠고, C(B3-08, 0022)와 0021에서 빈칸 금지가 됐다.
 */
function ownerColumn() {
  return text("user_id")
    .notNull()
    .references(() => authUsers.id, {
      onDelete: "cascade",
    });
}

export const recipes = pgTable(
  "recipes",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    // 누구의 것 (v3). A(B3-06)에서 빈칸 허용으로 더하고 B가 채운 뒤 C(B3-08, 0022)에서 not null.
    userId: ownerColumn(),
    name: text("name").notNull(),
    // 쓰일 끼니 (v3 B3-23): 점심만 / 저녁만 / 점심·저녁 둘 다 / 간식. 옛 slot 칸(끼니 하나)을 대신한다 (0028~0030).
    meal: text("meal", { enum: RECIPE_MEALS }).notNull(),
    // 옛 끼니 하나 (v1·v2). 0030부터 읽지도 쓰지도 않는다: 옮기기 전 레시피에는 옛 값이 남아 있고 새 레시피는 비어 있다.
    // 칸을 지우는 문(DROP COLUMN)은 db/ci 검토 목록(심바 허락)이 필요해 따로 한다 (B3-23 보고).
    legacySlot: text("slot", { enum: SLOTS }),
    // 간식은 주 단백질이 없다(null). 점심과 저녁은 반드시 있다.
    mainProtein: text("main_protein", { enum: MAIN_PROTEINS }),
    kcal: integer("kcal").notNull(),
    proteinG: integer("protein_g").notNull(),
    // v2 A4 탄수화물·지방 (B2-10). 모르면 null("값 없음")이다. 0과 다르다. 식단 생성·판정에는 쓰지 않는다 (v2 Q10).
    carbG: integer("carb_g"),
    fatG: integer("fat_g"),
    // 탄수·지방이 추정치인가 (B2-11, 2026-11-29 심바 결정). 시드 19개는 PO2-01 추정치라 true로 들어가고,
    // 앱에서 값을 고치면 false가 된다. 앱은 true면 "추정" 표시를 붙인다.
    carbFatEstimated: boolean("carb_fat_estimated").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    // 숨긴(휴지통에 넣은) 시각 (v3 B3-21). null이면 숨기지 않았다. 숨긴 레시피는 목록·새로 고르기에서 빠지고 저장된 식단에는 남는다.
    // 활성 여부(is_active)와 따로 둔다: 되살리면 숨기기 전의 활성·비활성 그대로다 (B3-21 3번).
    hiddenAt: timestamp("hidden_at", { withTimezone: true }),
    // 두 끼 레시피 (v3 B3-25): 한 번 만들어 두 끼 먹는다. 재료·분량·영양 값은 두 끼 몫으로 저장하고, 하루 합계·판정에는 반을 쓴다
    // (domain/recipe.ts perMealValue). 점심·저녁 레시피에만 켤 수 있다 (recipes_two_meals_not_snack_check).
    twoMeals: boolean("two_meals").notNull().default(false),
    // 만드는 법 (B-5, 조리 순서·메모). 없으면 null. 식단 생성·판정에는 쓰지 않는다. 대화의 "만드는 법" 질문이 읽는다.
    steps: text("steps"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("recipes_meal_check", isOneOf(table.meal, RECIPE_MEALS)),
    check(
      "recipes_steps_length_check",
      sql`char_length(${table.steps}) between 1 and ${sql.raw(String(RECIPE_STEPS_MAX_LENGTH))}`,
    ),
    check(
      "recipes_main_protein_check",
      isOneOf(table.mainProtein, MAIN_PROTEINS),
    ),
    check(
      "recipes_main_protein_by_meal_check",
      sql`(${table.meal} = 'snack') = (${table.mainProtein} is null)`,
    ),
    check("recipes_kcal_check", sql`${table.kcal} > 0`),
    check("recipes_protein_g_check", sql`${table.proteinG} >= 0`),
    check("recipes_carb_g_check", sql`${table.carbG} >= 0`),
    check("recipes_fat_g_check", sql`${table.fatG} >= 0`),
    check(
      "recipes_two_meals_not_snack_check",
      sql`not (${table.meal} = 'snack' and ${table.twoMeals})`,
    ),
  ],
).enableRLS();

export const ingredients = pgTable(
  "ingredients",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    // 누구의 것 (v3). A(B3-06)에서 빈칸 허용으로 더하고 B가 채운 뒤 C(B3-08, 0022)에서 not null.
    userId: ownerColumn(),
    name: text("name").notNull(),
    category: text("category", { enum: INGREDIENT_CATEGORIES }).notNull(),
    // 단위가 null이면 "분량을 정하지 않는 품목"이다 (김치, 다진마늘, 고추장, 올리브유, 소금·후추).
    unit: text("unit", { enum: INGREDIENT_UNITS }),
    isStaple: boolean("is_staple").notNull().default(false),
    // 기본 품목 (v3 B3-29, Q-T3-4 B): 시드의 분량 없는 재료 5개(김치, 다진마늘, 고추장, 올리브유, 소금·후추)만 true다.
    // 늘 상시 재고이고 뺄 수 없다 (v1 N5). 사용자가 만든 분량 없는 재료는 false라 상시 재고에서 뺄 수 있다.
    isFixedStaple: boolean("is_fixed_staple").notNull().default(false),
    coupangQuery: text("coupang_query").notNull(),
    // 살 수 있는 묶음 크기 목록 (단위 기준). 계란 {10,15}, 두부 {1}, 현미밥 {1}.
    // null이면 필요량 그대로 산다. 올림 계산은 B-16.
    packSize: integer("pack_size").array(),
    // v2 1-D 재료 영양 (B2-26). 기준 분량(g 재료 100 g, 그 밖 1단위)당 값. 네 값은 다 있거나 다 없다.
    // 단위가 없는 재료는 갖지 않는다. 식단 생성·장보기에는 쓰지 않는다 (domain/ingredient-nutrition.ts).
    nutritionKcal: numeric("nutrition_kcal", {
      precision: 8,
      scale: 2,
      mode: "number",
    }),
    nutritionProteinG: numeric("nutrition_protein_g", {
      precision: 8,
      scale: 2,
      mode: "number",
    }),
    nutritionCarbG: numeric("nutrition_carb_g", {
      precision: 8,
      scale: 2,
      mode: "number",
    }),
    nutritionFatG: numeric("nutrition_fat_g", {
      precision: 8,
      scale: 2,
      mode: "number",
    }),
    // 영양 값의 출처 글 (예: 식약처 표준데이터 항목과 날짜, "직접 입력"). 값이 없으면 보통 비어 있다.
    nutritionSource: text("nutrition_source"),
  },
  (table) => [
    // 재료 이름은 사람마다 고유하다 (C, B3-08). 다른 사람은 같은 이름("양파")을 따로 가진다
    unique("ingredients_user_name_unique").on(table.userId, table.name),
    check(
      "ingredients_category_check",
      isOneOf(table.category, INGREDIENT_CATEGORIES),
    ),
    check("ingredients_unit_check", isOneOf(table.unit, INGREDIENT_UNITS)),
    // 기본 품목은 분량을 정하지 않고 늘 상시 재고다 (N5). 사용자가 만든 분량 없는 재료는 상시 재고에서 뺄 수 있다
    // (v3 B3-29, Q-T3-4 B: 빼면 장보기에 분량 없는 살 것 줄로 나온다, B3-34).
    check(
      "ingredients_fixed_staple_check",
      sql`not ${table.isFixedStaple} or (${table.unit} is null and ${table.isStaple})`,
    ),
    check(
      "ingredients_pack_size_check",
      sql`${table.packSize} is null or (${table.unit} is not null and cardinality(${table.packSize}) > 0)`,
    ),
    // 영양 네 값은 다 있거나 다 없다
    check(
      "ingredients_nutrition_all_or_none_check",
      sql`(${table.nutritionKcal} is null) = (${table.nutritionProteinG} is null) and (${table.nutritionKcal} is null) = (${table.nutritionCarbG} is null) and (${table.nutritionKcal} is null) = (${table.nutritionFatG} is null)`,
    ),
    check(
      "ingredients_nutrition_unit_check",
      sql`${table.unit} is not null or ${table.nutritionKcal} is null`,
    ),
    check(
      "ingredients_nutrition_range_check",
      sql`${table.nutritionKcal} is null or (${table.nutritionKcal} between 0 and ${sql.raw(String(NUTRITION_LIMITS.kcal))} and ${table.nutritionProteinG} between 0 and ${sql.raw(String(NUTRITION_LIMITS.grams))} and ${table.nutritionCarbG} between 0 and ${sql.raw(String(NUTRITION_LIMITS.grams))} and ${table.nutritionFatG} between 0 and ${sql.raw(String(NUTRITION_LIMITS.grams))})`,
    ),
    check(
      "ingredients_nutrition_source_length_check",
      sql`char_length(${table.nutritionSource}) <= ${sql.raw(String(NUTRITION_SOURCE_MAX_LENGTH))}`,
    ),
  ],
).enableRLS();

export const recipeIngredients = pgTable(
  "recipe_ingredients",
  {
    recipeId: integer("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    ingredientId: integer("ingredient_id")
      .notNull()
      .references(() => ingredients.id, { onDelete: "restrict" }),
    // 재료의 단위로 센 분량. 두부 반 모는 0.5. 분량을 정하지 않는 품목은 null이다.
    // 단위가 있는 재료인데 null이면 "분량 빈 줄"이다 (v3 묶음 바 B3-68: 재료 단위를 바꾸면 그 재료의 줄 분량을 비운다, 430행).
    amount: numeric("amount", { precision: 8, scale: 2, mode: "number" }),
    // 단위를 바꾸기 전 분량과 단위 (B3-68 1번, ★15). 분량 빈 줄을 채울 때 참고로만 보인다. 둘 다 있거나 둘 다 없고,
    // 분량이 빈 줄에만 있다. 레시피를 저장하면(줄을 새로 쓴다) 없어진다.
    previousAmount: numeric("previous_amount", {
      precision: 8,
      scale: 2,
      mode: "number",
    }),
    previousUnit: text("previous_unit", { enum: INGREDIENT_UNITS }),
  },
  (table) => [
    primaryKey({
      name: "recipe_ingredients_pk",
      columns: [table.recipeId, table.ingredientId],
    }),
    check(
      "recipe_ingredients_amount_check",
      sql`${table.amount} is null or ${table.amount} > 0`,
    ),
    check(
      "recipe_ingredients_previous_check",
      sql`(${table.previousAmount} is null) = (${table.previousUnit} is null) and (${table.previousAmount} is null or (${table.amount} is null and ${table.previousAmount} > 0))`,
    ),
    check(
      "recipe_ingredients_previous_unit_check",
      isOneOf(table.previousUnit, INGREDIENT_UNITS),
    ),
  ],
).enableRLS();

export const weeklyPlans = pgTable(
  "weekly_plans",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    // 누구의 것 (v3). A(B3-06)에서 빈칸 허용으로 더하고 B가 채운 뒤 C(B3-08, 0022)에서 not null.
    userId: ownerColumn(),
    // 그 주의 월요일. 코드에서는 YYYY-MM-DD 문자열로만 다룬다.
    weekStart: date("week_start", { mode: "string" }).notNull(),
    status: text("status", { enum: PLAN_STATUSES }).notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // v2 일요일 초안이 싫어하는 재료를 빼지 못하고 만들어진 이유 (B2-15 9·10번). 손으로 새로 짜면 비운다. null이면 알릴 것 없음.
    dislikedNotExcluded: text("disliked_not_excluded", {
      enum: DISLIKED_NOT_EXCLUDED_REASONS,
    }),
  },
  (table) => [
    // 주 하나에 식단 하나는 사용자마다다 (v3 B3-09, 0020). 두 사람이 같은 월요일에 각자 식단을 가진다.
    unique("weekly_plans_user_week_start_unique").on(
      table.userId,
      table.weekStart,
    ),
    check("weekly_plans_status_check", isOneOf(table.status, PLAN_STATUSES)),
    check(
      "weekly_plans_disliked_not_excluded_check",
      isOneOf(table.dislikedNotExcluded, DISLIKED_NOT_EXCLUDED_REASONS),
    ),
    // isodow는 월요일이 1, 일요일이 7이다.
    check(
      "weekly_plans_week_start_is_monday_check",
      sql`extract(isodow from ${table.weekStart}) = 1`,
    ),
  ],
).enableRLS();

export const planItems = pgTable(
  "plan_items",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    planId: integer("plan_id")
      .notNull()
      .references(() => weeklyPlans.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    slot: text("slot", { enum: SLOTS }).notNull(),
    // 레시피는 지우지 않고 비활성화만 한다 (B-18). 식단에 쓰인 레시피를 지우려 하면 DB가 막는다.
    recipeId: integer("recipe_id").references(() => recipes.id, {
      onDelete: "restrict",
    }),
    kind: text("kind", { enum: PLAN_ITEM_KINDS }).notNull(),
    // 남은 끼니 칸이면 그 처음 끼니 (v3 B3-26): 같은 식단의 날짜·끼니. 둘 다 있거나 둘 다 없다. 레시피 칸에만.
    // 처음 끼니 칸이 바뀌면(교체·외식·새로 짜기) data/가 이 칸을 다시 채운다 (FK가 아니라 앱이 지킨다: 칸은 통째로 다시 쓰인다).
    leftoverOfDate: date("leftover_of_date", { mode: "string" }),
    leftoverOfSlot: text("leftover_of_slot", { enum: SLOTS }),
  },
  (table) => [
    // 한 식단의 같은 날 같은 끼니는 한 칸뿐이다.
    unique("plan_items_plan_date_slot_unique").on(
      table.planId,
      table.date,
      table.slot,
    ),
    check("plan_items_slot_check", isOneOf(table.slot, SLOTS)),
    check("plan_items_kind_check", isOneOf(table.kind, PLAN_ITEM_KINDS)),
    check(
      "plan_items_leftover_of_check",
      sql`(${table.leftoverOfDate} is null) = (${table.leftoverOfSlot} is null) and (${table.leftoverOfDate} is null or ${table.kind} = 'recipe')`,
    ),
    check(
      "plan_items_leftover_of_slot_check",
      isOneOf(table.leftoverOfSlot, ["lunch", "dinner"]),
    ),
    // kind가 recipe면 recipe_id가 있어야 하고, cheat/eat_out/skip이면 비어 있어야 한다.
    check(
      "plan_items_recipe_by_kind_check",
      sql`(${table.kind} = 'recipe') = (${table.recipeId} is not null)`,
    ),
  ],
).enableRLS();

export const shoppingChecks = pgTable(
  "shopping_checks",
  {
    planId: integer("plan_id")
      .notNull()
      .references(() => weeklyPlans.id, { onDelete: "cascade" }),
    ingredientId: integer("ingredient_id")
      .notNull()
      .references(() => ingredients.id, { onDelete: "cascade" }),
    haveAtHome: boolean("have_at_home").notNull(),
  },
  (table) => [
    primaryKey({
      name: "shopping_checks_pk",
      columns: [table.planId, table.ingredientId],
    }),
  ],
).enableRLS();

/**
 * 레시피 추가의 Idempotency-Key (docs/api-v2.md 5.3). 앱이 같은 폼을 다시 보내도 레시피가 하나만 생기게 처음 만든 id를 기억한다.
 * 24시간 지난 줄은 다음 추가 때 지운다. 레시피는 지우지 않으므로 cascade는 테스트 정리에만 쓰인다.
 * 키는 사람마다다 (v3 B3-10 조회, B3-11 0021 기본 키 (user_id, key)): 다른 사람이 같은 키를 보내도 새 요청이다.
 */
export const recipeIdempotencyKeys = pgTable(
  "recipe_idempotency_keys",
  {
    key: text("key").notNull(),
    // 누구의 것 (v3 마이그레이션 A, B3-06). B가 채운 뒤 B3-11(0021)에서 기본 키에 넣었다.
    userId: ownerColumn(),
    recipeId: integer("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: "recipe_idempotency_keys_pk",
      columns: [table.userId, table.key],
    }),
  ],
).enableRLS();

/**
 * v2 재료별 쿠팡 상품 (B2-23, v2 Q20 B). 재료마다 하나. 앱 웹뷰(묶음 라 F3-51)에서 저장한다(쿠팡 PC 확장의 저장 길은 라-4 B3-53으로 없어짐).
 * url은 domain/coupang-product.ts의 normalizeCoupangProductUrl로 맞춘 모양이다. unit_amount는 그 재료의 단위로 적은
 * 상품 1개의 양이고, 단위가 없는 재료(김치 등)만 null이다 (재료 표를 봐야 하는 조건이라 data/가 지킨다).
 * product_name (묶음 라 B3-55, 마이그레이션 0044): 저장할 때 앱 웹뷰가 읽은 상품 이름(normalizeCoupangProductName 모양).
 * 이름 없이 저장한 줄(PC 확장, 0044 전의 줄)은 null이고 지어 채우지 않는다(A-1 — 앱이 처음 담을 때 기억한다).
 * v3: 주인 칸이 없다. 재료를 거쳐 그 재료의 주인 것이다 (설계 2장, data/coupang-products.ts).
 */
export const ingredientCoupangProducts = pgTable(
  "ingredient_coupang_products",
  {
    ingredientId: integer("ingredient_id")
      .primaryKey()
      .references(() => ingredients.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    unitAmount: numeric("unit_amount", {
      precision: 7,
      scale: 2,
      mode: "number",
    }),
    productName: text("product_name"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "ingredient_coupang_products_product_name_check",
      sql`${table.productName} is null or char_length(${table.productName}) between 1 and ${sql.raw(String(COUPANG_PRODUCT_NAME_MAX_LENGTH))}`,
    ),
    check(
      "ingredient_coupang_products_url_check",
      sql`${table.url} like 'https://www.coupang.com/vp/products/%' and char_length(${table.url}) <= ${sql.raw(String(COUPANG_PRODUCT_URL_MAX_LENGTH))}`,
    ),
    check(
      "ingredient_coupang_products_unit_amount_check",
      sql`${table.unitAmount} is null or ${table.unitAmount} > 0`,
    ),
  ],
).enableRLS();

export const settings = pgTable(
  "settings",
  {
    // 사람마다 한 줄이다 (v3 B3-11, 0021: 예전의 id = 1 한 줄 대신 user_id가 기본 키).
    userId: ownerColumn().primaryKey(),
    dailyKcal: integer("daily_kcal").notNull(),
    dailyProteinG: integer("daily_protein_g").notNull(),
    cheatWeekday: text("cheat_weekday", { enum: WEEKDAYS }).notNull(),
    cheatSlot: text("cheat_slot", { enum: CHEAT_SLOTS }).notNull(),
    // v2 D1 싫어하는 재료 (B2-12): 자유 문장 한 칸. 식단 생성에는 쓰지 않는다 (v2 Q21, Q32).
    // v1 설정 저장(saveSettings)은 이 칸을 건드리지 않는다. 비어 있을 수 있다.
    dislikedIngredients: text("disliked_ingredients").notNull().default(""),
    // v2 A4 하루 탄수화물·지방 기준 (B2-10, v2 Q40). 기본값은 SPEC 2장 150 g / 50 g. 보여 주기만 한다 (v2 Q10).
    dailyCarbG: integer("daily_carb_g").notNull().default(150),
    dailyFatG: integer("daily_fat_g").notNull().default(50),
    // v2 끼니 뒤 평가 요청 알림 (B2-35, v2 Q39 B). 한국 시간 "HH:MM", 30분 단위. 꺼도 시각은 남는다.
    // 알림은 앱이 로컬로 예약한다. 처음 값은 가정(점심 14:00, 저녁 21:00, 192행).
    lunchRatingReminderEnabled: boolean("lunch_rating_reminder_enabled")
      .notNull()
      .default(RATING_REMINDER_DEFAULTS.lunch.enabled),
    lunchRatingReminderTime: text("lunch_rating_reminder_time")
      .notNull()
      .default(RATING_REMINDER_DEFAULTS.lunch.time),
    dinnerRatingReminderEnabled: boolean("dinner_rating_reminder_enabled")
      .notNull()
      .default(RATING_REMINDER_DEFAULTS.dinner.enabled),
    dinnerRatingReminderTime: text("dinner_rating_reminder_time")
      .notNull()
      .default(RATING_REMINDER_DEFAULTS.dinner.time),
  },
  (table) => [
    check(
      "settings_disliked_ingredients_length_check",
      sql`char_length(${table.dislikedIngredients}) <= ${sql.raw(String(DISLIKED_INGREDIENTS_MAX_LENGTH))}`,
    ),
    check("settings_daily_kcal_check", sql`${table.dailyKcal} > 0`),
    check("settings_daily_protein_g_check", sql`${table.dailyProteinG} > 0`),
    check("settings_daily_carb_g_check", sql`${table.dailyCarbG} > 0`),
    check("settings_daily_fat_g_check", sql`${table.dailyFatG} > 0`),
    check(
      "settings_cheat_weekday_check",
      isOneOf(table.cheatWeekday, WEEKDAYS),
    ),
    check("settings_cheat_slot_check", isOneOf(table.cheatSlot, CHEAT_SLOTS)),
    // 30분 단위의 "HH:MM"이고 그 끼니의 범위 안 (domain/rating-reminder.ts). "HH:MM"은 글자 비교가 시각 순서와 같다.
    check(
      "settings_lunch_rating_reminder_time_check",
      sql`${table.lunchRatingReminderTime} ~ '^[0-2][0-9]:(00|30)$' and ${table.lunchRatingReminderTime} between ${sql.raw(`'${RATING_REMINDER_RANGES.lunch.from}'`)} and ${sql.raw(`'${RATING_REMINDER_RANGES.lunch.to}'`)}`,
    ),
    check(
      "settings_dinner_rating_reminder_time_check",
      sql`${table.dinnerRatingReminderTime} ~ '^[0-2][0-9]:(00|30)$' and ${table.dinnerRatingReminderTime} between ${sql.raw(`'${RATING_REMINDER_RANGES.dinner.from}'`)} and ${sql.raw(`'${RATING_REMINDER_RANGES.dinner.to}'`)}`,
    ),
  ],
).enableRLS();

/**
 * v2 A3 먹은 뒤 평가 (B2-13). 한 식단의 한 칸(날짜·끼니)에 평가 하나다. 다시 평가하면 바뀐다 (v2 Q38).
 * recipe_id는 평가할 때 그 칸에 있던 레시피다. 칸의 레시피가 바뀌면 그 평가는 보이지 않고 세지 않는다 (domain/meal-rating.ts).
 * 식단을 지우면 함께 지워진다. 레시피는 지우지 않고 비활성화만 하므로 평가가 남는다 (B2-13 5번).
 */
export const mealRatings = pgTable(
  "meal_ratings",
  {
    planId: integer("plan_id")
      .notNull()
      .references(() => weeklyPlans.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    slot: text("slot", { enum: RATEABLE_SLOTS }).notNull(),
    recipeId: integer("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "restrict" }),
    rating: text("rating", { enum: MEAL_RATINGS }).notNull(),
    ratedAt: timestamp("rated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: "meal_ratings_pk",
      columns: [table.planId, table.date, table.slot],
    }),
    // 간식은 평가하지 않는다 (v2 Q37)
    check("meal_ratings_slot_check", isOneOf(table.slot, RATEABLE_SLOTS)),
    check("meal_ratings_rating_check", isOneOf(table.rating, MEAL_RATINGS)),
  ],
).enableRLS();

/** 기억해 둔 일정의 종류와 반영하지 못한 이유 (domain/remembered-meal.ts와 같은 값). */
const REMEMBERED_MEAL_KINDS = ["eat_out", "skip"] as const;
const REMEMBERED_UNAPPLIED_REASONS = ["cheat_cell"] as const;

/**
 * v2 4-B 기억해 둔 일정 (B2-31, v2 Q30 B). 다음 주 식단이 없을 때 말한 외식·스킵을 그 주 식단을 처음 만들 때까지 둔다.
 * 끼니(날짜·끼니)마다 하나다. 식단을 만들며 반영하면 지우고, 반영하지 못한 것은 unapplied_reason을 달아 남긴다 (B2-32).
 * week_start는 date가 속한 주의 월요일이다 (주 단위로 읽고 지우기 위해 같이 둔다).
 */
export const rememberedMeals = pgTable(
  "remembered_meals",
  {
    date: date("date", { mode: "string" }).notNull(),
    slot: text("slot", { enum: SLOTS }).notNull(),
    // 누구의 것 (v3 마이그레이션 A, B3-06). B가 채운 뒤 B3-11(0021)에서 기본 키에 넣었다.
    userId: ownerColumn(),
    weekStart: date("week_start", { mode: "string" }).notNull(),
    kind: text("kind", { enum: REMEMBERED_MEAL_KINDS }).notNull(),
    unappliedReason: text("unapplied_reason", {
      enum: REMEMBERED_UNAPPLIED_REASONS,
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: "remembered_meals_pk",
      columns: [table.userId, table.date, table.slot],
    }),
    check("remembered_meals_slot_check", isOneOf(table.slot, SLOTS)),
    check(
      "remembered_meals_kind_check",
      isOneOf(table.kind, REMEMBERED_MEAL_KINDS),
    ),
    check(
      "remembered_meals_unapplied_reason_check",
      isOneOf(table.unappliedReason, REMEMBERED_UNAPPLIED_REASONS),
    ),
  ],
).enableRLS();

/*
 * v3 계정 (B3-01, docs/v3-auth-design.md). 로그인 라이브러리 Better Auth 1.7의 표 넷과 요청 한도 표.
 * 칸 이름·형식은 라이브러리가 기대하는 모양 그대로다 (getAuthTables로 확인, id는 라이브러리가 만드는 글자).
 * 앱 쪽 칸(신청·승인 상태 등)은 user 표에 더한 칸이고 라이브러리 입력으로는 바꿀 수 없다 (input: false, data/auth.ts).
 * Data API로는 아무도 못 읽게 RLS를 켠다 (서버는 소유자로 붙는다, 설계 1.7).
 */
export const authUsers = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // admin 플러그인 (설계 1.3)
    role: text("role"),
    banned: boolean("banned").default(false),
    banReason: text("ban_reason"),
    banExpires: timestamp("ban_expires", { withTimezone: true }),
    // 앱 칸 (설계 1.2): 신청서 전 → 승인 대기 → 승인됨
    status: text("status", { enum: ["incomplete", "pending", "approved"] })
      .notNull()
      .default("incomplete"),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    aiEnabled: boolean("ai_enabled").notNull().default(false),
    autoCartEnabled: boolean("auto_cart_enabled").notNull().default(false),
    mustChangePassword: boolean("must_change_password")
      .notNull()
      .default(false),
    tempPasswordExpiresAt: timestamp("temp_password_expires_at", {
      withTimezone: true,
    }),
    // 신청서 (B3-03 1번): 만 14세 이상 확인 시각, 동의한 가입 문구 버전과 그 시각. 신청 때 한 번 정해진다.
    age14ConfirmedAt: timestamp("age14_confirmed_at", { withTimezone: true }),
    termsAgreedVersion: text("terms_agreed_version"),
    termsAgreedAt: timestamp("terms_agreed_at", { withTimezone: true }),
  },
  (table) => [
    check(
      "user_status_check",
      sql`${table.status} in ('incomplete', 'pending', 'approved')`,
    ),
    // 신청서를 낸 사람(대기·승인)은 이름 말고도 신청 시각, 만 14세 확인, 가입 동의가 반드시 있다
    check(
      "user_application_check",
      sql`${table.status} = 'incomplete' or (${table.appliedAt} is not null and ${table.age14ConfirmedAt} is not null and ${table.termsAgreedVersion} is not null and ${table.termsAgreedAt} is not null)`,
    ),
  ],
).enableRLS();

export const authSessions = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    impersonatedBy: text("impersonated_by"),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
).enableRLS();

export const authAccounts = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    // 이메일+비밀번호 계정(provider_id = 'credential')의 해시. 원문은 없다
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("account_user_id_idx").on(table.userId)],
).enableRLS();

export const authVerifications = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
).enableRLS();

/** 로그인·신청 요청 한도 (B3-16). 함수 여러 대에 걸쳐 세도록 DB에 둔다 (설계 3.2). */
export const authRateLimits = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
}).enableRLS();

/**
 * 동의 기록 (v3 B3-13·14 AI 첫 사용, B3-40 몸 정보 ①·②, docs/v3-auth-design.md 2장·7.1, docs/api-v3.md 8.2).
 * 동의할 때마다 한 줄, 거두면 그 줄에 시각을 적는다(이력). 다시 동의하면 줄을 더하고 옛 줄은 지우지 않는다.
 * - kind: ai(AI 첫 사용), body_storage(① 몸 정보 저장), body_ai(② 몸 정보 AI 전송), auto_cart(쿠팡 위험 안내, 묶음 라 B3-50).
 *   값 목록은 domain/body-consent.ts.
 * - version: 앱이 보낸(보여 준) 문구 버전. 받는 버전 목록은 domain/ai-consent.ts,
 *   domain/body-consent-versions.ts, domain/auto-cart-consent-versions.ts.
 * - 지금 유효한 동의 = 거두지 않은 줄 가운데 버전이 받는 목록 안에 있는 것 (data/ai-consent.ts, data/body-consent.ts, data/auto-cart.ts).
 *   auto_cart는 거두는 주소가 없다(api-v3 10.4). 자동 담기를 끄고 다시 켜도 줄은 그대로다.
 * - 가입 동의는 user 칸에 둔다(설계 1.2 B3-03).
 * - ①을 거둬도 동의 이력은 지우지 않는다(동의를 받았다는 증거). 계정을 지우면 함께 지워진다.
 */
export const consentRecords = pgTable(
  "consent_records",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: CONSENT_KINDS }).notNull(),
    version: text("version").notNull(),
    agreedAt: timestamp("agreed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
  },
  (table) => [
    index("consent_records_user_id_idx").on(table.userId, table.kind),
    check("consent_records_kind_check", isOneOf(table.kind, CONSENT_KINDS)),
  ],
).enableRLS();

/**
 * 몸 정보 (v3 묶음 나 B3-40, docs/api-v3.md 8.1, v3-plan 2.5 ⑥). 사람마다 한 줄이다.
 * - ① 몸 정보 저장 동의가 있을 때만 저장한다. ①을 거두면 이 줄과 몸무게 기록을 지운다 (data/body-consent.ts).
 * - 넣은 기초대사량(bmr_*)이 없으면 계산용 성별·키가 있어야 한다. 키의 출처(height_source)는 건강 앱에서 채운 키를 그대로 저장했는지다(331행).
 * - 목표는 정한 날 목표 몸무게·목표 날짜로 고정한다(Q-T3-6 A). 유지면 양·기간·목표 몸무게·목표 날짜가 없다.
 * - bmr_weight_kg: 기초대사량을 넣거나 고친 날의 지금 몸무게 (2.5 ⑤ 다시 재기 권함).
 * - 칸마다의 범위·소수 검사는 저장 함수(B3-41)가 한다. 여기에는 값 목록과 칸끼리의 짝만 둔다.
 * - 계정 삭제는 외래 키(cascade)로 함께 지워진다.
 */
export const bodyProfiles = pgTable(
  "body_profiles",
  {
    userId: ownerColumn().primaryKey(),
    birthYear: integer("birth_year").notNull(),
    sex: text("sex", { enum: BODY_SEXES }),
    heightCm: numeric("height_cm", { precision: 4, scale: 1, mode: "number" }),
    heightSource: text("height_source", { enum: BODY_VALUE_SOURCES }),
    activity: text("activity", { enum: BODY_ACTIVITIES }).notNull(),
    strengthTraining: boolean("strength_training").notNull(),
    goalKind: text("goal_kind", { enum: BODY_GOAL_KINDS }).notNull(),
    goalAmountKg: numeric("goal_amount_kg", {
      precision: 3,
      scale: 1,
      mode: "number",
    }),
    goalWeeks: integer("goal_weeks"),
    goalSetOn: date("goal_set_on", { mode: "string" }).notNull(),
    goalTargetWeightKg: numeric("goal_target_weight_kg", {
      precision: 4,
      scale: 1,
      mode: "number",
    }),
    goalTargetDate: date("goal_target_date", { mode: "string" }),
    bmrKcal: integer("bmr_kcal"),
    bmrMeasuredOn: date("bmr_measured_on", { mode: "string" }),
    bmrWeightKg: numeric("bmr_weight_kg", {
      precision: 4,
      scale: 1,
      mode: "number",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("body_profiles_sex_check", isOneOf(table.sex, BODY_SEXES)),
    check(
      "body_profiles_height_source_check",
      isOneOf(table.heightSource, BODY_VALUE_SOURCES),
    ),
    check(
      "body_profiles_activity_check",
      isOneOf(table.activity, BODY_ACTIVITIES),
    ),
    check(
      "body_profiles_goal_kind_check",
      isOneOf(table.goalKind, BODY_GOAL_KINDS),
    ),
    // 키가 있으면 출처도 있다
    check(
      "body_profiles_height_source_pair_check",
      sql`(${table.heightCm} is null) = (${table.heightSource} is null)`,
    ),
    // 넣은 기초대사량은 값·잰 날·그날 몸무게가 함께 있거나 함께 없다
    check(
      "body_profiles_bmr_check",
      sql`(${table.bmrKcal} is null) = (${table.bmrMeasuredOn} is null) and (${table.bmrKcal} is null) = (${table.bmrWeightKg} is null)`,
    ),
    // 넣은 기초대사량이 없으면 계산용 성별·키가 있어야 한다 (2.5 ⑥)
    check(
      "body_profiles_bmr_or_formula_check",
      sql`${table.bmrKcal} is not null or (${table.sex} is not null and ${table.heightCm} is not null)`,
    ),
    // 유지면 양·기간·목표 몸무게·목표 날짜가 없고, 감량·증량이면 모두 있다
    check(
      "body_profiles_goal_check",
      sql`(${table.goalKind} = 'maintain') = (${table.goalAmountKg} is null)
        and (${table.goalKind} = 'maintain') = (${table.goalWeeks} is null)
        and (${table.goalKind} = 'maintain') = (${table.goalTargetWeightKg} is null)
        and (${table.goalKind} = 'maintain') = (${table.goalTargetDate} is null)`,
    ),
  ],
).enableRLS();

/**
 * 몸무게 기록 (v3 묶음 나 B3-40, docs/api-v3.md 8.1). 사람·날짜마다 한 줄이다.
 * - source: 직접(화면·대화) 또는 건강 앱. 같은 날 직접 넣은 값이 있으면 그것이 이긴다(8장 N1 ③, B3-41·46).
 * - 직접 줄은 몸무게가 꼭 있다. 건강 앱 줄은 몸무게나 체지방률 중 하나 이상. 골격근량은 직접만, 체지방률은 건강 앱만 넣는다(저장 함수).
 * - ① 몸 정보 저장 동의를 거두면 그 사람의 줄을 모두 지운다. 계정 삭제는 외래 키(cascade)로 함께 지워진다.
 */
export const weightRecords = pgTable(
  "weight_records",
  {
    userId: ownerColumn(),
    date: date("date", { mode: "string" }).notNull(),
    weightKg: numeric("weight_kg", { precision: 4, scale: 1, mode: "number" }),
    skeletalMuscleKg: numeric("skeletal_muscle_kg", {
      precision: 4,
      scale: 1,
      mode: "number",
    }),
    bodyFatPct: numeric("body_fat_pct", {
      precision: 3,
      scale: 1,
      mode: "number",
    }),
    source: text("source", { enum: BODY_VALUE_SOURCES }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: "weight_records_pk",
      columns: [table.userId, table.date],
    }),
    check(
      "weight_records_source_check",
      isOneOf(table.source, BODY_VALUE_SOURCES),
    ),
    check(
      "weight_records_values_check",
      sql`(${table.source} = 'manual' and ${table.weightKg} is not null)
        or (${table.source} = 'health' and (${table.weightKg} is not null or ${table.bodyFatPct} is not null))`,
    ),
  ],
).enableRLS();

/**
 * 지운 날 표시 (v3 묶음 바 B3-65, C-18, docs/api-v3.md 8.15). 사용자가 몸무게 기록 한 날을 지우면 그 날짜를 남긴다.
 * - 그 날의 건강 앱 값은 다시 저장하지 않는다(저절로 읽기·다른 아이폰 첫 연결 365일·기간 넓히기 모두).
 * - 그 날에 직접 넣으면(화면·몸 정보 저장·대화) 표시를 지운다(★ 팀 기본값 3).
 * - ① 거두기 때 모두 지우고, 계정 삭제는 외래 키(cascade)로 함께 지워진다. 몸무게 값은 남기지 않는다(날짜와 지운 시각만).
 */
export const deletedWeightDates = pgTable(
  "deleted_weight_dates",
  {
    userId: ownerColumn(),
    date: date("date", { mode: "string" }).notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: "deleted_weight_dates_pk",
      columns: [table.userId, table.date],
    }),
  ],
).enableRLS();

/**
 * AI 호출 기록 (v3 B3-14, docs/v3-auth-design.md 2장). Claude 호출 하나에 한 줄: 누가, 언제, 어느 길(대화·초안·일요일 판정),
 * 토큰 수와 대략 금액(그때의 가격표, domain/ai-usage.ts). 월 합계는 질의로 낸다. 보낸 문장·받은 내용은 남기지 않는다.
 */
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    calledAt: timestamp("called_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    kind: text("kind", { enum: AI_USAGE_KINDS }).notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull(),
    outputTokens: integer("output_tokens").notNull(),
    cacheWriteTokens: integer("cache_write_tokens").notNull().default(0),
    cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
    approxUsd: numeric("approx_usd", {
      precision: 12,
      scale: 6,
      mode: "number",
    }).notNull(),
  },
  (table) => [
    index("ai_usage_user_id_called_at_idx").on(table.userId, table.calledAt),
    index("ai_usage_called_at_idx").on(table.calledAt),
    check("ai_usage_kind_check", isOneOf(table.kind, AI_USAGE_KINDS)),
  ],
).enableRLS();

/**
 * 대화 (v3 B-8, B3-37, docs/api-v3.md 8.1·8.3). 되묻기가 한 번이라도 나온 주고받기 하나. 한 문장 일은 줄이 없다.
 * - last_activity_at: 마지막으로 주고받은 때(턴이 저장되거나 적용한 때). 90일 정리는 이 값으로 센다 (data/conversations.ts).
 * - turn_count: done 턴 수 (0~10). state가 open이 아니면 끝난 대화이고 ended_at이 있다.
 * - 계정 삭제는 외래 키(cascade)로 함께 지워진다. 턴은 대화를 거쳐 함께 지워진다.
 */
export const conversations = pgTable(
  "conversations",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    userId: ownerColumn(),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastActivityAt: timestamp("last_activity_at", {
      withTimezone: true,
    }).notNull(),
    turnCount: integer("turn_count").notNull().default(0),
    state: text("state", { enum: CONVERSATION_STATES })
      .notNull()
      .default("open"),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (table) => [
    index("conversations_user_id_last_activity_idx").on(
      table.userId,
      table.lastActivityAt.desc(),
    ),
    index("conversations_last_activity_idx").on(table.lastActivityAt),
    check(
      "conversations_state_check",
      isOneOf(table.state, CONVERSATION_STATES),
    ),
    check(
      "conversations_turn_count_check",
      sql`${table.turnCount} between 0 and ${sql.raw(String(CONVERSATION_MAX_TURNS))}`,
    ),
    check(
      "conversations_ended_check",
      sql`(${table.state} = 'open') = (${table.endedAt} is null)`,
    ),
  ],
).enableRLS();

/**
 * 대화의 턴 (v3 B3-37, docs/api-v3.md 8.1·8.4). 주인 칸이 없다: 대화를 거쳐 그 대화의 주인 것이다 (식단의 plan_items와 같은 규칙).
 * - done 줄만 턴이다. pending은 AI 응답을 기다리는 줄이다(같은 말을 다시 보냈을 때 AI를 두 번 부르지 않게, B3-38).
 * - reply_lines: 그 턴에 보인 할 일 목록 줄과 사유. applied_lines: 확인 뒤 적용한 줄. 도구 원문·문맥은 남기지 않는다.
 * - reply_recipe_draft: 레시피 초안 턴의 초안 (B3-38, 다시 보내기에 그대로 돌려줄 응답).
 */
export const conversationTurns = pgTable(
  "conversation_turns",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    conversationId: integer("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    turnNo: integer("turn_no").notNull(),
    userText: text("user_text").notNull(),
    replyKind: text("reply_kind", { enum: CONVERSATION_REPLY_KINDS }),
    replyText: text("reply_text"),
    replyLines: jsonb("reply_lines").$type<ConversationReplyLines>(),
    // 레시피 초안 턴의 초안. 같은 키로 다시 보냈을 때 그대로 돌려주려고 둔다 (B3-38, api-v3 8.4). 기록 화면에는 내보내지 않는다
    replyRecipeDraft: jsonb("reply_recipe_draft").$type<RecipeDraft>(),
    appliedLines: jsonb("applied_lines").$type<readonly ApplyLine[]>(),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    idempotencyKey: text("idempotency_key"),
    status: text("status", { enum: CONVERSATION_TURN_STATUSES }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    unique("conversation_turns_turn_no_unique").on(
      table.conversationId,
      table.turnNo,
    ),
    unique("conversation_turns_idempotency_key_unique").on(
      table.conversationId,
      table.idempotencyKey,
    ),
    check(
      "conversation_turns_turn_no_check",
      sql`${table.turnNo} between 1 and ${sql.raw(String(CONVERSATION_MAX_TURNS))}`,
    ),
    check(
      "conversation_turns_status_check",
      isOneOf(table.status, CONVERSATION_TURN_STATUSES),
    ),
    check(
      "conversation_turns_reply_kind_check",
      isOneOf(table.replyKind, CONVERSATION_REPLY_KINDS),
    ),
    // done 줄은 응답 종류와 응답 시각이 있다. pending 줄은 응답이 없다
    check(
      "conversation_turns_done_check",
      sql`(${table.status} = 'done') = (${table.replyKind} is not null and ${table.completedAt} is not null)`,
    ),
    check(
      "conversation_turns_applied_check",
      sql`(${table.appliedLines} is null) = (${table.appliedAt} is null)`,
    ),
  ],
).enableRLS();

/**
 * 말로 시키기 기록 (v3 묶음 바 바-9, B3-75가 표를 만들고 B3-76~78이 채우고 지운다, docs/api-v3.md 19장).
 * 대화 막대로 들어와 AI를 부르기 시작한 요청 하나에 한 줄. 기록 동의(consent_records kind assistant_log)가 유효한 사람만 남는다.
 * - 운영자가 AI 동작을 고치려고 읽는다. 앱 주소 가운데 이 표를 읽어 돌려주는 것은 없다(Q-V3-62 A).
 * - created_at(남긴 때)부터 90일이 지나면 매일 정리가 지운다(★20). 기록 동의를 끄면 그 사람의 줄을 모두 지운다(Q-V3-60 A).
 * - conversation_id는 대화를 가리키고 cascade다: 대화를 지우면(한 대화·모두·대화 90일 정리) 그 대화의 기록 줄도 지워진다.
 * - user_text(내 문장)만 원문이다. 다른 jsonb 칸의 몸 정보 값은 "[가림]"이다(19.2). 문맥 원문·링크 본문은 없다.
 * - 계정 삭제는 외래 키(cascade)로 함께 지워진다.
 */
export const assistantLogs = pgTable(
  "assistant_logs",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    userId: ownerColumn(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    path: text("path", { enum: ASSISTANT_LOG_PATHS }).notNull(),
    entry: text("entry", { enum: ASSISTANT_LOG_ENTRIES }).notNull(),
    conversationId: integer("conversation_id").references(
      () => conversations.id,
      { onDelete: "cascade" },
    ),
    turnNo: integer("turn_no"),
    idempotencyKey: text("idempotency_key"),
    userText: text("user_text").notNull(),
    // 19.1 표의 모양. 칸 타입은 남기는 코드(B3-76)가 domain/assistant-log.ts에 둔다
    context: jsonb("context").notNull(),
    steps: jsonb("steps").notNull().default([]),
    draft: jsonb("draft"),
    reply: jsonb("reply"),
    answerCheck: jsonb("answer_check"),
    failure: text("failure", { enum: ASSISTANT_LOG_FAILURES }),
    failureDetail: text("failure_detail"),
    durationMs: integer("duration_ms").notNull(),
    aiCalls: integer("ai_calls").notNull().default(0),
    aiUsageIds: integer("ai_usage_ids").array().notNull().default([]),
    promptRef: jsonb("prompt_ref").notNull(),
    applyState: text("apply_state", { enum: ASSISTANT_LOG_APPLY_STATES }),
    applyResult: jsonb("apply_result"),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
  },
  (table) => [
    index("assistant_logs_user_id_created_at_idx").on(
      table.userId,
      table.createdAt,
    ),
    index("assistant_logs_created_at_idx").on(table.createdAt),
    index("assistant_logs_conversation_id_idx").on(table.conversationId),
    index("assistant_logs_user_id_idempotency_key_idx").on(
      table.userId,
      table.idempotencyKey,
    ),
    check(
      "assistant_logs_path_check",
      isOneOf(table.path, ASSISTANT_LOG_PATHS),
    ),
    check(
      "assistant_logs_entry_check",
      isOneOf(table.entry, ASSISTANT_LOG_ENTRIES),
    ),
    check(
      "assistant_logs_failure_check",
      isOneOf(table.failure, ASSISTANT_LOG_FAILURES),
    ),
    check(
      "assistant_logs_apply_state_check",
      isOneOf(table.applyState, ASSISTANT_LOG_APPLY_STATES),
    ),
    // 대화 번호와 턴 번호는 함께 있거나 함께 없다
    check(
      "assistant_logs_conversation_check",
      sql`(${table.conversationId} is null) = (${table.turnNo} is null)`,
    ),
    check(
      "assistant_logs_turn_no_check",
      sql`${table.turnNo} between 1 and ${sql.raw(String(CONVERSATION_MAX_TURNS))}`,
    ),
    check("assistant_logs_duration_check", sql`${table.durationMs} >= 0`),
  ],
).enableRLS();

/**
 * 사용자가 지운 일 (v3 B3-37, docs/api-v3.md 8.1 "백업"). 대화 하나·대화 모두·몸 정보(① 거둠, B3-40)를 지운 기록.
 * - user를 가리키지 않는다(deleted_accounts처럼). 백업을 복원하면 이 표의 줄마다 지우기를 다시 한다 (db/backup/backup-data.ts).
 *   백업 뒤에 지운 것이 되살아나지 않게.
 * - 백업 보관 기간(90일)이 지나면 줄을 지운다(매일 정리). 계정을 지우면 그 사람의 줄도 지운다(data/account-deletion.ts).
 * - 지운 내용(대화 글 등)은 남기지 않는다. 사람 번호·종류·대화 번호·시각만.
 */
export const personalDataErasures = pgTable(
  "personal_data_erasures",
  {
    userId: text("user_id").notNull(),
    kind: text("kind", { enum: PERSONAL_DATA_ERASURE_KINDS }).notNull(),
    conversationId: integer("conversation_id"),
    erasedAt: timestamp("erased_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    // 자동 번호를 두지 않는다: 복원 때 지금 DB의 줄과 백업의 줄을 합치는데(MERGED_TABLES), 번호가 있으면 다른 줄끼리 번호가 겹친다.
    // 같은 내용의 줄은 같은 일이므로 이 네 칸으로 겹침을 거른다 (빈 conversation_id끼리도 같다고 본다)
    unique("personal_data_erasures_unique")
      .on(table.userId, table.kind, table.conversationId, table.erasedAt)
      .nullsNotDistinct(),
    index("personal_data_erasures_user_id_idx").on(table.userId),
    index("personal_data_erasures_erased_at_idx").on(table.erasedAt),
    check(
      "personal_data_erasures_kind_check",
      isOneOf(table.kind, PERSONAL_DATA_ERASURE_KINDS),
    ),
    check(
      "personal_data_erasures_conversation_check",
      sql`(${table.kind} = 'conversation') = (${table.conversationId} is not null)`,
    ),
  ],
).enableRLS();

/**
 * 지운 계정 번호 (v3 B3-15, docs/v3-auth-design.md 6장, 처리방침 "복원 때 지운 계정 다시 지움").
 * 계정을 지울 때 번호와 지운 시각만 남긴다. 이메일·이름은 없다. user를 가리키지 않는다(가리킬 줄이 이미 없다).
 * - 백업을 복원하면 이 표에 있는 번호의 계정을 다시 지운다(db/backup/backup-data.ts). 백업에 남은 지운 사람의 데이터가 되살아나지 않게.
 * - 백업 보관 기간(90일)이 지나면 그 번호가 든 백업이 없으므로 줄을 지운다(매일 예약 작업, data/account-deletion.ts).
 */
export const deletedAccounts = pgTable("deleted_accounts", {
  userId: text("user_id").primaryKey(),
  deletedAt: timestamp("deleted_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
}).enableRLS();

/**
 * 서버 전체의 상태 한 줄 (B3-02, docs/v3-auth-design.md 4장).
 * multi_user_since가 비었으면 "전환 전 모드"다: 세션 없는 앱용 API 요청을 v2처럼 받는다(옛 TestFlight 빌드).
 * 마이그레이션 B가 채우고 한 번 채우면 되돌리지 않는다. 그 뒤로는 세션 없는 요청을 거절한다.
 */
export const appState = pgTable(
  "app_state",
  {
    id: integer("id").primaryKey().default(1),
    multiUserSince: timestamp("multi_user_since", { withTimezone: true }),
  },
  (table) => [check("app_state_single_row_check", sql`${table.id} = 1`)],
).enableRLS();

/** 테이블 한 줄의 타입. db/와 data/ 안에서만 쓴다. 화면에는 domain/의 타입으로 골라 준다 (R1). */
export type RecipeRow = typeof recipes.$inferSelect;
export type IngredientRow = typeof ingredients.$inferSelect;
export type RecipeIngredientRow = typeof recipeIngredients.$inferSelect;
export type WeeklyPlanRow = typeof weeklyPlans.$inferSelect;
export type PlanItemRow = typeof planItems.$inferSelect;
export type ShoppingCheckRow = typeof shoppingChecks.$inferSelect;
export type SettingsRow = typeof settings.$inferSelect;
export type MealRatingRow = typeof mealRatings.$inferSelect;
