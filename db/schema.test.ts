import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ingredients,
  planItems,
  recipeIngredients,
  recipes,
  settings,
  shoppingChecks,
  weeklyPlans,
} from "./schema.ts";
import { expectRejectedBy } from "./testing/expect-rejected.ts";
import {
  createTestDatabase,
  type TestDatabase,
} from "./testing/test-database.ts";
import { insertApprovedUser, TEST_OWNER } from "./testing/test-owner.ts";

// 운영과 같은 마이그레이션 파일을 메모리 DB(PGlite)에 적용하고 검사한다.
// 테스트끼리 영향을 주지 않도록 테스트마다 다른 이름과 다른 주를 쓴다.
let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
  await insertApprovedUser(test.db, TEST_OWNER);
});

afterAll(async () => {
  await test.close();
});

async function insertRecipe(name: string) {
  const [row] = await test.db
    .insert(recipes)
    .values({
      userId: TEST_OWNER,
      name,
      meal: "lunch",
      mainProtein: "beef",
      kcal: 700,
      proteinG: 50,
    })
    .returning();
  if (row === undefined) throw new Error("레시피를 넣지 못했다");
  return row;
}

async function insertIngredient(name: string) {
  const [row] = await test.db
    .insert(ingredients)
    .values({
      userId: TEST_OWNER,
      name,
      category: "protein",
      unit: "g",
      coupangQuery: name,
    })
    .returning();
  if (row === undefined) throw new Error("재료를 넣지 못했다");
  return row;
}

async function insertPlan(weekStart: string, userId: string = TEST_OWNER) {
  const [row] = await test.db
    .insert(weeklyPlans)
    .values({ weekStart, userId })
    .returning();
  if (row === undefined) throw new Error("식단을 넣지 못했다");
  return row;
}

