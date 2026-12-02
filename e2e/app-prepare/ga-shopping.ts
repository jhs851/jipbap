/**
 * 묶음 가 장보기·레시피 보기 캡처의 시작 상태 (mobile/scripts/captures/ga-shopping.yaml, F3-21·F3-23·F3-24).
 * 오늘 2026-12-06(일) 고정 서버. 이번 주(11.30) 확정, 월요일 점심 제육볶음 (f2-08과 같은 주).
 * 앱과 같은 길(서버 주소)로: 새 재료 "맛술"(분량 없음)을 만들어 상시 재고에서 빼고, 제육볶음에 맛술(분량 없음)과
 * 새 ml 재료 "참기름" 15 ml를 더한다 → 장보기에 맛술 분량 없는 살 것 줄과 "참기름 15 ml", 레시피 보기에 ml·분량 없음 줄.
 * maestro.sh가 서버(3100)를 띄운 뒤 부른다. 값은 E2E용 로컬 DB에만 생긴다.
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
    wed: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "eat_out"],
    thu: ["차돌박이 숙주볶음 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
    fri: ["소고기 등심 + 밥", "셰이크 2스쿱 + 사과", "닭가슴살 스테이크 + 밥"],
    sat: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
    sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
  },
});

// 지난 주(11.23): 레시피 보기의 지난 주 "…" (F3-23 9번), 월요일 저녁은 외식
await insertE2eWeekPlan({
  weekStart: "2026-11-23",
  status: "confirmed",
  days: {
    mon: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "eat_out"],
    tue: [
      "소고기 안심 + 밥",
      "셰이크 2스쿱 + 바나나",
      "차돌박이 숙주볶음 + 밥",
    ],
    wed: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "대구 구이 + 밥"],
    thu: ["차돌박이 숙주볶음 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
    fri: ["소고기 등심 + 밥", "셰이크 2스쿱 + 사과", "닭가슴살 스테이크 + 밥"],
    sat: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
    sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
  },
});

const cookie = await adminCookie();
const created = await call<{ ingredient: { id: number } }>(
  cookie,
  "POST",
  "/api/staples",
  { name: "맛술", category: "veg_seasoning" },
);
const matsul = created.ingredient.id;
await call(cookie, "PUT", `/api/staples/${matsul}`, { isStaple: false });

type Recipe = {
  id: number;
  name: string;
  meals: string[];
  mainProtein: string | null;
  kcal: number;
  proteinG: number;
  carbG: number | null;
  fatG: number | null;
  steps?: string | null;
  lines: { ingredientId: number; amount: number | null }[];
};
const list = await call<{
  view: { sections: { recipes: { id: number; name: string }[] }[] };
}>(cookie, "GET", "/api/recipes");
const jeyukId = list.view.sections
  .flatMap((section) => section.recipes)
  .find((recipe) => recipe.name === "제육볶음 + 밥")?.id;
if (jeyukId === undefined) throw new Error("제육볶음이 없다");
const { view } = await call<{ view: { recipe: Recipe } }>(
  cookie,
  "GET",
  `/api/recipes/${jeyukId}`,
);
const recipe = view.recipe;
await call(cookie, "PUT", `/api/recipes/${jeyukId}`, {
  meals: recipe.meals,
  name: recipe.name,
  mainProtein: recipe.mainProtein,
  kcal: recipe.kcal,
  proteinG: recipe.proteinG,
  ingredients: [
    ...recipe.lines.map((line) => ({
      kind: "existing",
      ingredientId: line.ingredientId,
      amount: line.amount,
    })),
    { kind: "existing", ingredientId: matsul, amount: null },
    {
      kind: "new",
      name: "참기름",
      category: "veg_seasoning",
      unit: "ml",
      coupangQuery: "",
      amount: "15",
      nutrition: null,
      nutritionSource: "",
    },
  ],
});
console.log(
  "[성공] 묶음 가 장보기 시작 상태: 맛술(상시 재고에서 뺌)·참기름 15 ml가 든 제육볶음, 11.30 주 확정",
);
