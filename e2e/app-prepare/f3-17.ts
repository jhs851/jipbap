/**
 * F3-17 남은 끼니 고르기 흐름의 시작 상태 (mobile/.maestro/f3-17-1.yaml).
 * 오늘 2026-12-02(수) 고정 서버. 이번 주(11.30) 확정. 처음 끼니는 수요일 점심 "두부 김치찌개 + 밥"(두 끼),
 * 목요일 저녁 "연어 구이 + 밥"(이 주에 한 번뿐이라 장보기에서 연어가 빠지는지 볼 수 있다), 토요일 저녁 외식,
 * 일요일 저녁도 두부 김치찌개(그 주의 마지막 칸이라 넣을 칸이 없음, F3-17 8번).
 * 앱과 같은 길(서버 주소)로 두부 김치찌개를 두 끼 레시피로 바꾼다. maestro.sh가 서버(3100)를 띄운 뒤 부른다. 값은 E2E용 로컬 DB에만 생긴다.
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
const tofuId = list.view.sections
  .flatMap((section) => section.recipes)
  .find((recipe) => recipe.name === "두부 김치찌개 + 밥")?.id;
if (tofuId === undefined) throw new Error("두부 김치찌개가 없다");
const { view } = await call<{ view: { recipe: Recipe } }>(
  cookie,
  "GET",
  `/api/recipes/${tofuId}`,
);
const recipe = view.recipe;
await call(cookie, "PUT", `/api/recipes/${tofuId}`, {
  meals: recipe.meals,
  name: recipe.name,
  mainProtein: recipe.mainProtein,
  kcal: recipe.kcal,
  proteinG: recipe.proteinG,
  twoMeals: true,
  ingredients: recipe.lines.map((line) => ({
    kind: "existing",
    ingredientId: line.ingredientId,
    amount: line.amount,
  })),
});
console.log(
  "[성공] F3-17 시작 상태: 11.30 주 확정, 수 점심·일 저녁 두부 김치찌개(두 끼), 목 저녁 연어 구이, 토 저녁 외식",
);
