/**
 * 재료별로 저장해 둔 쿠팡 상품 (B2-23)과 쿠팡 확장이 수량 칸에 넣을 수 (B2-34). v2 Q20 B, Q60, Q-EXT4.
 *
 * - 상품은 쿠팡 PC 확장과 앱 웹뷰(묶음 라 F3-51, 394행 ①)에서 저장한다. 받는 것은 상품 화면의 주소와 1개의 양이고,
 *   앱 웹뷰는 상품 이름도 함께 보낸다(B3-55, 394행 ② Q-V3-45 A — SPEC 270행 "상품명은 읽지 않는다"의 예외).
 * - 주소는 한 모양으로 맞춰 저장한다: `https://www.coupang.com/vp/products/{상품 번호}` 뒤에
 *   있으면 `?itemId=…&vendorItemId=…`(이 순서). 그 밖의 추적 값과 `#…`은 버린다. 같은 상품이면 같은 값이 된다 (B2-23 6번).
 * - 채울 수량은 g 품목이면 "1개의 양 × 개수 ≥ 필요량의 90%"인 가장 작은 개수, 그 밖의 단위는 올림. 0은 없다 (Q60, Q55와 같은 기준).
 *
 * 순수한 값과 함수만 둔다. DB도 Next.js도 import하지 않는다.
 */
import { type IngredientUnit, isMeasuredUnit } from "./ingredient.ts";

/** 받는 주소의 최대 길이 (글자 수). 쿠팡 상품 주소는 추적 값이 붙어도 수백 글자다. */
export const COUPANG_PRODUCT_URL_MAX_LENGTH = 2048;

/** 상품 1개의 양의 상한. DB 칸이 numeric(7,2)라 그 안에 든다. 100 kg·10만 개를 넘는 상품은 없다고 본다. */
export const UNIT_AMOUNT_MAX = 99999.99;

/** 상품 이름의 최대 길이 (글자 수, normalizeCoupangProductName 뒤). 쿠팡 상품 이름의 실제 상한은 미확인이라 넉넉히 둔다(B3-55). */
export const COUPANG_PRODUCT_NAME_MAX_LENGTH = 300;

/**
 * 저장해 둔 상품. unitAmount는 그 재료의 단위로 적은 상품 1개의 양이고, 단위가 없는 재료(김치 등)는 null이다.
 * productName (B3-55): 저장할 때 앱 웹뷰가 읽은 상품 이름(normalizeCoupangProductName 모양). 이름 없이 저장한 상품
 * (PC 확장, B3-55 전에 저장한 줄)은 null이다 — 지어 채우지 않는다(A-1).
 */
export type SavedCoupangProduct = {
  url: string;
  unitAmount: number | null;
  productName: string | null;
};

/**
 * 장보기 품목에 붙는 저장한 상품 (B2-23 1번, B2-34). 저장하지 않은 재료는 품목의 coupangProduct가 null이다.
 * fillQuantity: 확장이 쿠팡 수량 칸에 넣을 수. 상시 재고 품목("재고 확인")은 null이다 (확장은 상품 화면만 연다, B2-34 4번).
 * productName: 서버는 늘 보낸다(이름이 없으면 null, B3-55 2번). 타입에서 칸을 생략할 수 있게 둔 것은 B3-55 전 서버의 응답(칸 없음)을
 * 앱이 받아도 타입이 맞게 하려는 것이다 — 앱은 없음(undefined)을 null과 같이 본다(docs/api-v3.md 12.3).
 */
export type ShoppingCoupangProduct = Omit<
  SavedCoupangProduct,
  "productName"
> & {
  productName?: string | null;
  fillQuantity: number | null;
};

export type SaveCoupangProductResult =
  | { ok: true; product: SavedCoupangProduct }
  | {
      ok: false;
      reason:
        | "invalid_input"
        | "invalid_product_url"
        | "invalid_unit_amount"
        | "invalid_product_name"
        | "unknown_ingredient";
    };

/**
 * 이름이 없는 저장한 상품에 처음 담을 때 열린 이름을 기억한 결과 (B3-55 3번, A-1, docs/api-v3.md 12.4).
 * remembered: 이름을 적었으면 true. 이미 이름이 있음·저장한 상품이 없음·저장한 주소가 보낸 주소와 다름이면 false이고 아무것도 바꾸지 않는다.
 */
export type RememberCoupangProductNameResult =
  | { ok: true; remembered: boolean }
  | {
      ok: false;
      reason:
        | "invalid_input"
        | "invalid_product_url"
        | "invalid_product_name"
        | "unknown_ingredient";
    };

export type RemoveCoupangProductResult =
  | { ok: true }
  | { ok: false; reason: "invalid_input" | "unknown_ingredient" };

/** 쿠팡 상품 화면이 열리는 호스트. PC, 모바일, www 없는 주소. */
const PRODUCT_HOSTS = new Set([
  "www.coupang.com",
  "m.coupang.com",
  "coupang.com",
]);

/** `/vp/products/123`(PC), `/vm/products/123`(모바일). 끝의 `/` 하나는 받는다. 상품 번호는 0으로 시작하지 않는 숫자다. */
const PRODUCT_PATH = /^\/(?:vp|vm)\/products\/([1-9][0-9]{0,19})\/?$/;

const OPTION_ID = /^[1-9][0-9]{0,19}$/;

