import { describe, expect, it } from "vitest";
import {
  COUPANG_PRODUCT_URL_MAX_LENGTH,
  fillQuantityOf,
  isValidUnitAmount,
  normalizeCoupangProductUrl,
} from "./coupang-product.ts";

const CANONICAL =
  "https://www.coupang.com/vp/products/7335597976?itemId=18803396809&vendorItemId=85944620455";

describe("B2-23 6번: 같은 상품의 여러 주소 모양은 같은 값으로 맞춘다", () => {
  it.each([
    ["PC 주소 그대로", CANONICAL],
    [
      "PC 주소 + 추적 값",
      "https://www.coupang.com/vp/products/7335597976?itemId=18803396809&vendorItemId=85944620455&sourceType=srp_product_ads&clickEventId=abc&q=%EB%AA%A9%EC%82%B4&rank=3&isAddedCart=",
    ],
    [
      "추적 값이 앞에 있고 itemId·vendorItemId 순서가 바뀜",
      "https://www.coupang.com/vp/products/7335597976?traceId=x1&vendorItemId=85944620455&itemId=18803396809",
    ],
    [
      "모바일 주소 (/vm/products)",
      "https://m.coupang.com/vm/products/7335597976?itemId=18803396809&vendorItemId=85944620455",
    ],
    [
      "모바일 호스트의 /vp/products",
      "https://m.coupang.com/vp/products/7335597976?vendorItemId=85944620455&itemId=18803396809&src=1",
    ],
    [
      "www 없는 호스트",
      "https://coupang.com/vp/products/7335597976?itemId=18803396809&vendorItemId=85944620455",
    ],
    [
      "끝의 / 와 #, 앞뒤 공백, 대문자 호스트",
      "  https://WWW.Coupang.com/vp/products/7335597976/?itemId=18803396809&vendorItemId=85944620455#sdpReview  ",
    ],
  ])("%s", (_label, url) => {
    expect(normalizeCoupangProductUrl(url)).toBe(CANONICAL);
  });

  it("itemId·vendorItemId가 없으면 상품 번호만 남는다. 하나만 있으면 그것만 남는다", () => {
    expect(
      normalizeCoupangProductUrl(
        "https://www.coupang.com/vp/products/7335597976?q=목살&rank=1",
      ),
    ).toBe("https://www.coupang.com/vp/products/7335597976");
    expect(
      normalizeCoupangProductUrl(
        "https://www.coupang.com/vp/products/7335597976?vendorItemId=85944620455",
      ),
    ).toBe(
      "https://www.coupang.com/vp/products/7335597976?vendorItemId=85944620455",
    );
  });

  it("길이 상한 2,048자까지 받는다 (뒤의 추적 값은 버린다)", () => {
    const base = `${CANONICAL}&pad=`;
    const atLimit =
      base + "a".repeat(COUPANG_PRODUCT_URL_MAX_LENGTH - base.length);
    expect(atLimit.length).toBe(COUPANG_PRODUCT_URL_MAX_LENGTH);
    expect(normalizeCoupangProductUrl(atLimit)).toBe(CANONICAL);
    expect(normalizeCoupangProductUrl(`${atLimit}a`)).toBeNull();
  });
});

describe("B2-23 2번: 쿠팡 상품 주소가 아니면 받지 않는다", () => {
  it.each([
    ["빈 값", ""],
    ["공백만", "   "],
    [
      "쿠팡 검색 주소",
      "https://www.coupang.com/np/search?q=%EB%AA%A9%EC%82%B4",
    ],
    ["쿠팡 첫 화면", "https://www.coupang.com/"],
    ["장바구니", "https://cart.coupang.com/cartView.pang"],
    ["다른 사이트", "https://www.example.com/vp/products/7335597976"],
    [
      "쿠팡을 흉내 낸 호스트",
      "https://www.coupang.com.example.com/vp/products/1",
    ],
    ["쿠팡 하위 호스트", "https://evil.coupang.com/vp/products/1"],
    ["짧은 주소 (Q-EXT4로 받지 않음)", "https://link.coupang.com/a/bCdEf"],
    ["http", "http://www.coupang.com/vp/products/7335597976"],
    ["javascript:", "javascript:alert(1)//www.coupang.com/vp/products/1"],
    ["사용자 이름이 붙음", "https://a@www.coupang.com/vp/products/7335597976"],
    ["포트가 붙음", "https://www.coupang.com:8443/vp/products/7335597976"],
    ["상품 번호 없음", "https://www.coupang.com/vp/products/"],
    ["상품 번호가 숫자가 아님", "https://www.coupang.com/vp/products/abc"],
    ["상품 번호가 0으로 시작", "https://www.coupang.com/vp/products/0123"],
    [
      "상품 번호 뒤에 경로가 더 있음",
      "https://www.coupang.com/vp/products/1/reviews",
    ],
    ["경로가 다름", "https://www.coupang.com/vp/product/7335597976"],
    ["주소 모양이 아님", "목살 500g"],
  ])("%s", (_label, url) => {
    expect(normalizeCoupangProductUrl(url)).toBeNull();
  });

  it("문자열이 아니면 받지 않는다", () => {
    for (const value of [
      undefined,
      null,
      7335597976,
      {},
      ["https://www.coupang.com/vp/products/1"],
    ]) {
      expect(normalizeCoupangProductUrl(value)).toBeNull();
    }
  });

  it("itemId·vendorItemId가 숫자가 아니거나 두 번 오면 받지 않는다 (다른 옵션이 열릴 수 있다)", () => {
    for (const query of [
      "itemId=abc",
      "itemId=",
      "vendorItemId=1.5",
      "itemId=1&itemId=2",
      "vendorItemId=0",
    ]) {
      expect(
        normalizeCoupangProductUrl(
          `https://www.coupang.com/vp/products/7335597976?${query}`,
        ),
        query,
      ).toBeNull();
    }
  });
});

