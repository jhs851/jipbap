/**
 * 식단 화면 테스트의 가짜 서버. 앱이 부르는 두 API만 흉내 낸다:
 * `GET /api/week-to-show` (docs/api-v2.md 3장, 판단은 v1 domain 함수 그대로)와 `GET /api/weeks/{weekStart}/plan` (4.1).
 */

import { parseCarbFatStandardInput } from "../../../domain/carb-fat-standard.ts";
import { weekDates, weekStartOf } from "../../../domain/date.ts";
import { parseDislikedIngredientsInput } from "../../../domain/disliked-ingredients.ts";
import type { IngredientUnit } from "../../../domain/ingredient.ts";
import {
  MEAL_TARGET_RANGES,
  type MealTargetRanges,
} from "../../../domain/meal-target-range.ts";
import {
  parseRatingRemindersInput,
  RATING_REMINDER_DEFAULTS,
} from "../../../domain/rating-reminder.ts";
import type { Slot } from "../../../domain/recipe.ts";
import {
  buildRecipeListView,
  type RecipeDetail,
  type RecipeFormIngredient,
} from "../../../domain/recipe-pool-view.ts";
import type { SettingsView } from "../../../domain/settings.ts";
import { parseSettingsInput } from "../../../domain/settings-input.ts";
import type { ShoppingListView } from "../../../domain/shopping-list-view.ts";
import { buildStapleSettingsView } from "../../../domain/staple-settings.ts";
import {
  resolveDayToShow,
  resolveWeekToShow,
} from "../../../domain/week-to-show.ts";
import {
  type DaySpec,
  DEFAULT_MEALS,
  makeWeekPlanView,
  recipeIdOf,
  type WeekSpec,
} from "../plan/testing/plan-fixtures";

export const BASE_URL = "http://plan-test.local";

export type FakeServer = {
  today: string;
  weeks: Record<string, WeekSpec>;
  /** true면 식단 읽기가 500 */
  failPlan: boolean;
  /** true면 보여줄 주 묻기가 500 */
  failWeekToShow: boolean;
  /** 있으면 응답을 이 약속이 풀릴 때까지 미룬다 (로딩 상태를 보기 위해) */
  hold: Promise<void> | null;
  /** 쓰기 API가 500을 낸다 */
  failWrites: boolean;
  /** 쓰기 API가 이 사유로 거절한다 */
  refuseWith: string | null;
  /** 새로 짜기가 돌려줄 기준을 못 맞춘 날 수 */
  missedDayCount: number;
  /** 주마다 장보기 목록 (없으면 확정된 식단 없음) */
  shopping: Record<string, ShoppingListView["list"]>;
  /** true면 장보기 읽기가 500 */
  failShopping: boolean;
  /** 레시피 풀과 폼용 재료 (레시피 화면) */
  recipes: RecipeDetail[];
  ingredients: RecipeFormIngredient[];
  /** true면 레시피 목록 읽기가 500 */
  failRecipes: boolean;
  /** 레시피 저장(추가·수정)이 돌려줄 거절 본문 (없으면 저장된다) */
  recipeRefusal: Record<string, unknown> | null;
  /** 받은 레시피 저장 본문 */
  savedRecipeBodies: unknown[];
  /** GET /api/recipes의 끼니별 목표 범위 (B2-40). 기본은 SPEC 2장 값 */
  targetRanges: MealTargetRanges;
  /** 외식·스킵 해제 때 들어갈 메뉴와 결과 (없으면 no_recipe_fits) */
  releaseWith: {
    name: string;
    kcal: number;
    proteinG: number;
    missed?: boolean;
    snackTo?: string;
  } | null;
  /** 설정 (설정 화면). 저장하면 바뀐다 */
  settings: SettingsView;
  /** 상시 재고 판단에 쓰는 재료 (unit이 null이면 해제할 수 없다) */
  stapleRows: {
    id: number;
    name: string;
    unit: IngredientUnit | null;
    isStaple: boolean;
  }[];
  /** true면 설정 읽기가 500 */
  failSettings: boolean;
  /** true면 상시 재고 읽기가 500 */
  failStaples: boolean;
  /** 받은 설정 저장 본문 */
  savedSettingsBodies: unknown[];
  /** 받은 탄수·지방 참고값 저장 본문 */
  savedCarbFatBodies: unknown[];
  /** 재료로 계산이 받은 재료 줄 */
  estimateBodies: unknown[];
  /** true면 재료로 계산이 예상 못 한 오류 */
  failEstimate: boolean;
  /** 받은 Idempotency-Key 머리글 (레시피 추가) */
  idempotencyKeys: string[];
  /** 받은 평가 요청 알림 저장 본문 */
  savedReminderBodies: unknown[];
  /** true면 평가 요청 알림 저장이 예상 못 한 오류 */
  failReminderWrite: boolean;
  /** 받은 싫어하는 재료 저장 본문 */
  savedDislikedBodies: unknown[];
  /** true면 탄수·지방 참고값 저장만 500 (일부만 성공, 13.7) */
  failCarbFatWrite: boolean;
  calls: string[];
};

