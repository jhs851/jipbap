/**
 * 앱 Maestro 흐름 QA3-01 1·5번(mobile/.maestro/qa3-01-1-5.yaml)의 시작 상태. 오늘 2026-12-08(화) 고정 서버. 순서는 mobile/README.md.
 * 같은 아이폰에서 X 로그아웃 → Y 로그인 뒤 Y의 네 탭에 X의 것("QA엑스…")이 하나도 보이지 않는지 본다.
 *
 * - X = E2E 관리자 계정. 레시피 "QA엑스레시피"(새 재료 "QA엑스재료")를 서버 주소로 추가하고,
 *   12-07 주를 확정(화요일 저녁이 QA엑스레시피라 식단·장보기·위젯에 X 표시가 들어감), 싫어하는 재료 "QA엑스싫어함 오이".
 * - Y = 이메일 신청(qa-y@example.com, 비밀번호는 account-api.ts의 CAPTURE_PASSWORD) 뒤 X가 승인. 식단 없음, 싫어하는 재료 "QA와이싫어함 가지".
 * 값은 모두 개발 전용이고 E2E용 로컬 DB에만 생긴다. 서버 쪽 두 계정 섞임 검사는 scripts/mixing-e2e/run.ts.
 */
import { insertE2eWeekPlan, resetE2eDatabase } from "../../db/e2e/prepare.ts";
import { E2E_SERVER_BASE_URL } from "../../db/e2e/server-env.ts";
import { adminCookie, applyWithEmail, approve } from "./account-api.ts";

async function send(
  cookie: string,
  method: string,
  path: string,
  body: unknown,
): Promise<Record<string, unknown>> {
  const response = await fetch(`${E2E_SERVER_BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "expo-origin": "jipbap://",
      Cookie: cookie,
    },
    body: JSON.stringify(body),
  });
  const json = (await response.json()) as Record<string, unknown>;
  if (!response.ok || json.ok !== true) {
    throw new Error(
      `${method} ${path}: ${response.status} ${JSON.stringify(json)}`,
    );
  }
  return json;
}

await resetE2eDatabase();
const x = await adminCookie();
const ingredients = (await (
  await fetch(`${E2E_SERVER_BASE_URL}/api/ingredients`, {
    headers: { Cookie: x, "expo-origin": "jipbap://" },
  })
).json()) as { view: { id: number; name: string }[] };
const chicken = ingredients.view.find((i) => i.name === "닭가슴살");
if (chicken === undefined) throw new Error("X의 닭가슴살이 없다");
await send(x, "POST", "/api/recipes", {
  slot: "dinner",
  name: "QA엑스레시피",
  mainProtein: "chicken",
  kcal: 700,
  proteinG: 60,
  ingredients: [
    { kind: "existing", ingredientId: chicken.id, amount: 200 },
    {
      kind: "new",
      name: "QA엑스재료",
      category: "veg_seasoning",
      unit: "g",
      coupangQuery: "",
      amount: 50,
    },
  ],
});
await send(x, "PUT", "/api/settings/disliked-ingredients", {
  text: "QA엑스싫어함 오이",
});
// 레시피 주인이 X 한 명일 때 넣는다 (Y가 승인되면 주인이 둘이 된다)
await insertE2eWeekPlan({
  weekStart: "2026-12-07",
  status: "confirmed",
  days: {
    mon: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "돼지 목살 구이 + 밥"],
    tue: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", "QA엑스레시피"],
    wed: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "eat_out"],
    thu: ["차돌박이 숙주볶음 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
    fri: ["소고기 등심 + 밥", "셰이크 2스쿱 + 사과", "닭가슴살 스테이크 + 밥"],
    sat: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
    sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
  },
});

const y = await applyWithEmail("QA와이", "qa-y@example.com");
await approve(x, "qa-y@example.com");
await send(y, "PUT", "/api/settings/disliked-ingredients", {
  text: "QA와이싫어함 가지",
});
console.log(
  "[성공] QA3-01 1·5번 시작 상태: X 12-07 주 확정(화 저녁 QA엑스레시피), Y 승인·식단 없음",
);
