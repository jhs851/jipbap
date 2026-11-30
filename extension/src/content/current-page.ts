/**
 * 지금 탭이 쿠팡 상품 화면인지, 그 상품이 저장한 상품인지 (design-v2 20.6). 탭 주소만 본다 (Q-EXT4).
 * 같은 상품인지는 서버가 저장할 때 맞추는 모양(domain/coupang-product.ts)으로 바꿔 비교한다.
 */
import { normalizeCoupangProductUrl } from "../../../domain/coupang-product.ts";
import { isProductPage } from "../coupang-pages.ts";

export function currentPageIsProduct(href: string): boolean {
  return isProductPage(href);
}

export function currentPageIsSavedProduct(
  href: string,
  savedUrl: string,
): boolean {
  const current = normalizeCoupangProductUrl(href);
  return current !== null && current === savedUrl;
}