describe("B-02 1번: 마이그레이션을 실행하면 7개 테이블과 SPEC 7장의 컬럼이 생긴다", () => {
  // SPEC 7장 데이터 모델 그대로 옮겨 적었다.
  const SPEC_COLUMNS: Record<string, string[]> = {
    recipes: [
      "id",
      "name",
      "slot",
      "main_protein",
      "kcal",
      "protein_g",
      "is_active",
      "created_at",
    ],
    ingredients: [
      "id",
      "name",
      "category",
      "unit",
      "is_staple",
      "coupang_query",
      "pack_size",
    ],
    recipe_ingredients: ["recipe_id", "ingredient_id", "amount"],
    weekly_plans: ["id", "week_start", "status", "created_at"],
    plan_items: ["id", "plan_id", "date", "slot", "recipe_id", "kind"],
    shopping_checks: ["plan_id", "ingredient_id", "have_at_home"],
    settings: ["daily_kcal", "daily_protein_g", "cheat_weekday", "cheat_slot"],
  };
  /**
   * SPEC 7장(v1 초안) 밖에서 v2가 더한 컬럼. SPEC 9장 v2의 "싫어하는 재료: 설정에 자유 문장 한 칸"(B2-12)과
   * "탄수·지방 값 보강"(B2-10: 레시피의 탄수·지방, 설정의 하루 기준, v2 Q40. B2-11: 추정치 표시).
   */
  const V2_COLUMNS = [
    "settings.disliked_ingredients",
    "recipes.carb_g",
    "recipes.fat_g",
    "recipes.carb_fat_estimated",
    "ingredients.nutrition_kcal",
    "ingredients.nutrition_protein_g",
    "ingredients.nutrition_carb_g",
    "ingredients.nutrition_fat_g",
    "ingredients.nutrition_source",
    "settings.daily_carb_g",
    "settings.daily_fat_g",
    "weekly_plans.disliked_not_excluded",
    "settings.lunch_rating_reminder_enabled",
    "settings.lunch_rating_reminder_time",
    "settings.dinner_rating_reminder_enabled",
    "settings.dinner_rating_reminder_time",
    // B-5 만드는 법 (B2-36)
    "recipes.steps",
    // v3 마이그레이션 A "누구의 것" (B3-06, docs/v3-auth-design.md 2장)
    "settings.user_id",
    "recipes.user_id",
    "ingredients.user_id",
    "weekly_plans.user_id",
    // v3 B3-23 쓰일 끼니 (옛 slot 칸은 SPEC 7장의 칸이라 그대로 남고 비워 둘 수 있게 됐다)
    "recipes.meal",
    // v3 B3-25 두 끼 레시피
    "recipes.two_meals",
    // v3 B3-26 남은 끼니 칸
    "plan_items.leftover_of_date",
    "plan_items.leftover_of_slot",
    // v3 묶음 가: 레시피 숨기기·휴지통 (B3-21)
    "recipes.hidden_at",
    // v3 묶음 가: 기본 품목 표시 (B3-29)
    "ingredients.is_fixed_staple",
    // v3 묶음 바: 단위를 바꿔 분량이 빈 줄의 지난 분량 (B3-68, 팀 기본값 ★15)
    "recipe_ingredients.previous_amount",
    "recipe_ingredients.previous_unit",
  ];
  /** SPEC 7장 밖에서 v2가 더한 테이블. SPEC 9장 v2 "먹은 뒤 평가"(B2-13)와 "AI 잠금"의 틀린 시도 기록(B2-16). */
  const V2_TABLES: Record<string, string[]> = {
    // v3 계정 (B3-01, docs/v3-auth-design.md 2장): 로그인 라이브러리의 표 넷과 요청 한도 표
    user: [
      "id",
      "name",
      "email",
      "email_verified",
      "image",
      "created_at",
      "updated_at",
      "role",
      "banned",
      "ban_reason",
      "ban_expires",
      "status",
      "applied_at",
      "approved_at",
      "ai_enabled",
      "auto_cart_enabled",
      "must_change_password",
      "temp_password_expires_at",
      "age14_confirmed_at",
      "terms_agreed_version",
      "terms_agreed_at",
    ],
    session: [
      "id",
      "expires_at",
      "token",
      "created_at",
      "updated_at",
      "ip_address",
      "user_agent",
      "user_id",
      "impersonated_by",
    ],
    account: [
      "id",
      "account_id",
      "provider_id",
      "user_id",
      "access_token",
      "refresh_token",
      "id_token",
      "access_token_expires_at",
      "refresh_token_expires_at",
      "scope",
      "password",
      "created_at",
      "updated_at",
    ],
    verification: [
      "id",
      "identifier",
      "value",
      "expires_at",
      "created_at",
      "updated_at",
    ],
    rate_limit: ["id", "key", "count", "last_request"],
    app_state: ["id", "multi_user_since"],
    // AI 호출 기록 (B3-14)
    ai_usage: [
      "id",
      "user_id",
      "called_at",
      "kind",
      "model",
      "input_tokens",
      "output_tokens",
      "cache_write_tokens",
      "cache_read_tokens",
      "approx_usd",
    ],
    // 지운 계정 번호 (B3-15): 번호와 시각만, 이메일·이름 없음
    deleted_accounts: ["user_id", "deleted_at"],
    // 대화 기록 (B3-37, api-v3 8.1)
    conversations: [
      "id",
      "user_id",
      "started_at",
      "last_activity_at",
      "turn_count",
      "state",
      "ended_at",
    ],
    conversation_turns: [
      "id",
      "conversation_id",
      "turn_no",
      "user_text",
      "reply_kind",
      "reply_text",
      "reply_lines",
      // 레시피 초안 턴의 초안 (B3-38, 같은 키로 다시 보냈을 때 그대로 돌려줌)
      "reply_recipe_draft",
      "applied_lines",
      "applied_at",
      "idempotency_key",
      "status",
      "created_at",
      "completed_at",
    ],
    // 사용자가 지운 일 (B3-37): 지운 내용 없이 번호·종류·시각만
    personal_data_erasures: ["user_id", "kind", "conversation_id", "erased_at"],
    // 말로 시키기 기록 (B3-75, api-v3 19.4): 기록 동의가 있을 때만 쌓임
    assistant_logs: [
      "id",
      "user_id",
      "created_at",
      "path",
      "entry",
      "conversation_id",
      "turn_no",
      "idempotency_key",
      "user_text",
      "context",
      "steps",
      "draft",
      "reply",
      "answer_check",
      "failure",
      "failure_detail",
      "duration_ms",
      "ai_calls",
      "ai_usage_ids",
      "prompt_ref",
      "apply_state",
      "apply_result",
      "applied_at",
    ],
    // 몸 정보와 몸무게 기록 (B3-40, api-v3 8.1)
    body_profiles: [
      "user_id",
      "birth_year",
      "sex",
      "height_cm",
      // 키 출처: 건강 앱에서 채운 키를 그대로 저장했는지 (331행)
      "height_source",
      "activity",
      "strength_training",
      "goal_kind",
      "goal_amount_kg",
      "goal_weeks",
      "goal_set_on",
      "goal_target_weight_kg",
      "goal_target_date",
      "bmr_kcal",
      "bmr_measured_on",
      "bmr_weight_kg",
      "created_at",
      "updated_at",
    ],
    weight_records: [
      "user_id",
      "date",
      "weight_kg",
      "skeletal_muscle_kg",
      "body_fat_pct",
      "source",
      "updated_at",
    ],
    // 지운 날 표시 (B3-65)
    deleted_weight_dates: ["user_id", "date", "deleted_at"],
    // AI 첫 사용 동의 기록 (B3-13)
    consent_records: [
      "id",
      "user_id",
      "kind",
      "version",
      "agreed_at",
      "withdrawn_at",
    ],
    recipe_idempotency_keys: ["key", "user_id", "recipe_id", "created_at"],
    ingredient_coupang_products: [
      "ingredient_id",
      "url",
      "unit_amount",
      "product_name",
      "updated_at",
    ],
    remembered_meals: [
      "date",
      "slot",
      "user_id",
      "week_start",
      "kind",
      "unapplied_reason",
      "created_at",
    ],
    meal_ratings: [
      "plan_id",
      "date",
      "slot",
      "recipe_id",
      "rating",
      "rated_at",
    ],
  };

  it("public 스키마의 테이블은 SPEC 7장의 7개와 v2가 더한 테이블뿐이다", async () => {
    const result = await test.db.execute<{ table_name: string }>(
      sql`select table_name from information_schema.tables where table_schema = 'public' order by table_name`,
    );

    expect(result.rows.map((row) => row.table_name)).toEqual(
      [...Object.keys(SPEC_COLUMNS), ...Object.keys(V2_TABLES)].sort(),
    );
  });

  it.each(Object.entries(SPEC_COLUMNS))(
    "%s 테이블에 SPEC의 컬럼이 모두 있다",
    async (tableName, specColumns) => {
      const result = await test.db.execute<{ column_name: string }>(
        sql`select column_name from information_schema.columns where table_schema = 'public' and table_name = ${tableName}`,
      );
      const actual = result.rows.map((row) => row.column_name);

      expect(actual).toEqual(expect.arrayContaining(specColumns));
    },
  );

  it("SPEC 7장에 없는 컬럼은 v2·v3가 더한 컬럼뿐이다 (v3 B3-11에서 settings.id를 지우고 user_id가 키)", async () => {
    const result = await test.db.execute<{ name: string }>(
      sql`select table_name || '.' || column_name as name from information_schema.columns where table_schema = 'public'`,
    );
    const specNames = Object.entries({ ...SPEC_COLUMNS, ...V2_TABLES }).flatMap(
      ([table, columns]) => columns.map((column) => `${table}.${column}`),
    );
    const extra = result.rows
      .map((row) => row.name)
      .filter((name) => !specNames.includes(name));

    expect(extra.sort()).toEqual([...V2_COLUMNS].sort());
  });
});