/** v1 기본 설정 (docs/design-v2.md 5.1) */
export const DEFAULT_SETTINGS: SettingsView = {
  dailyKcal: 1800,
  dailyProteinG: 165,
  cheatWeekday: "sun",
  cheatSlot: "lunch",
  dislikedIngredients: "",
  dailyCarbG: 150,
  dailyFatG: 50,
  ratingReminders: RATING_REMINDER_DEFAULTS,
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function createFakeServer(today: string): FakeServer {
  return {
    today,
    weeks: {},
    failPlan: false,
    failWeekToShow: false,
    hold: null,
    failWrites: false,
    refuseWith: null,
    missedDayCount: 0,
    releaseWith: null,
    shopping: {},
    recipes: [],
    ingredients: [],
    failRecipes: false,
    recipeRefusal: null,
    savedRecipeBodies: [],
    targetRanges: MEAL_TARGET_RANGES,
    failShopping: false,
    settings: DEFAULT_SETTINGS,
    stapleRows: [],
    failSettings: false,
    failStaples: false,
    savedSettingsBodies: [],
    savedCarbFatBodies: [],
    savedDislikedBodies: [],
    savedReminderBodies: [],
    idempotencyKeys: [],
    failReminderWrite: false,
    estimateBodies: [],
    failEstimate: false,
    failCarbFatWrite: false,
    calls: [],
  };
}

export function installFakeServer(server: FakeServer): void {
  process.env.EXPO_PUBLIC_API_BASE_URL = BASE_URL;
  globalThis.fetch = jest.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      server.calls.push(`${method} ${url.pathname}${url.search}`);
      const key = (init?.headers as Record<string, string> | undefined)?.[
        "Idempotency-Key"
      ];
      if (key !== undefined) server.idempotencyKeys.push(key);
      if (server.hold !== null) await server.hold;
      if (url.pathname === "/api/week-to-show") {
        if (server.failWeekToShow)
          return json(500, { ok: false, reason: "unexpected" });
        const params = url.searchParams;
        const weekStart = resolveWeekToShow({
          weekInUrl: params.get("week"),
          pickedOn: params.get("pickedOn"),
          today: server.today,
        });
        const day = resolveDayToShow({
          weekStart,
          dayInUrl: params.get("day"),
          pickedOn: params.get("pickedOn"),
          today: server.today,
        });
        return json(200, { ok: true, today: server.today, weekStart, day });
      }
      if (method !== "GET") {
        if (server.failWrites)
          return json(500, { ok: false, reason: "unexpected" });
        if (server.refuseWith !== null) {
          return json(200, { ok: false, reason: server.refuseWith });
        }
        return json(200, write(server, method, url.pathname, init?.body));
      }
      if (url.pathname === "/api/settings") {
        if (server.failSettings) {
          return json(500, { ok: false, reason: "unexpected" });
        }
        return json(200, { ok: true, view: server.settings });
      }
      if (url.pathname === "/api/staples") {
        if (server.failStaples) {
          return json(500, { ok: false, reason: "unexpected" });
        }
        return json(200, {
          ok: true,
          view: buildStapleSettingsView(server.stapleRows),
        });
      }
      if (url.pathname === "/api/recipes") {
        if (server.failRecipes) {
          return json(500, { ok: false, reason: "unexpected" });
        }
        return json(200, {
          ok: true,
          // 끼니별 목표 범위는 서버가 준다 (api-v2 5.3 B2-40, SPEC 2장 고정값)
          view: {
            ...buildRecipeListView(server.recipes),
            targetRanges: server.targetRanges,
          },
        });
      }
      if (url.pathname === "/api/ingredients") {
        return json(200, { ok: true, view: server.ingredients });
      }
      const recipeRead = /^\/api\/recipes\/([^/]+)$/.exec(url.pathname);
      if (recipeRead !== null) {
        const recipe = server.recipes.find(
          (candidate) => String(candidate.id) === recipeRead[1],
        );
        return json(
          200,
          recipe === undefined
            ? { ok: false, reason: "not_found" }
            : { ok: true, view: { recipe, ingredients: server.ingredients } },
        );
      }
      const shopping = /^\/api\/weeks\/([\d-]+)\/shopping-list$/.exec(
        url.pathname,
      );
      if (shopping !== null) {
        if (server.failShopping) {
          return json(500, { ok: false, reason: "unexpected" });
        }
        const weekStart = shopping[1] ?? "";
        const plan = makeWeekPlanView(weekStart, server.today, null);
        return json(200, {
          ok: true,
          view: {
            weekStart,
            today: server.today,
            period: plan.period,
            weeksFromToday: plan.weeksFromToday,
            list: server.shopping[weekStart] ?? null,
          },
        });
      }
      const match = /^\/api\/weeks\/([\d-]+)\/plan$/.exec(url.pathname);
      if (match !== null) {
        if (server.failPlan)
          return json(500, { ok: false, reason: "unexpected" });
        const weekStart = match[1] ?? "";
        return json(200, {
          ok: true,
          view: makeWeekPlanView(
            weekStart,
            server.today,
            server.weeks[weekStart] ?? null,
            {
              dailyKcal: server.settings.dailyKcal,
              dailyProteinG: server.settings.dailyProteinG,
            },
            {
              dailyCarbG: server.settings.dailyCarbG,
              dailyFatG: server.settings.dailyFatG,
            },
          ),
        });
      }
      // 앞으로의 기억해 둔 일정 (api-v2 4.8 B-7). 기억이 있는 시험은 plan/testing/remembered-fake가 먼저 받는다
      if (url.pathname === "/api/remembered-meals") {
        return json(200, { ok: true, view: [] });
      }
      return json(404, { ok: false, reason: "unknown_endpoint" });
    },
  ) as typeof fetch;
}

