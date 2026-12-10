/**
 * 처음 담은 상품의 이름 기억 (B3-55 3번, A-1, api-v3 12.4 `POST /api/ingredients/{id}/coupang-product/name` `{ url, productName }`).
 *
 * 담기 회가 끝나 결과 목록을 보일 때 "처음 담음" 줄마다 한 번씩 부른다 — 담는 동안에는 서버를 부르지 않는다(F3-48 11번).
 * 서버는 저장한 주소가 같고 이름이 비었을 때만 적는다(`remembered`). 실패해도 결과 목록은 그대로이고 다시 하지 않는다
 * (다음 "모두 담기"에서 다시 "처음 담음"이 될 뿐이다).
 */
import type { RememberCoupangProductNameResult } from "../../../domain/coupang-product.ts";
import { requestApi } from "../api/request-api";

type Rejected = Extract<RememberCoupangProductNameResult, { ok: false }>;

export async function rememberCoupangProductNames(
  names: readonly { ingredientId: number; url: string; productName: string }[],
): Promise<void> {
  for (const { ingredientId, url, productName } of names) {
    await requestApi<{ ok: true; remembered: boolean }, Rejected>(
      `/api/ingredients/${ingredientId}/coupang-product/name`,
      {
        method: "POST",
        body: { url, productName },
        rejectionReasons: [
          "invalid_input",
          "invalid_product_url",
          "invalid_product_name",
          "unknown_ingredient",
        ],
      },
    );
  }
}
