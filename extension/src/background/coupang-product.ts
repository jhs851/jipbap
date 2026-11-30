/**
 * 품목의 쿠팡 상품 저장·지우기 (F2-38, B2-23, design-v2 20.6, Q-EXT4).
 * 주소는 콘텐츠 스크립트가 보내지 않는다. 서비스 워커가 메시지를 보낸 탭의 주소(sender.tab.url)를 쓴다 (탭 주소만 읽는다).
 */
import type {
  RemoveCoupangProductResult,
  SaveCoupangProductResult,
} from "../../../domain/coupang-product.ts";
import type { RemoveProductResult, SaveProductResult } from "../messages.ts";
import { type RequestApiDeps, requestApi } from "./request-api.ts";

type SaveRejection = Extract<SaveCoupangProductResult, { ok: false }>;
type RemoveRejection = Extract<RemoveCoupangProductResult, { ok: false }>;

const SAVE_REJECTIONS: readonly SaveRejection["reason"][] = [
  "invalid_input",
  "invalid_product_url",
  "invalid_unit_amount",
  "unknown_ingredient",
];
const REMOVE_REJECTIONS: readonly RemoveRejection["reason"][] = [
  "invalid_input",
  "unknown_ingredient",
];

function productPath(ingredientId: number): string {
  return `/api/ingredients/${ingredientId}/coupang-product`;
}

export async function saveCoupangProduct(
  deps: RequestApiDeps,
  ingredientId: number,
  tabUrl: string,
  unitAmount: number | null,
): Promise<SaveProductResult> {
  const result = await requestApi<
    Extract<SaveCoupangProductResult, { ok: true }>,
    SaveRejection
  >(productPath(ingredientId), deps, {
    method: "PUT",
    body: { url: tabUrl, unitAmount },
    rejectionReasons: SAVE_REJECTIONS,
  });
  if (result.kind === "success") return { kind: "saved" };
  if (result.kind === "rejected") {
    const { reason } = result.body;
    if (reason === "invalid_product_url" || reason === "invalid_unit_amount") {
      return { kind: "rejected", reason };
    }
  }
  // invalid_input·unknown_ingredient는 화면이 막을 수 없는 경우라 예상 못 한 오류로 둔다
  return { kind: "unexpected" };
}

export async function removeCoupangProduct(
  deps: RequestApiDeps,
  ingredientId: number,
): Promise<RemoveProductResult> {
  const result = await requestApi<{ ok: true }, RemoveRejection>(
    productPath(ingredientId),
    deps,
    { method: "DELETE", rejectionReasons: REMOVE_REJECTIONS },
  );
  return result.kind === "success"
    ? { kind: "removed" }
    : { kind: "unexpected" };
}