/** 쓰기 API 흉내: 새로 짜기, 확정, 교체 (docs/api-v2.md 4.2~4.4) */
function write(
  server: FakeServer,
  method: string,
  path: string,
  body: BodyInit | null | undefined,
): unknown {
  const regenerate = /^\/api\/weeks\/([\d-]+)\/plan\/regenerate$/.exec(path);
  if (method === "POST" && regenerate !== null) {
    const weekStart = regenerate[1] ?? "";
    const previous = server.weeks[weekStart];
    server.weeks[weekStart] = { status: "draft", days: previous?.days };
    return { ok: true, missedDayCount: server.missedDayCount };
  }
  const confirm = /^\/api\/weeks\/([\d-]+)\/plan\/confirm$/.exec(path);
  if (method === "POST" && confirm !== null) {
    const weekStart = confirm[1] ?? "";
    const previous = server.weeks[weekStart];
    if (previous === null || previous === undefined) {
      return { ok: false, reason: "no_plan" };
    }
    server.weeks[weekStart] = { ...previous, status: "confirmed" };
    return { ok: true };
  }
  const swap = /^\/api\/meals\/([\d-]+)\/(lunch|snack|dinner)\/recipe$/.exec(
    path,
  );
  if (method === "PUT" && swap !== null) {
    const date = swap[1] ?? "";
    const slot = (swap[2] ?? "lunch") as Slot;
    const { recipeId } = JSON.parse(String(body)) as { recipeId: number };
    const weekStart = weekStartOf(date);
    const week = server.weeks[weekStart];
    const index = weekDates(weekStart).indexOf(date);
    const day = week?.days?.[index] ?? {};
    const candidate = day.candidates?.[slot]?.find(
      (option) => recipeIdOf(option.name) === recipeId,
    );
    if (week === null || week === undefined || candidate === undefined) {
      return { ok: false, reason: "not_a_candidate" };
    }
    const oldSnack = typeof day.snack === "object" ? day.snack : DEFAULT_SNACK;
    const nextDay: DaySpec = {
      ...day,
      [slot]: {
        name: candidate.name,
        kcal: candidate.kcal,
        proteinG: candidate.proteinG,
      },
      ...(candidate.snackTo === undefined
        ? {}
        : { snack: { name: candidate.snackTo, kcal: 340, proteinG: 50 } }),
    };
    server.weeks[weekStart] = {
      ...week,
      days: { ...week.days, [index]: nextDay },
    };
    return {
      ok: true,
      snackChange:
        candidate.snackTo === undefined
          ? null
          : {
              from: { id: recipeIdOf(oldSnack.name), ...oldSnack },
              to: {
                id: recipeIdOf(candidate.snackTo),
                name: candidate.snackTo,
                kcal: 340,
                proteinG: 50,
              },
            },
    };
  }
  if (method === "POST" && path === "/api/recipes/nutrition-estimate") {
    return estimate(server, body);
  }
  if (path.startsWith("/api/recipes")) {
    return writeRecipe(server, method, path, body);
  }
  if (method === "PUT" && path === "/api/settings") {
    const input: unknown = JSON.parse(String(body));
    server.savedSettingsBodies.push(input);
    // 검사는 서버와 같은 domain 함수 (L3 허용 범위)
    const parsed = parseSettingsInput(input);
    if (!parsed.ok) {
      return { ok: false, reason: "invalid_input", errors: parsed.errors };
    }
    server.settings = { ...server.settings, ...parsed.settings };
    return { ok: true, settings: parsed.settings };
  }
  if (method === "PUT" && path === "/api/settings/nutrition-extra") {
    const input: unknown = JSON.parse(String(body));
    server.savedCarbFatBodies.push(input);
    if (server.failCarbFatWrite) return { ok: false, reason: "unexpected" };
    const parsed = parseCarbFatStandardInput(input);
    if (!parsed.ok) {
      return { ok: false, reason: "invalid_input", errors: parsed.errors };
    }
    server.settings = { ...server.settings, ...parsed.standard };
    return { ok: true, ...parsed.standard };
  }
  if (method === "PUT" && path === "/api/settings/rating-reminders") {
    const input: unknown = JSON.parse(String(body));
    server.savedReminderBodies.push(input);
    if (server.failReminderWrite) return { ok: false, reason: "unexpected" };
    const parsed = parseRatingRemindersInput(input);
    if (!parsed.ok) {
      return { ok: false, reason: "invalid_input", errors: parsed.errors };
    }
    server.settings = {
      ...server.settings,
      ratingReminders: parsed.ratingReminders,
    };
    return { ok: true, ratingReminders: parsed.ratingReminders };
  }
  if (method === "PUT" && path === "/api/settings/disliked-ingredients") {
    const input: unknown = JSON.parse(String(body));
    server.savedDislikedBodies.push(input);
    const parsed = parseDislikedIngredientsInput(input);
    if (!parsed.ok) return parsed;
    server.settings = { ...server.settings, dislikedIngredients: parsed.text };
    return { ok: true, dislikedIngredients: parsed.text };
  }
  const staple = /^\/api\/staples\/(\d+)$/.exec(path);
  if (method === "PUT" && staple !== null) {
    const id = Number(staple[1]);
    const { isStaple } = JSON.parse(String(body)) as { isStaple: boolean };
    const row = server.stapleRows.find((item) => item.id === id);
    if (row === undefined) return { ok: false, reason: "unknown_ingredient" };
    if (!isStaple && row.unit === null) {
      return { ok: false, reason: "not_removable" };
    }
    server.stapleRows = server.stapleRows.map((item) =>
      item === row ? { ...item, isStaple } : item,
    );
    return { ok: true, isStaple };
  }
  const rating = /^\/api\/meals\/([\d-]+)\/(lunch|dinner)\/rating$/.exec(path);
  if (rating !== null) {
    return writeRating(server, method, rating[1] ?? "", rating[2] ?? "", body);
  }
  const check = /^\/api\/weeks\/([\d-]+)\/shopping-checks\/(\d+)$/.exec(path);
  if (method === "PUT" && check !== null) {
    const weekStart = check[1] ?? "";
    const ingredientId = Number(check[2]);
    const { haveAtHome } = JSON.parse(String(body)) as { haveAtHome: boolean };
    const list = server.shopping[weekStart];
    if (list === null || list === undefined) {
      return { ok: false, reason: "no_confirmed_plan" };
    }
    server.shopping[weekStart] = {
      categories: list.categories.map((category) => ({
        ...category,
        items: category.items.map((item) =>
          item.ingredientId === ingredientId ? { ...item, haveAtHome } : item,
        ),
      })),
    };
    return { ok: true };
  }
  const out = /^\/api\/meals\/([\d-]+)\/(lunch|snack|dinner)\/out$/.exec(path);
  if (out !== null) {
    const date = out[1] ?? "";
    const slot = (out[2] ?? "lunch") as Slot;
    const weekStart = weekStartOf(date);
    const week = server.weeks[weekStart];
    if (week === null || week === undefined)
      return { ok: false, reason: "no_plan" };
    const index = weekDates(weekStart).indexOf(date);
    const day = week.days?.[index] ?? {};
    const setDay = (next: DaySpec) => {
      server.weeks[weekStart] = {
        ...week,
        days: { ...week.days, [index]: next },
      };
    };
    if (method === "PUT") {
      const { kind } = JSON.parse(String(body)) as { kind: "eat_out" | "skip" };
      setDay({ ...day, [slot]: kind });
      return { ok: true };
    }
    const release = server.releaseWith;
    if (release === null) return { ok: false, reason: "no_recipe_fits" };
    const oldSnack = typeof day.snack === "object" ? day.snack : DEFAULT_SNACK;
    setDay({
      ...day,
      [slot]: {
        name: release.name,
        kcal: release.kcal,
        proteinG: release.proteinG,
      },
      ...(release.snackTo === undefined
        ? {}
        : { snack: { name: release.snackTo, kcal: 340, proteinG: 50 } }),
      verdict: release.missed
        ? { status: "missed", reasons: ["protein_low"] }
        : undefined,
    });
    return {
      ok: true,
      recipe: {
        id: recipeIdOf(release.name),
        name: release.name,
        kcal: release.kcal,
        proteinG: release.proteinG,
      },
      snackChange:
        release.snackTo === undefined
          ? null
          : {
              from: { id: recipeIdOf(oldSnack.name), ...oldSnack },
              to: {
                id: recipeIdOf(release.snackTo),
                name: release.snackTo,
                kcal: 340,
                proteinG: 50,
              },
            },
      verdict: {
        kcal: 0,
        proteinG: 0,
        status: release.missed ? "missed" : "met",
        reasons: release.missed ? ["protein_low"] : [],
      },
    };
  }
  return { ok: false, reason: "unknown_endpoint" };
}

