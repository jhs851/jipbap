/**
 * 레시피 화면의 가짜 API (docs/api-v2.md 5.3): 목록·재료·수정용 읽기, 추가·수정·비활성화, 재료로 계산.
 * testing/fake-server.ts의 installFakeServer가 부른다.
 */
import type {
  RecipeDetail,
  RecipeFormIngredient,
} from "../../../../domain/recipe-pool-view.ts";
import { buildRecipeListView } from "../../../../domain/recipe-pool-view.ts";
import { json } from "../../testing/fake-response";
import type { FakeServer } from "../../testing/fake-server";

/** 읽기. 이 화면의 주소가 아니면 null */
export function readRecipeApi(server: FakeServer, url: URL): Response | null {
  if (url.pathname === "/api/recipes") {
    if (server.failRecipes) {
      return json(500, { ok: false, reason: "unexpected" });
    }
    return json(200, {
      ok: true,
      // 끼니별 목표 범위는 서버가 준다 (api-v2 5.3 B2-40, SPEC 2장 고정값). 휴지통의 레시피는 빠진다 (api-v3 6.1)
      view: {
        ...buildRecipeListView(
          server.recipes.filter((recipe) => (recipe.hiddenAt ?? null) === null),
        ),
        targetRanges: server.targetRanges,
      },
    });
  }
  if (url.pathname === "/api/recipes/trash") {
    if (server.failTrash) return json(500, { ok: false, reason: "unexpected" });
    return json(200, { ok: true, view: { recipes: trashOf(server) } });
  }
  const preview = /^\/api\/recipes\/([^/]+)\/hide-preview$/.exec(url.pathname);
  if (preview !== null) {
    if (server.hidePreview === null) {
      return json(500, { ok: false, reason: "unexpected" });
    }
    return json(200, { ok: true, view: server.hidePreview });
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
  return null;
}

/** 쓰기. 이 화면의 주소가 아니면 undefined */
export function writeRecipeApi(
  server: FakeServer,
  method: string,
  path: string,
  body: BodyInit | null | undefined,
): unknown {
  if (method === "POST" && path === "/api/recipes/nutrition-estimate") {
    return estimate(server, body);
  }
  if (method === "POST" && path === "/api/recipes/disliked-check") {
    server.dislikedCheckBodies.push(JSON.parse(String(body)));
    return { ok: true, ...server.dislikedCheck, skipped: null };
  }
  const purge = /^\/api\/recipes\/(\d+)$/.exec(path);
  if (method === "DELETE" && purge !== null) {
    return purgeRecipe(server, Number(purge[1]));
  }
  const hidden = /^\/api\/recipes\/(\d+)\/hidden$/.exec(path);
  if (method === "PUT" && hidden !== null) {
    return setHidden(server, Number(hidden[1]), body);
  }
  if (path.startsWith("/api/recipes")) {
    return writeRecipe(server, method, path, body);
  }
  return undefined;
}

/** 휴지통 줄 (api-v3 6.1·6.2): 숨긴 시각이 늦은 것부터, 같으면 id가 큰 것부터 */
function trashOf(server: FakeServer) {
  return server.recipes
    .filter((recipe) => (recipe.hiddenAt ?? null) !== null)
    .sort(
      (a, b) =>
        String(b.hiddenAt).localeCompare(String(a.hiddenAt)) || b.id - a.id,
    )
    .map((recipe) => ({
      id: recipe.id,
      name: recipe.name,
      meals: recipe.meals ?? [recipe.slot],
      mainProtein: recipe.mainProtein,
      isActive: recipe.isActive,
      twoMeals: recipe.twoMeals ?? false,
      hiddenAt: String(recipe.hiddenAt),
      canPurge: !server.usedRecipeIds.includes(recipe.id),
      ...(recipe.hasBlankAmount === true ? { hasBlankAmount: true } : {}),
    }));
}

/** 숨기기·되살리기 흉내 (api-v3 6.1): 이미 그 상태여도 성공, 숨긴 시각은 처음 그대로 */
function setHidden(
  server: FakeServer,
  id: number,
  body: BodyInit | null | undefined,
): unknown {
  const { hidden } = JSON.parse(String(body)) as { hidden: boolean };
  const recipe = server.recipes.find((item) => item.id === id);
  if (recipe === undefined) return { ok: false, reason: "not_found" };
  const hiddenAt = hidden ? (recipe.hiddenAt ?? server.hideAt) : null;
  server.recipes = server.recipes.map((item) =>
    item === recipe ? { ...item, hiddenAt } : item,
  );
  return { ok: true, hidden };
}

/** 완전 삭제 흉내 (api-v3 6.2) */
function purgeRecipe(server: FakeServer, id: number): unknown {
  const recipe = server.recipes.find((item) => item.id === id);
  if (recipe === undefined) return { ok: false, reason: "not_found" };
  if ((recipe.hiddenAt ?? null) === null) {
    return { ok: false, reason: "not_in_trash" };
  }
  if (server.usedRecipeIds.includes(id)) {
    return { ok: false, reason: "recipe_in_use" };
  }
  server.recipes = server.recipes.filter((item) => item !== recipe);
  return { ok: true };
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
  // 끼니 (api-v3 5.2): meals를 보내면 그 끼니, 수정에서 생략하면 그대로
  const meals = Array.isArray(input.meals)
    ? (input.meals as RecipeDetail["meals"] & {})
    : undefined;
  const fields = {
    ...(meals === undefined
      ? {}
      : { meals, slot: meals[0] as RecipeDetail["slot"] }),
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
      slot: (input.slot ?? "lunch") as RecipeDetail["slot"],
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
  const blankAmountIngredients: string[] = [];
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
    // 분량 빈 줄(amountBlank, api-v3 13.5)을 비운 채 보내면 분량 없는 줄과 같은 목록으로 빠진다
    const blank =
      line.amountBlank === true &&
      (line.amount === null || line.amount === undefined || line.amount === "");
    if (unit === null || blank) {
      noAmountIngredients.push(name);
      // 단위가 있는데 비운 줄은 분량 빔 목록에도 (api-v3 17.4)
      if (unit !== null && unit !== "none") blankAmountIngredients.push(name);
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
      ...(server.estimateWithoutBlank ? {} : { blankAmountIngredients }),
      noNutritionIngredients,
    },
  };
}
