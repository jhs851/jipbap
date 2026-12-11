/**
 * 재료 관리 화면 테스트의 가짜 API (docs/api-v3.md 13.2~13.4). installFakeServer가 놓은 fetch 위에 씌운다:
 * `/api/ingredients/manage`와 `/api/ingredients/{id}…`만 여기서 답하고 나머지는 원래 가짜 서버로 넘긴다.
 * 답은 테스트가 정한 값 그대로다 (계산은 서버 몫이라 흉내 내지 않는다).
 */
import type {
  ChangeIngredientUnitResult,
  DeleteIngredientResult,
  IngredientDeletePreview,
  IngredientDetailView,
  IngredientManageItem,
  RecipeImpact,
  UnitChangePreview,
} from "../../../../domain/ingredient-manage.ts";
import { json } from "../../testing/fake-response";

export type FakeIngredientApi = {
  list: IngredientManageItem[];
  /** 재료 화면. 없으면 not_found */
  details: Record<number, IngredientDetailView>;
  /** 지우기 미리 보기. null이면 500 */
  deletePreview: IngredientDeletePreview | null;
  /** 단위 미리 보기 (단위 값마다, 분량 없음은 "none"). 없으면 500 */
  unitPreviews: Record<string, UnitChangePreview>;
  /** 지우기 답. "network"면 닿지 못함 */
  deleteReply: DeleteIngredientResult | "network";
  unitReply: ChangeIngredientUnitResult | "network";
  /** 지우기·단위 바꾸기가 성공한 뒤 서버 상태를 바꾼다 (목록·재료 화면 다시 읽기를 보기 위해) */
  afterWrite: ((kind: "delete" | "unit") => void) | null;
  calls: string[];
  unitBodies: unknown[];
};

export function createFakeIngredientApi(): FakeIngredientApi {
  return {
    list: [],
    details: {},
    deletePreview: null,
    unitPreviews: {},
    deleteReply: { ok: true, recalculatedCount: 0, keptCount: 0 },
    unitReply: {
      ok: true,
      changed: true,
      unit: "ml",
      recipeCount: 0,
      recalculatedCount: 0,
      keptCount: 0,
    },
    afterWrite: null,
    calls: [],
    unitBodies: [],
  };
}

/** 이미 놓인 가짜 fetch 위에 재료 관리 주소를 더한다 */
export function installFakeIngredientApi(api: FakeIngredientApi): void {
  const base = globalThis.fetch;
  globalThis.fetch = jest.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      const path = url.pathname;
      if (path === "/api/ingredients/manage") {
        api.calls.push(`${method} ${path}`);
        return json(200, { ok: true, view: { ingredients: api.list } });
      }
      const match = /^\/api\/ingredients\/(\d+)(\/[a-z-]+)?$/.exec(path);
      if (match === null) return base(input, init);
      api.calls.push(`${method} ${path}${url.search}`);
      const id = Number(match[1]);
      const rest = match[2] ?? "";
      if (rest === "" && method === "GET") {
        const detail = api.details[id];
        return json(
          200,
          detail === undefined
            ? { ok: false, reason: "not_found" }
            : { ok: true, view: detail },
        );
      }
      if (rest === "/delete-preview") {
        return api.deletePreview === null
          ? json(500, { ok: false, reason: "unexpected" })
          : json(200, { ok: true, view: api.deletePreview });
      }
      if (rest === "/unit-preview") {
        const preview = api.unitPreviews[url.searchParams.get("unit") ?? ""];
        return preview === undefined
          ? json(500, { ok: false, reason: "unexpected" })
          : json(200, { ok: true, view: preview });
      }
      if (rest === "" && method === "DELETE") {
        if (api.deleteReply === "network") throw new TypeError("network");
        if (api.deleteReply.ok) api.afterWrite?.("delete");
        return json(200, api.deleteReply);
      }
      if (rest === "/unit" && method === "PUT") {
        api.unitBodies.push(JSON.parse(String(init?.body)));
        if (api.unitReply === "network") throw new TypeError("network");
        if (api.unitReply.ok) api.afterWrite?.("unit");
        return json(200, api.unitReply);
      }
      return base(input, init);
    },
  ) as typeof fetch;
}

/** 레시피 영향 한 칸. 값을 적지 않으면 한 끼 레시피, 다시 계산함 */
export function impact(
  value: Pick<RecipeImpact, "id" | "name" | "lineBefore" | "lineAfter"> &
    Partial<RecipeImpact> & {
      kcal: [number, number];
      protein: [number, number];
    },
): RecipeImpact {
  const { kcal, protein, ...rest } = value;
  const twoMeals = rest.twoMeals ?? false;
  const half = (n: number) => (twoMeals ? n / 2 : n);
  return {
    meals: ["lunch"],
    mainProtein: "pork",
    twoMeals,
    isActive: true,
    inTrash: false,
    recalculated: true,
    before: { kcal: kcal[0], proteinG: protein[0], carbG: null, fatG: null },
    after: { kcal: kcal[1], proteinG: protein[1], carbG: null, fatG: null },
    beforePerMeal: { kcal: half(kcal[0]), proteinG: half(protein[0]) },
    afterPerMeal: { kcal: half(kcal[1]), proteinG: half(protein[1]) },
    zeroIngredients: [],
    ...rest,
  };
}