/**
 * 평가 저장·지우기 흉내 (docs/api-v2.md 4.7). 거절 판단은 화면이 막는 칸이라 refuseWith로 정한다.
 * 평가는 그 칸의 지금 메뉴에 붙인다 (교체·해제로 메뉴가 바뀌면 평가가 없어진다).
 */
function writeRating(
  server: FakeServer,
  method: string,
  date: string,
  slot: string,
  body: BodyInit | null | undefined,
): unknown {
  const weekStart = weekStartOf(date);
  const week = server.weeks[weekStart];
  if (week === null || week === undefined) {
    return { ok: false, reason: "no_plan" };
  }
  const index = weekDates(weekStart).indexOf(date);
  const day = week.days?.[index] ?? {};
  const mealSlot = slot as "lunch" | "dinner";
  const meal = day[mealSlot] ?? DEFAULT_MEALS[mealSlot];
  if (typeof meal !== "object") return { ok: false, reason: "not_recipe_cell" };
  const rating =
    method === "PUT"
      ? (JSON.parse(String(body)) as { rating: "again" | "meh" }).rating
      : undefined;
  const { rating: _old, ...menu } = meal;
  server.weeks[weekStart] = {
    ...week,
    days: {
      ...week.days,
      [index]: {
        ...day,
        [mealSlot]: rating === undefined ? menu : { ...menu, rating },
      },
    },
  };
  return rating === undefined ? { ok: true } : { ok: true, rating };
}