describe("B-02 2번: 정해진 값 외에는 저장할 수 없다", () => {
  it("recipes.meal은 lunch, dinner, lunch_dinner, snack을 받는다", async () => {
    await test.db.insert(recipes).values({
      userId: TEST_OWNER,
      name: "값-둘 다",
      meal: "lunch_dinner",
      mainProtein: "chicken",
      kcal: 1,
      proteinG: 0,
    });
    await test.db.insert(recipes).values([
      {
        userId: TEST_OWNER,
        name: "값-점심",
        meal: "lunch",
        mainProtein: "beef",
        kcal: 1,
        proteinG: 0,
      },
      {
        userId: TEST_OWNER,
        name: "값-저녁",
        meal: "dinner",
        mainProtein: "pork",
        kcal: 1,
        proteinG: 0,
      },
      {
        userId: TEST_OWNER,
        name: "값-간식",
        meal: "snack",
        mainProtein: null,
        kcal: 1,
        proteinG: 0,
      },
    ]);
  });

  it("recipes.meal에 다른 값(breakfast)은 거절된다", async () => {
    await expectRejectedBy(
      test.db.execute(
        sql`insert into recipes (user_id, name, meal, main_protein, kcal, protein_g) values (${TEST_OWNER}, '아침', 'breakfast', 'beef', 500, 30)`,
      ),
      "recipes_meal_check",
    );
  });

  it("recipes.meal은 비워 둘 수 없다 (v3 B3-23)", async () => {
    const error: unknown = await test.db
      .execute(
        sql`insert into recipes (user_id, name, main_protein, kcal, protein_g) values (${TEST_OWNER}, '끼니 없음', 'beef', 500, 30)`,
      )
      .then(
        () => null,
        (reason: unknown) => reason,
      );
    expect((error as Error | null)?.cause).toMatchObject({
      code: "23502",
      column: "meal",
    });
  });

  it("plan_items.kind는 recipe, cheat, eat_out, skip을 받는다", async () => {
    const recipe = await insertRecipe("kind-값-레시피");
    const plan = await insertPlan("2026-01-05");

    await test.db.insert(planItems).values([
      {
        planId: plan.id,
        date: "2026-01-05",
        slot: "lunch",
        kind: "recipe",
        recipeId: recipe.id,
      },
      { planId: plan.id, date: "2026-01-06", slot: "lunch", kind: "cheat" },
      { planId: plan.id, date: "2026-01-07", slot: "lunch", kind: "eat_out" },
      { planId: plan.id, date: "2026-01-08", slot: "lunch", kind: "skip" },
    ]);
  });

  it("plan_items.kind에 다른 값(delivery)은 거절된다", async () => {
    const plan = await insertPlan("2026-01-12");

    await expectRejectedBy(
      test.db.execute(
        sql`insert into plan_items (plan_id, date, slot, kind) values (${plan.id}, '2026-01-12', 'lunch', 'delivery')`,
      ),
      "plan_items_kind_check",
    );
  });

  it("weekly_plans.status는 draft, confirmed를 받고 기본값은 draft다", async () => {
    const draft = await insertPlan("2026-01-19");
    const [confirmed] = await test.db
      .insert(weeklyPlans)
      .values({
        userId: TEST_OWNER,
        weekStart: "2026-01-26",
        status: "confirmed",
      })
      .returning();

    expect(draft.status).toBe("draft");
    expect(confirmed?.status).toBe("confirmed");
  });

  it("weekly_plans.status에 다른 값(done)은 거절된다", async () => {
    await expectRejectedBy(
      test.db.execute(
        sql`insert into weekly_plans (user_id, week_start, status) values (${TEST_OWNER}, '2026-02-02', 'done')`,
      ),
      "weekly_plans_status_check",
    );
  });

  it("이미 있는 줄을 허용되지 않는 값으로 고치는 것도 거절된다", async () => {
    const plan = await insertPlan("2026-02-09");

    await expectRejectedBy(
      test.db.execute(
        sql`update weekly_plans set status = 'done' where id = ${plan.id}`,
      ),
      "weekly_plans_status_check",
    );
  });
});

