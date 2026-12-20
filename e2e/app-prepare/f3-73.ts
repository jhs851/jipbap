/**
 * F3-73 캡처(mobile/scripts/captures/f3-73-*.yaml)의 시작 상태 — 바-11 계산 예(docs/tickets-v3.md, design-v3 54.19)에 가깝게.
 * F2-08 시작 상태(2026-11-30 주 확정) 위에 서버 주소로(앱과 같은 요청이라 서버 규칙을 그대로 거친다):
 * - E2E 계정의 자동 담기를 켜고 쿠팡 위험 안내에 동의 → 장보기 autoCart "on"
 * - 상품 저장: 목살·두부(일반), 김치·단백질 파우더·고추장·올리브유(상시 재고). 다진마늘, 소금·후추는 저장하지 않는다
 * - 고추장은 집에 있음
 * 올리브유의 "오늘 이 아이폰에서 담음"은 기기 파일이라 여기서 만들 수 없다(그래서 캡처에서는 올리브유도 0인 줄이다).
 * 값은 모두 E2E용 로컬 DB의 개발 전용 값이고, 쿠팡 주소는 실제로 열지 않는다(웹뷰 네이티브 없는 시뮬레이터 앱).
 */
import { AUTO_CART_CONSENT_VERSION } from "../../domain/auto-cart-consent-versions.ts";
import { adminCookie } from "./account-api.ts";

await import("./f2-08.ts");

const BASE_URL = "http://127.0.0.1:3100";
const WEEK = "2026-11-30";

async function call(
  method: string,
  path: string,
  cookie: string,
  body?: unknown,
): Promise<unknown> {
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "expo-origin": "jipbap://",
      Cookie: cookie,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    throw new Error(
      `${method} ${path}: ${response.status} ${await response.text()}`,
    );
  }
  const result = (await response.json()) as { ok?: boolean };
  // 거절도 200으로 온다 (data/coupang-products.ts) — ok가 false면 멈춘다
  if (result.ok === false) {
    throw new Error(`${method} ${path}: ${JSON.stringify(result)}`);
  }
  return result;
}

const cookie = await adminCookie();
const users = (await call("GET", "/api/admin/users", cookie)) as {
  view: { userId: string; isSelf: boolean }[];
};
const self = users.view.find((user) => user.isSelf);
if (self === undefined) throw new Error("E2E 계정 줄을 찾지 못함");
await call("PUT", `/api/admin/users/${self.userId}/features`, cookie, {
  autoCartEnabled: true,
});
await call("POST", "/api/extension/auto-cart-consent", cookie, {
  version: AUTO_CART_CONSENT_VERSION,
});

const shopping = (await call(
  "GET",
  `/api/weeks/${WEEK}/shopping-list`,
  cookie,
)) as {
  view: {
    list: {
      categories: { items: { ingredientId: number; name: string }[] }[];
    } | null;
  };
};
const items = shopping.view.list?.categories.flatMap((c) => c.items) ?? [];
function idOf(name: string): number {
  const found = items.find((item) => item.name === name);
  if (found === undefined) throw new Error(`장보기에 없음: ${name}`);
  return found.ingredientId;
}

const SAVES: { name: string; product: number; unitAmount: number | null }[] = [
  { name: "목살", product: 7001, unitAmount: 500 },
  { name: "두부", product: 7002, unitAmount: 1 },
  { name: "김치", product: 7010, unitAmount: null },
  // 단위(스쿱)가 있는 상시 재고라 서버는 1개의 양을 받는다. 앱은 재고 확인 줄에서 이 값을 쓰지 않는다(★33, 495행 Q3 A)
  { name: "단백질 파우더", product: 7004, unitAmount: 30 },
  { name: "고추장", product: 7011, unitAmount: null },
  { name: "올리브유", product: 7012, unitAmount: null },
];
for (const save of SAVES) {
  await call(
    "PUT",
    `/api/ingredients/${idOf(save.name)}/coupang-product`,
    cookie,
    {
      url: `https://www.coupang.com/vp/products/${save.product}`,
      unitAmount: save.unitAmount,
      productName: `${save.name} 시험 상품`,
    },
  );
}
await call(
  "PUT",
  `/api/weeks/${WEEK}/shopping-checks/${idOf("고추장")}`,
  cookie,
  {
    haveAtHome: true,
  },
);
console.log(
  "[성공] F3-73 시작 상태: 자동 담기 켜짐·동의, 상품 저장 6개(상시 재고 4), 고추장 집에 있음",
);