/** 지키는 상품 선택 값. 이 순서로 다시 붙인다. 쿠팡이 같은 상품의 옵션(용량·판매자)을 가리는 값이다. */
const KEPT_PARAMS = ["itemId", "vendorItemId"] as const;

/**
 * 쿠팡 상품 주소를 저장할 모양으로 맞춘다. 상품 주소가 아니면 null이다 (B2-23 2·6번).
 *
 * 받는 것: `https://`이고, 호스트가 www.coupang.com·m.coupang.com·coupang.com이고, 경로가 `/vp/products/{번호}`나
 * `/vm/products/{번호}`인 주소. 사용자 이름·비밀번호·포트가 붙은 주소, 검색 주소(`/np/search`), 다른 사이트, 빈 값은 받지 않는다.
 * itemId·vendorItemId는 있으면 숫자여야 하고 한 번만 와야 한다. 틀리면 다른 옵션이 열릴 수 있어서 받지 않는다.
 */
export function normalizeCoupangProductUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (text === "" || text.length > COUPANG_PRODUCT_URL_MAX_LENGTH) return null;

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username !== "" || url.password !== "" || url.port !== "") {
    return null;
  }
  if (!PRODUCT_HOSTS.has(url.hostname)) return null;
  const path = PRODUCT_PATH.exec(url.pathname);
  if (path === null) return null;

  const kept: string[] = [];
  for (const name of KEPT_PARAMS) {
    const values = url.searchParams.getAll(name);
    if (values.length === 0) continue;
    if (values.length > 1 || !OPTION_ID.test(values[0])) return null;
    kept.push(`${name}=${values[0]}`);
  }
  const query = kept.length === 0 ? "" : `?${kept.join("&")}`;
  return `https://www.coupang.com/vp/products/${path[1]}${query}`;
}

/** 이름 안의 제어 문자 (공백류를 공백 하나로 바꾼 뒤에 남은 것). DB의 text에 넣을 수 없는 \u0000도 여기 든다. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: 제어 문자를 찾는 것이 목적이다
const CONTROL_CHARACTER = /[\u0000-\u001f\u007f]/;

/**
 * 쿠팡 상품 이름을 저장할 모양으로 맞춘다. 받을 수 없으면 null이다 (B3-55 1번, docs/api-v3.md 12.2).
 *
 * - 공백류(줄 바꿈·탭·줄 바꿈 없는 공백 등)가 이어진 곳은 공백 하나로 바꾸고 앞뒤 공백을 뺀다. 글자는 바꾸지 않는다(쿠팡 글자 그대로).
 * - 문자열이 아님, 바꾼 뒤 빈 값, COUPANG_PRODUCT_NAME_MAX_LENGTH 초과, 제어 문자가 남음 → null.
 * 앱이 열린 상품 이름과 저장한 이름을 견줄 때(F3-50)도 이 함수로 맞춘 뒤 견주면 서버가 저장한 값과 같은 규칙이 된다.
 */
export function normalizeCoupangProductName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (text === "" || text.length > COUPANG_PRODUCT_NAME_MAX_LENGTH) return null;
  if (CONTROL_CHARACTER.test(text)) return null;
  return text;
}

/**
 * 상품 1개의 양이 맞는가 (B2-23 3·6번). 0보다 크고 상한 이하, 소수점 아래 두 자리까지인 수.
 * 소수는 받는다 (예: 두부 0.5모). 세 자리 이상은 반올림하지 않고 받지 않는다.
 */
export function isValidUnitAmount(value: unknown): value is number {
  if (typeof value !== "number" || !Number.isFinite(value)) return false;
  if (value <= 0 || value > UNIT_AMOUNT_MAX) return false;
  const cents = Math.round(value * 100);
  return Math.abs(cents - value * 100) < 1e-6;
}

/** 소수 계산 오차를 없애려고 1,000배 한 정수로 비교한다. 필요량은 분량(소수 두 자리)의 합이라 이 안에서 정확하다. */
const SCALE = 1000;

/**
 * 확장이 쿠팡 수량 칸에 넣을 수 (B2-34, Q60).
 * - g·ml (v3 B3-30): 1개의 양 × 개수가 필요량의 90% 이상이 되는 가장 작은 개수. 예: 510 g·500 g → 1, 1,120 g·500 g → 3 (1,000 g < 1,008 g),
 *   1,100 ml·500 ml → 2 (1,000 ml ≥ 990 ml).
 * - 그 밖의 단위(개·모·봉·스쿱·쪽): 올림. 예: 계란 21개·15구 → 2.
 * - 필요량이 1개의 양보다 훨씬 작아도 1이다. 0은 돌려주지 않는다.
 */
export function fillQuantityOf(
  unit: IngredientUnit,
  neededAmount: number,
  unitAmount: number,
): number {
  const needed = Math.round(neededAmount * SCALE);
  const perPack = Math.round(unitAmount * SCALE);
  if (perPack <= 0) throw new Error(`상품 1개의 양이 0 이하다: ${unitAmount}`);
  // g·ml: 개수 × perPack × 10 ≥ needed × 9 인 가장 작은 개수. 그 밖: 개수 × perPack ≥ needed.
  const [target, step] = isMeasuredUnit(unit)
    ? [needed * 9, perPack * 10]
    : [needed, perPack];
  return Math.max(1, Math.ceil(target / step));
}