describe("B-02 3번 (v3 B3-09 2번): 한 사용자가 같은 week_start로 weekly_plans를 두 개 만들 수 없다", () => {
  it("두 번째 삽입이 거절되고 그 주의 식단은 하나로 남는다", async () => {
    await insertPlan("2026-11-30");

    await expectRejectedBy(
      test.db
        .insert(weeklyPlans)
        .values({ weekStart: "2026-11-30", userId: TEST_OWNER }),
      "weekly_plans_user_week_start_unique",
    );
    const rows = await test.db
      .select()
      .from(weeklyPlans)
      .where(eq(weeklyPlans.weekStart, "2026-11-30"));
    expect(rows).toHaveLength(1);
  });

  it("다른 주는 함께 저장된다", async () => {
    await insertPlan("2026-12-07");
    await insertPlan("2026-12-14");
  });

  it("다른 사용자는 같은 주에 자기 식단을 가진다", async () => {
    await insertApprovedUser(test.db, "schema-other" as typeof TEST_OWNER);
    await insertPlan("2026-12-21");
    await insertPlan("2026-12-21", "schema-other");
    const rows = await test.db
      .select()
      .from(weeklyPlans)
      .where(eq(weeklyPlans.weekStart, "2026-12-21"));
    expect(rows.map((row) => row.userId).sort()).toEqual([
      "schema-other",
      TEST_OWNER,
    ]);
  });
});