/** 레시피 쓰기 흉내: 추가, 수정, 비활성화 (docs/api-v2.md 5.3). 검사는 recipeRefusal로 정한다 */
function writeRecipe(
  server: FakeServer,
  method: string,
  path: string,
  body: BodyInit | null | undefined,
): unknown {
  const input = JSON.parse(String(body)) as Record<string, unknown>;
  const active = /^\/api\/recipes\/(\d+)\/active$/.exec(path);
  if (active !== null) {
    const recipe = server.recipes.find((item) => item.id === Number(active[1]));
    if (recipe === undefined) return { ok: false, reason: "not_found" };
    const isActive = input.isActive === true;
    server.recipes = server.recipes.map((item) =>
      item === recipe ? { ...item, isActive } : item,
    );
    return { ok: true, isActive };
  }
  server.savedRecipeBodies.push(input);
  if (server.recipeRefusal !== null) return server.recipeRefusal;
  // 탄수·지방 검사 (api-v2 5.3: 0 이상의 정수, 비우면 값 없음)
  const carbFatErrors = (["carbG", "fatG"] as const).flatMap((field) => {
    const value = input[field];
    if (value === undefined || value === null || value === "") return [];
    const number = Number(value);
    if (!Number.isInteger(number)) return [{ field, code: "not_integer" }];
    return number < 0 ? [{ field, code: "out_of_range" }] : [];
  });
  // 새 재료의 영양 칸 검사 (api-v2 5.3 B2-26: 네 칸을 모두 넣거나 모두 비운다, 0 이상, 소수 둘째 자리까지)
  const lines = (input.ingredients ?? []) as Record<string, unknown>[];
  const lineNutritionErrors = lines.flatMap((line, index) => {
    const nutrition = line.nutrition as
      | Record<string, string>
      | null
      | undefined;
    if (line.kind !== "new" || nutrition === null || nutrition === undefined) {
      return [];
    }
    return (["kcal", "proteinG", "carbG", "fatG"] as const).flatMap((field) => {
      const value = String(nutrition[field] ?? "");
      if (value === "") return [{ line: index, field, code: "required" }];
      const number = Number(value);
      if (Number.isNaN(number))
        return [{ line: index, field, code: "not_number" }];
      if (number < 0) return [{ line: index, field, code: "out_of_range" }];
      if (!/^\d+(\.\d{1,2})?$/.test(value)) {
        return [{ line: index, field, code: "too_precise" }];
      }
      return [];
    });
  });
  // 만드는 법 검사 (api-v2 5.3 B-5: 앞뒤 공백을 뗀 2,000자까지)
  const stepsText = typeof input.steps === "string" ? input.steps.trim() : "";
  const stepsErrors =
    [...stepsText].length > 2000 ? [{ field: "steps", code: "too_long" }] : [];
  if (
    carbFatErrors.length > 0 ||
    lineNutritionErrors.length > 0 ||
    stepsErrors.length > 0
  ) {
    return {
      ok: false,
      reason: "invalid_input",
      errors: [],
      lineErrors: [],
      carbFatErrors,
      lineNutritionErrors,
      stepsErrors,
    };
  }
  // 새 재료는 재료 목록에 더한다 (다른 레시피 폼에서 고를 수 있다)
  for (const line of lines) {
    if (line.kind !== "new") continue;
    const unit = line.unit as RecipeFormIngredient["unit"];
    const nutrition = line.nutrition as
      | Record<string, string>
      | null
      | undefined;
    server.ingredients = [
      ...server.ingredients,
      {
        id: Math.max(0, ...server.ingredients.map((item) => item.id)) + 1,
        name: String(line.name),
        category: line.category as RecipeFormIngredient["category"],
        unit,
        noAmount: false,
        coupangQuery: String(line.coupangQuery || line.name),
        nutrition:
          nutrition === null || nutrition === undefined || unit === null
            ? null
            : {
                kcal: Number(nutrition.kcal),
                proteinG: Number(nutrition.proteinG),
                carbG: Number(nutrition.carbG),
                fatG: Number(nutrition.fatG),
                basis: { amount: unit === "g" ? 100 : 1, unit },
              },
        nutritionSource:
          nutrition === null || nutrition === undefined
            ? null
            : String(line.nutritionSource ?? "") || null,
      },
    ];
  }
  const gramsOf = (field: "carbG" | "fatG", current: number | null) => {
    const value = input[field];
    if (value === undefined) return current;
    return value === null || value === "" ? null : Number(value);
  };
  // 만드는 법: 보내지 않으면 그대로, 비우면 없음 (api-v2 5.3 B-5)
  const stepsOf = (current: string | null | undefined) =>
    input.steps === undefined ? (current ?? null) : stepsText || null;
  const fields = {
    name: String(input.name),
    mainProtein: (input.mainProtein ?? null) as RecipeDetail["mainProtein"],
    kcal: Number(input.kcal),
    proteinG: Number(input.proteinG),
  };
  const update = /^\/api\/recipes\/(\d+)$/.exec(path);
  if (method === "PUT" && update !== null) {
    const id = Number(update[1]);
    server.recipes = server.recipes.map((item) => {
      if (item.id !== id) return item;
      const carbG = gramsOf("carbG", item.carbG);
      const fatG = gramsOf("fatG", item.fatG);
      // 둘 중 하나라도 저장된 값과 다르면 추정이 풀린다 (api-v2 5.3)
      const carbFatEstimated =
        item.carbFatEstimated && carbG === item.carbG && fatG === item.fatG;
      return {
        ...item,
        ...fields,
        carbG,
        fatG,
        carbFatEstimated,
        steps: stepsOf(item.steps),
      };
    });
    return { ok: true, recipeId: id };
  }
  const id = Math.max(0, ...server.recipes.map((item) => item.id)) + 1;
  server.recipes = [
    ...server.recipes,
    {
      id,
      slot: input.slot as RecipeDetail["slot"],
      ...fields,
      carbG: gramsOf("carbG", null),
      fatG: gramsOf("fatG", null),
      carbFatEstimated: false,
      isActive: true,
      lines: [],
      steps: stepsOf(null),
    },
  ];
  return { ok: true, recipeId: id };
}

