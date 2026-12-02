/**
 * designer 검토(7c2bd30) 뒤 다시 찍는 캡처의 시작 상태 (mobile/scripts/captures/ga-review*.yaml, ga-trash.yaml).
 * f3-17과 같은 주(오늘 2026-12-02(수), 11.30 주 확정, 수 점심·일 저녁 두부 김치찌개 두 끼, 목 저녁 연어, 토 저녁 외식)에 더해
 * - 새 재료 "맛술"(분량 없음)을 만들어 상시 재고에서 빼고 월 점심 제육볶음에 넣고, 쿠팡 상품을 저장한다 (분량 없는 살 것 + 저장한 상품 줄, 40.4)
 * - 이번 주에 쓰이지 않은 "오징어볶음 + 밥"을 휴지통으로 (휴지통 칸, 36.4)
 * 앱과 같은 길(서버 주소)로 바꾼다. maestro.sh가 서버(3100)를 띄운 뒤 부른다. 값은 E2E용 로컬 DB에만 생긴다.
 */
import { insertE2eWeekPlan, resetE2eDatabase } from "../../db/e2e/prepare.ts";
import { adminCookie } from "./account-api.ts";

const BASE_URL = "http://127.0.0.1:3100";

async function call<T>(
  cookie: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "expo-origin": "jipbap://",
      Cookie: cookie,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await response.json()) as T & { ok?: boolean };
  if (json.ok !== true) {
    throw new Error(`${method} ${path}: ${JSON.stringify(json)}`);
  }
  return json;
}

await resetE2eDatabase();
await insertE2eWeekPlan({
  weekStart: "2026-11-30",
  status: "confirmed",
  days: {
    mon: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "돼지 목살 구이 + 밥"],
    tue: [
      "소고기 안심 + 밥",
      "셰이크 2스쿱 + 바나나",
      "차돌박이 숙주볶음 + 밥",
    ],
    wed: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "대구 구이 + 밥"],
    thu: ["소고기 등심 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
    fri: [
      "차돌박이 숙주볶음 + 밥",
      "셰이크 2스쿱 + 사과",
      "닭가슴살 스테이크 + 밥",
    ],
    sat: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "eat_out"],
    sun: ["cheat", "셰이크 1스쿱 + 바나나", "두부 김치찌개 + 밥"],
  },
});

type Recipe = {
  meals: string[];
  name: string;
  mainProtein: string | null;
  kcal: number;
  proteinG: number;
  lines: { ingredientId: number; amount: number | null }[];
};
const cookie = await adminCookie();
const list = await call<{
  view: { sections: { recipes: { id: number; name: string }[] }[] };
}>(cookie, "GET", "/api/recipes");
const idOf = (name: string) => {
  const id = list.view.sections
    .flatMap((section) => section.recipes)
    .find((recipe) => recipe.name === name)?.id;
  if (id === undefined) throw new Error(`${name}이 없다`);
  return id;
};
async function updateRecipe(
  id: number,
  change: (recipe: Recipe) => Record<string, unknown>,
) {
  const { view } = await call<{ view: { recipe: Recipe } }>(
    cookie,
    "GET",
    `/api/recipes/${id}`,
  );
  const recipe = view.recipe;
  await call(cookie, "PUT", `/api/recipes/${id}`, {
    meals: recipe.meals,
    name: recipe.name,
    mainProtein: recipe.mainProtein,
    kcal: recipe.kcal,
    proteinG: recipe.proteinG,
    ingredients: recipe.lines.map((line) => ({
      kind: "existing",
      ingredientId: line.ingredientId,
      amount: line.amount,
    })),
    ...change(recipe),
  });
}

// 두부 김치찌개를 두 끼 레시피로
await updateRecipe(idOf("두부 김치찌개 + 밥"), () => ({ twoMeals: true }));

// 맛술: 분량 없는 새 재료 → 상시 재고에서 뺌 → 제육볶음에 → 쿠팡 상품 저장
const created = await call<{ ingredient: { id: number } }>(
  cookie,
  "POST",
  "/api/staples",
  { name: "맛술", category: "veg_seasoning" },
);
const matsul = created.ingredient.id;
await call(cookie, "PUT", `/api/staples/${matsul}`, { isStaple: false });
await updateRecipe(idOf("제육볶음 + 밥"), (recipe) => ({
  ingredients: [
    ...recipe.lines.map((line) => ({
      kind: "existing",
      ingredientId: line.ingredientId,
      amount: line.amount,
    })),
    { kind: "existing", ingredientId: matsul, amount: null },
  ],
}));
await call(cookie, "PUT", `/api/ingredients/${matsul}/coupang-product`, {
  url: "https://www.coupang.com/vp/products/7000000001",
  unitAmount: null,
});

// 휴지통: 이번 주에 쓰이지 않은 오징어볶음
await call(cookie, "PUT", `/api/recipes/${idOf("오징어볶음 + 밥")}/hidden`, {
  hidden: true,
});
console.log(
  "[성공] 묶음 가 검토 캡처 시작 상태: 11.30 주 확정, 두부 김치찌개 두 끼, 맛술(뺌·제육볶음·저장 상품), 오징어볶음 휴지통",
);