describe("B2-23 3·6번: 상품 1개의 양", () => {
  it("0보다 크고 99,999.99 이하, 소수 두 자리까지 받는다 (두부 0.5모)", () => {
    for (const value of [500, 15, 0.5, 0.01, 1.25, 99999.99, 0.1 + 0.2]) {
      expect(isValidUnitAmount(value), String(value)).toBe(true);
    }
  });

  it("0 이하, 숫자가 아님, 상한 초과, 소수 세 자리 이상은 받지 않는다", () => {
    for (const value of [
      0,
      -0,
      -500,
      100000,
      0.005,
      1.234,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      "500",
      null,
      undefined,
    ]) {
      expect(isValidUnitAmount(value), String(value)).toBe(false);
    }
  });
});

describe("B2-34 채울 수량 (Q60)", () => {
  it("1번: 목살 510 g 필요, 상품 1개의 양 500 g → 1", () => {
    expect(fillQuantityOf("g", 510, 500)).toBe(1);
  });

  it("2번: 닭가슴살 500 g 상품 — 1,050 g → 2, 400 g → 1, 1,400 g → 3", () => {
    expect(fillQuantityOf("g", 1050, 500)).toBe(2);
    expect(fillQuantityOf("g", 400, 500)).toBe(1);
    expect(fillQuantityOf("g", 1400, 500)).toBe(3);
  });

  it("3번: 개수 품목은 올림 — 현미밥 9개·12개 → 1, 10개·3개 → 4, 계란 21개·15구 → 2", () => {
    expect(fillQuantityOf("개", 9, 12)).toBe(1);
    expect(fillQuantityOf("개", 10, 3)).toBe(4);
    expect(fillQuantityOf("개", 21, 15)).toBe(2);
  });

  it("3번: 개수 품목에는 90% 기준을 쓰지 않는다 (계란 16개·15구 → 2, 두부 1.5모·1모 → 2)", () => {
    expect(fillQuantityOf("개", 16, 15)).toBe(2);
    expect(fillQuantityOf("모", 1.5, 1)).toBe(2);
    expect(fillQuantityOf("모", 1.5, 0.5)).toBe(3);
    expect(fillQuantityOf("개", 15, 15)).toBe(1);
  });

  it("6번 경계: 500 g 상품 — 1,100 g → 2, 1,120 g → 3, 500 g → 1", () => {
    expect(fillQuantityOf("g", 1100, 500)).toBe(2);
    expect(fillQuantityOf("g", 1120, 500)).toBe(3);
    expect(fillQuantityOf("g", 500, 500)).toBe(1);
  });

  it("6번 경계: 딱 90%(1,000 g, 450 g 상품 → 2개 = 900 g)는 2다", () => {
    expect(fillQuantityOf("g", 1000, 450)).toBe(2);
    // 90%를 아주 조금 넘으면 하나 더
    expect(fillQuantityOf("g", 1000.1, 450)).toBe(3);
    expect(fillQuantityOf("g", 999.9, 450)).toBe(2);
  });

  it("6번: 필요량이 1개의 양보다 훨씬 작아도 1이다 (100 g, 1 kg 상품). 0은 없다", () => {
    expect(fillQuantityOf("g", 100, 1000)).toBe(1);
    expect(fillQuantityOf("g", 0.1, 1000)).toBe(1);
    expect(fillQuantityOf("개", 0.5, 30)).toBe(1);
  });

  it("6번: 소수 계산 오차로 경계가 흔들리지 않는다 (0.1 g 단위의 합, 소수 상품 양)", () => {
    // 0.1을 열 번 더하면 0.9999999999999999다. 1,000배 정수로 비교하므로 1 g으로 본다.
    let needed = 0;
    for (let i = 0; i < 10; i += 1) needed += 0.1;
    expect(fillQuantityOf("g", needed * 1000, 900)).toBe(
      fillQuantityOf("g", 1000, 900),
    );
    // 2 × 0.45 g = 0.9 g은 1 g의 딱 90%
    expect(fillQuantityOf("g", 0.1 + 0.2 + 0.7, 0.45)).toBe(2);
    // 1.1 × 3 = 3.3000000000000003. 3.3모 필요, 1.1모 상품은 딱 3개
    expect(fillQuantityOf("모", 1.1 * 3, 1.1)).toBe(3);
    // 계산 결과가 정수에 가까운 g 값: 900.0000000000001 g, 1,000 g 상품
    expect(fillQuantityOf("g", 1000 * 0.9000000000000001, 1000)).toBe(1);
  });
});
