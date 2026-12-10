/**
 * 앱 웹뷰에서 고른 쿠팡 상품 저장·지우기 (F3-51 1번, B3-55, docs/api-v3.md 12장).
 * `PUT /api/ingredients/{id}/coupang-product` `{ url, unitAmount, productName }`, `DELETE` 같은 주소.
 * 항목 거절은 HTTP 200 `{ ok: false, reason }`이다. 401은 requestApi가 로그인 끝남으로 처리한다.
 */
import type {
  RemoveCoupangProductResult,
  SaveCoupangProductResult,
} from "../../../domain/coupang-product.ts";
import { type ApiResult, requestApi } from "../api/request-api";

type SaveRejected = Extract<SaveCoupangProductResult, { ok: false }>;
type RemoveRejected = Extract<RemoveCoupangProductResult, { ok: false }>;

export function saveCoupangProduct(
  ingredientId: number,
  body: { url: string; unitAmount: number | null; productName: string },
): Promise<
  ApiResult<Extract<SaveCoupangProductResult, { ok: true }>, SaveRejected>
> {
  return requestApi(`/api/ingredients/${ingredientId}/coupang-product`, {
    method: "PUT",
    body,
    rejectionReasons: [
      "invalid_input",
      "invalid_product_url",
      "invalid_unit_amount",
      "invalid_product_name",
      "unknown_ingredient",
    ],
  });
}

export function removeCoupangProduct(
  ingredientId: number,
): Promise<ApiResult<{ ok: true }, RemoveRejected>> {
  return requestApi(`/api/ingredients/${ingredientId}/coupang-product`, {
    method: "DELETE",
    rejectionReasons: ["invalid_input", "unknown_ingredient"],
  });
}