describe("B-02 4번: plan_items.kind와 recipe_id의 짝", () => {
  it("kind가 recipe인데 recipe_id가 없으면 거절된다", async () => {
    const plan = await insertPlan("2026-03-02");

    await expectRejectedBy(
      test.db.insert(planItems).values({
        planId: plan.id,
        date: "2026-03-02",
        slot: "lunch",
        kind: "recipe",
      }),
      "plan_items_recipe_by_kind_check",
    );
  });

  it.each(["cheat", "eat_out", "skip"] as const)(
    "kind가 %s인데 recipe_id가 있으면 거절된다",
    async (kind) => {
      const recipe = await insertRecipe(`짝-${kind}`);
      const [plan] = await test.db
        .select()
        .from(weeklyPlans)
        .where(eq(weeklyPlans.weekStart, "2026-03-09"));
      const planId = plan?.id ?? (await insertPlan("2026-03-09")).id;

      await expectRejectedBy(
        test.db.insert(planItems).values({
          planId,
          date: "2026-03-09",
          slot: "dinner",
          kind,
          recipeId: recipe.id,
        }),
        "plan_items_recipe_by_kind_check",
      );
    },
  );

  it("레시피 칸을 외식으로 바꾸면서 recipe_id를 남겨 두면 거절된다", async () => {
    const recipe = await insertRecipe("짝-수정");
    const plan = await insertPlan("2026-03-16");
    await test.db.insert(planItems).values({
      planId: plan.id,
      date: "2026-03-18",
      slot: "dinner",
      kind: "recipe",
      recipeId: recipe.id,
    });

    await expectRejectedBy(
      test.db
        .update(planItems)
        .set({ kind: "eat_out" })
        .where(eq(planItems.planId, plan.id)),
      "plan_items_recipe_by_kind_check",
    );
    await test.db
      .update(planItems)
      .set({ kind: "eat_out", recipeId: null })
      .where(eq(planItems.planId, plan.id));
  });
});

