/**
 * 묶음 바 재료 관리 흐름의 시작 상태 (mobile/.maestro/f3-61-2.yaml·f3-63-69.yaml, 캡처 captures/ba-ingredients).
 * 오늘 2026-12-06(일) 고정 서버. 이번 주(11.30) 확정, 월요일 점심 제육볶음·저녁 돼지 목살 구이 (ga-shopping과 같은 주).
 * 앱과 같은 길(서버 주소)로 새 재료 "간장"(g, 100 g당 53 kcal)을 만들어 레시피 셋에 넣는다:
 * 제육볶음 15 g, 돼지 목살 구이 30 g, 연어 구이 10 g(휴지통으로 보냄). 저장 값은 손으로 넣은 지금 값 그대로라
 * 재료를 지우거나 단위를 바꾸면 남은 재료 줄로 다시 계산한 값이 보인다 (api-v3 13장).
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

const cookie = await adminCookie();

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
function idOf(name: string): number {
  const id = list.view.sections
    .flatMap((section) => section.recipes)
    .find((recipe) => recipe.name === name)?.id;
  if (id === undefined) throw new Error(`${name}이 없다`);
  return id;
}

/** 레시피에 재료 줄 하나를 더해 저장한다 (나머지는 지금 값 그대로) */
async function addLine(name: string, line: Record<string, unknown>) {
  const id = idOf(name);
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
    carbG: recipe.carbG,
    fatG: recipe.fatG,
    steps: recipe.steps ?? null,
    ingredients: [
      ...recipe.lines.map((item) => ({
        kind: "existing",
        ingredientId: item.ingredientId,
        amount: item.amount,
      })),
      line,
    ],
  });
}

await addLine("제육볶음 + 밥", {
  kind: "new",
  name: "간장",
  category: "veg_seasoning",
  unit: "g",
  coupangQuery: "",
  amount: "15",
  nutrition: { kcal: "53", proteinG: "7.9", carbG: "4.9", fatG: "0" },
  nutritionSource: "직접 입력",
});
const ingredients = await call<{ view: { id: number; name: string }[] }>(
  cookie,
  "GET",
  "/api/ingredients",
);
const soy = ingredients.view.find((item) => item.name === "간장")?.id;
if (soy === undefined) throw new Error("간장이 만들어지지 않았다");
await addLine("돼지 목살 구이 + 밥", {
  kind: "existing",
  ingredientId: soy,
  amount: 30,
});
await addLine("연어 구이 + 밥", {
  kind: "existing",
  ingredientId: soy,
  amount: 10,
});
await call(cookie, "PUT", `/api/recipes/${idOf("연어 구이 + 밥")}/hidden`, {
  hidden: true,
});
console.log(
  "[성공] 재료 관리 시작 상태: 간장(g)을 제육볶음 15 g·돼지 목살 구이 30 g·연어 구이 10 g(휴지통)이 씀, 11.30 주 확정",
);
