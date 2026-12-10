/**
 * 열린 쿠팡 상품 화면의 상품 이름 (F3-50, F3-51 저장과 같은 자리).
 *
 * 읽는 자리 (리더십 결정, Q-F50-1, stack-v2 E.15.13): 화면에 하나뿐인 `h1.product-title`의 글자.
 * 받은 실제 HTML(`~/jipbap-coupang-html/` g-open·g-tab·egg-open, stack-v2 E.14.8)에서 상품 이름은 이 h1 하나다.
 * 같은 주소에서 크기 탭을 누르면 이 글자가 그 크기의 상품 이름으로 바뀐다(등심 200g "…등심 구이용 (냉장), 200g, 1개" →
 * 1kg "…**실속** 등심 구이용 (냉장), 1kg, 1개"). 그래서 이름은 **상품 화면이 그려진 직후, 아무것도 누르기 전**에만 읽고 견준다.
 *
 * 맞추기는 서버와 같은 `normalizeCoupangProductName`(공백 맞춤·앞뒤 공백 뺌, 1~300자, 제어 문자 없음)이고, 같음은 맞춘 글자가 똑같을 때다.
 * h1이 없거나 둘 이상이거나 맞춘 값이 없으면 null(읽지 못함 — 담지 않는다, F3-50 4번).
 *
 * 읽는 범위 (F3-50 7번): 이 h1의 글자만. 가격·리뷰·재고는 읽지 않는다. 누르지 않는다.
 */
import { normalizeCoupangProductName } from "../../../domain/coupang-product.ts";

const PRODUCT_TITLE_SELECTOR = "h1.product-title";

export function readProductName(doc: Document): string | null {
  const titles = doc.querySelectorAll(PRODUCT_TITLE_SELECTOR);
  if (titles.length !== 1) return null;
  return normalizeCoupangProductName(titles[0]?.textContent ?? "");
}

/** 저장한 이름과 열린 이름이 같은 상품인가. 저장한 이름도 같은 규칙으로 맞춰 견준다(서버가 이미 맞춘 값이어도) */
export function isSameProductName(saved: string, opened: string): boolean {
  return normalizeCoupangProductName(saved) === opened;
}