describe("B-02 7번: 재료의 단위", () => {
  it.each(["g", "개", "모", "봉", "스쿱", "쪽"] as const)(
    "단위 %s를 저장하고 그대로 읽는다",
    async (unit) => {
      const name = `단위-${unit}`;
      await test.db.insert(ingredients).values({
        userId: TEST_OWNER,
        name,
        category: "protein",
        unit,
        coupangQuery: name,
      });

      const [row] = await test.db
        .select()
        .from(ingredients)
        .where(eq(ingredients.name, name));
      expect(row?.unit).toBe(unit);
    },
  );

  it("목록에 없는 단위(kg)는 거절된다", async () => {
    await expectRejectedBy(
      test.db.execute(
        sql`insert into ingredients (user_id, name, category, unit, coupang_query) values (${TEST_OWNER}, '단위-kg', 'protein', 'kg', '단위-kg')`,
      ),
      "ingredients_unit_check",
    );
  });

  it("마늘 10쪽, 두부 0.5모 같은 분량을 저장하고 숫자로 읽는다 (Q9)", async () => {
    const recipe = await insertRecipe("분량-레시피");
    const [garlic] = await test.db
      .insert(ingredients)
      .values({
        userId: TEST_OWNER,
        name: "분량-마늘",
        category: "veg_seasoning",
        unit: "쪽",
        coupangQuery: "마늘",
      })
      .returning();
    const [tofu] = await test.db
      .insert(ingredients)
      .values({
        userId: TEST_OWNER,
        name: "분량-두부",
        category: "protein",
        unit: "모",
        coupangQuery: "두부",
      })
      .returning();
    if (garlic === undefined || tofu === undefined)
      throw new Error("준비 실패");

    await test.db.insert(recipeIngredients).values([
      { recipeId: recipe.id, ingredientId: garlic.id, amount: 10 },
      { recipeId: recipe.id, ingredientId: tofu.id, amount: 0.5 },
    ]);

    const rows = await test.db
      .select({ amount: recipeIngredients.amount })
      .from(recipeIngredients)
      .where(eq(recipeIngredients.recipeId, recipe.id))
      .orderBy(recipeIngredients.amount);
    expect(rows.map((row) => row.amount)).toEqual([0.5, 10]);
  });
});