const DEFAULT_SNACK = {
  name: "셰이크 2스쿱 + 바나나",
  kcal: 340,
  proteinG: 50,
};

export function thisWeekOf(server: FakeServer): string {
  return weekStartOf(server.today);
}

/**
 * 재료로 계산 흉내 (api-v2 5.3 B2-27): g 재료는 100 g당 × 분량 ÷ 100, 그 밖은 1단위당 × 분량. 다 더한 뒤 반올림.
 * 분량이 없는 재료와 영양 값이 없는 재료는 빠진 목록으로. 저장하지 않은 새 재료는 그 줄의 값으로.
 */
function estimate(
  server: FakeServer,
  body: BodyInit | null | undefined,
): unknown {
  const { ingredients } = JSON.parse(String(body)) as {
    ingredients: Record<string, unknown>[];
  };
  server.estimateBodies.push(ingredients);
  if (server.failEstimate) return { ok: false, reason: "unexpected" };
  const total = { kcal: 0, proteinG: 0, carbG: 0, fatG: 0 };
  const noAmountIngredients: string[] = [];
  const noNutritionIngredients: string[] = [];
  for (const line of ingredients) {
    const amount = Number(line.amount);
    let name: string;
    let unit: string | null;
    let per: {
      kcal: number;
      proteinG: number;
      carbG: number;
      fatG: number;
    } | null;
    if (line.kind === "new") {
      name = String(line.name);
      unit = (line.unit as string | null) ?? null;
      const value = line.nutrition as Record<string, string> | null | undefined;
      per =
        value === null || value === undefined
          ? null
          : {
              kcal: Number(value.kcal),
              proteinG: Number(value.proteinG),
              carbG: Number(value.carbG),
              fatG: Number(value.fatG),
            };
    } else {
      const found = server.ingredients.find(
        (item) => String(item.id) === String(line.ingredientId),
      );
      if (found === undefined) continue;
      name = found.name;
      unit = found.unit;
      per = found.nutrition;
    }
    if (unit === null) {
      noAmountIngredients.push(name);
      continue;
    }
    if (per === null) {
      noNutritionIngredients.push(name);
      continue;
    }
    const factor = unit === "g" ? amount / 100 : amount;
    total.kcal += per.kcal * factor;
    total.proteinG += per.proteinG * factor;
    total.carbG += per.carbG * factor;
    total.fatG += per.fatG * factor;
  }
  return {
    ok: true,
    estimate: {
      kcal: Math.round(total.kcal),
      proteinG: Math.round(total.proteinG),
      carbG: Math.round(total.carbG),
      fatG: Math.round(total.fatG),
      noAmountIngredients,
      noNutritionIngredients,
    },
  };
}
