/**
 * 앱 Maestro 흐름 F2-44(mobile/.maestro/f2-44-1-3.yaml)의 시작 상태. 순서는 mobile/README.md.
 * F2-08과 같은 확정 주(2026-11-30)에, 목살에만 쿠팡 상품을 저장해 둔다 (PC 확장이 부르는 PUT, api-v2 5.5).
 * 서버(포트 3100)가 떠 있어야 한다 (상품 저장은 서버 API로 한다). 세션이 있어야 하므로 E2E 계정으로 로그인한 쿠키를 싣는다 (api-v3 1장).
 */
import { adminCookie } from "./account-api.ts";
import "./f2-08.ts";

const BASE = "http://127.0.0.1:3100";
const session = { Cookie: await adminCookie(), "expo-origin": "jipbap://" };
const list = (await (
  await fetch(`${BASE}/api/weeks/2026-11-30/shopping-list`, {
    headers: session,
  })
).json()) as {
  view: {
    list: { categories: { items: { ingredientId: number; name: string }[] }[] };
  };
};
const moksal = list.view.list.categories
  .flatMap((category) => category.items)
  .find((item) => item.name === "목살");
if (moksal === undefined) throw new Error("목살 품목이 없습니다");
const saved = await (
  await fetch(
    `${BASE}/api/ingredients/${moksal.ingredientId}/coupang-product`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...session },
      body: JSON.stringify({
        url: "https://www.coupang.com/vp/products/7335597976?itemId=18803396809&vendorItemId=85944620455",
        unitAmount: 500,
      }),
    },
  )
).json();
if (saved.ok !== true)
  throw new Error(`상품 저장 실패: ${JSON.stringify(saved)}`);
console.log("[성공] F2-44 시작 상태: F2-08 + 목살에 쿠팡 상품 저장");