describe("B-02: 그 밖에 DB가 지키는 것", () => {
  it("날짜 컬럼은 YYYY-MM-DD 문자열로 읽힌다 (R1)", async () => {
    const plan = await insertPlan("2026-04-06");
    await test.db.insert(planItems).values({
      planId: plan.id,
      date: "2026-04-12",
      slot: "lunch",
      kind: "cheat",
    });

    const [item] = await test.db
      .select()
      .from(planItems)
      .where(eq(planItems.planId, plan.id));
    expect(plan.weekStart).toBe("2026-04-06");
    expect(item?.date).toBe("2026-04-12");
  });

  it("week_start가 월요일이 아니면 거절된다", async () => {
    await expectRejectedBy(
      // 2026-12-02는 수요일이다.
      test.db
        .insert(weeklyPlans)
        .values({ userId: TEST_OWNER, weekStart: "2026-12-02" }),
      "weekly_plans_week_start_is_monday_check",
    );
  });

  it("한 식단의 같은 날 같은 끼니에 칸을 두 개 만들 수 없다", async () => {
    const plan = await insertPlan("2026-04-13");
    const cell = {
      planId: plan.id,
      date: "2026-04-13",
      slot: "lunch",
      kind: "skip",
    } as const;
    await test.db.insert(planItems).values(cell);

    await expectRejectedBy(
      test.db.insert(planItems).values(cell),
      "plan_items_plan_date_slot_unique",
    );
  });

  it("한 사람은 같은 이름의 재료를 두 번 만들 수 없다 (v3 C: 고유 조건은 (user_id, name))", async () => {
    await insertIngredient("이름-중복");

    await expectRejectedBy(
      insertIngredient("이름-중복"),
      "ingredients_user_name_unique",
    );
  });

  it("간식에 주 단백질을 넣거나, 점심·저녁에서 주 단백질을 비우면 거절된다 (Q2)", async () => {
    await expectRejectedBy(
      test.db.insert(recipes).values({
        userId: TEST_OWNER,
        name: "분류-간식",
        meal: "snack",
        mainProtein: "beef",
        kcal: 200,
        proteinG: 25,
      }),
      "recipes_main_protein_by_meal_check",
    );
    await expectRejectedBy(
      test.db.insert(recipes).values({
        userId: TEST_OWNER,
        name: "분류-저녁",
        meal: "dinner",
        mainProtein: null,
        kcal: 600,
        proteinG: 50,
      }),
      "recipes_main_protein_by_meal_check",
    );
  });

  it("주 단백질에 5개 분류 밖의 값(lamb)은 거절된다", async () => {
    await expectRejectedBy(
      test.db.execute(
        sql`insert into recipes (user_id, name, meal, main_protein, kcal, protein_g) values (${TEST_OWNER}, '양고기', 'lunch', 'lamb', 500, 30)`,
      ),
      "recipes_main_protein_check",
    );
  });

  it("칼로리가 0 이하이거나 단백질이 음수면 거절된다", async () => {
    await expectRejectedBy(
      test.db.insert(recipes).values({
        userId: TEST_OWNER,
        name: "숫자-칼로리",
        meal: "lunch",
        mainProtein: "beef",
        kcal: 0,
        proteinG: 10,
      }),
      "recipes_kcal_check",
    );
    await expectRejectedBy(
      test.db.insert(recipes).values({
        userId: TEST_OWNER,
        name: "숫자-단백질",
        meal: "lunch",
        mainProtein: "beef",
        kcal: 100,
        proteinG: -1,
      }),
      "recipes_protein_g_check",
    );
  });

  it("기본 품목은 단위가 없고 늘 상시 재고다 (N5). 사용자가 만든 분량 없는 재료는 상시 재고가 아닐 수 있다 (v3 B3-29)", async () => {
    await test.db.insert(ingredients).values({
      userId: TEST_OWNER,
      name: "단위없음-일반",
      category: "veg_seasoning",
      unit: null,
      isStaple: false,
      coupangQuery: "단위없음-일반",
    });

    await expectRejectedBy(
      test.db.insert(ingredients).values({
        userId: TEST_OWNER,
        name: "기본품목-상시재고아님",
        category: "veg_seasoning",
        unit: null,
        isStaple: false,
        isFixedStaple: true,
        coupangQuery: "기본품목-상시재고아님",
      }),
      "ingredients_fixed_staple_check",
    );
    await expectRejectedBy(
      test.db.insert(ingredients).values({
        userId: TEST_OWNER,
        name: "기본품목-단위있음",
        category: "veg_seasoning",
        unit: "g",
        isStaple: true,
        isFixedStaple: true,
        coupangQuery: "기본품목-단위있음",
      }),
      "ingredients_fixed_staple_check",
    );
  });

  it("분량은 비워 두거나 0보다 커야 한다", async () => {
    const recipe = await insertRecipe("분량-검사");
    const zero = await insertIngredient("분량-0");
    const empty = await insertIngredient("분량-없음");

    await expectRejectedBy(
      test.db
        .insert(recipeIngredients)
        .values({ recipeId: recipe.id, ingredientId: zero.id, amount: 0 }),
      "recipe_ingredients_amount_check",
    );
    await test.db
      .insert(recipeIngredients)
      .values({ recipeId: recipe.id, ingredientId: empty.id, amount: null });
  });

  it("한 레시피에 같은 재료를 두 줄 넣을 수 없다", async () => {
    const recipe = await insertRecipe("재료-두줄");
    const ingredient = await insertIngredient("재료-두줄");
    const link = {
      recipeId: recipe.id,
      ingredientId: ingredient.id,
      amount: 100,
    };
    await test.db.insert(recipeIngredients).values(link);

    await expectRejectedBy(
      test.db.insert(recipeIngredients).values(link),
      "recipe_ingredients_pk",
    );
  });

  it("구매 단위는 숫자 목록으로 저장된다 (계란 10구·15구)", async () => {
    await test.db.insert(ingredients).values({
      userId: TEST_OWNER,
      name: "묶음-계란",
      category: "protein",
      unit: "개",
      coupangQuery: "계란",
      packSize: [10, 15],
    });

    const [row] = await test.db
      .select()
      .from(ingredients)
      .where(eq(ingredients.name, "묶음-계란"));
    expect(row?.packSize).toEqual([10, 15]);
  });

  it("식단에 쓰인 레시피는 지울 수 없다", async () => {
    const recipe = await insertRecipe("삭제-막힘");
    const plan = await insertPlan("2026-04-20");
    await test.db.insert(planItems).values({
      planId: plan.id,
      date: "2026-04-20",
      slot: "lunch",
      kind: "recipe",
      recipeId: recipe.id,
    });

    await expectRejectedBy(
      test.db.delete(recipes).where(eq(recipes.id, recipe.id)),
      "plan_items_recipe_id_recipes_id_fk",
    );
  });

  it("식단을 지우면 그 식단의 칸과 '집에 있음' 체크도 함께 지워진다", async () => {
    const ingredient = await insertIngredient("함께-삭제");
    const plan = await insertPlan("2026-04-27");
    await test.db.insert(planItems).values({
      planId: plan.id,
      date: "2026-04-27",
      slot: "lunch",
      kind: "skip",
    });
    await test.db.insert(shoppingChecks).values({
      planId: plan.id,
      ingredientId: ingredient.id,
      haveAtHome: true,
    });

    await test.db.delete(weeklyPlans).where(eq(weeklyPlans.id, plan.id));

    expect(
      await test.db
        .select()
        .from(planItems)
        .where(eq(planItems.planId, plan.id)),
    ).toEqual([]);
    expect(
      await test.db
        .select()
        .from(shoppingChecks)
        .where(eq(shoppingChecks.planId, plan.id)),
    ).toEqual([]);
  });

  it("한 식단의 같은 재료에 체크를 두 줄 만들 수 없다", async () => {
    const ingredient = await insertIngredient("체크-두줄");
    const plan = await insertPlan("2026-05-04");
    const row = {
      planId: plan.id,
      ingredientId: ingredient.id,
      haveAtHome: true,
    };
    await test.db.insert(shoppingChecks).values(row);

    await expectRejectedBy(
      test.db.insert(shoppingChecks).values(row),
      "shopping_checks_pk",
    );
  });

  it("설정은 사람마다 한 줄이고(주인 없는 줄은 없음), 치팅 끼니에 간식은 저장되지 않는다 (Q11, v3 B3-11)", async () => {
    const base = {
      dailyKcal: 1800,
      dailyProteinG: 165,
      cheatWeekday: "sun",
    } as const;

    await expectRejectedBy(
      test.db.execute(
        sql`insert into settings (user_id, daily_kcal, daily_protein_g, cheat_weekday, cheat_slot) values (${TEST_OWNER}, 1800, 165, 'sun', 'snack')`,
      ),
      "settings_cheat_slot_check",
    );
    await test.db
      .insert(settings)
      .values({ ...base, userId: TEST_OWNER, cheatSlot: "lunch" });
    await expectRejectedBy(
      test.db
        .insert(settings)
        .values({ ...base, userId: TEST_OWNER, cheatSlot: "dinner" }),
      "settings_pkey",
    );
    await expect(
      test.db.execute(
        sql`insert into settings (daily_kcal, daily_protein_g, cheat_weekday, cheat_slot) values (1800, 165, 'sun', 'lunch')`,
      ),
    ).rejects.toThrow();
    expect(await test.db.select().from(settings)).toHaveLength(1);
  });
});
