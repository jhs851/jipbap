import { describe, expect, it } from "vitest";
import { isSameProductName } from "./product-name.ts";

// F3-50 1·2·3번의 견주기 규칙 (Q-F50-1: 맞춘 글자가 똑같아야 같은 상품). 화면에서 읽는 것은 Playwright(e2e/mobile-cart)가 본다
describe("F3-50 저장한 이름과 열린 이름 견주기", () => {
  it("1번: 맞춘 글자가 같으면 같다 (공백·줄 바꿈 차이는 맞추기에서 사라짐)", () => {
    expect(
      isSameProductName(
        "곰곰 무항생제 신선한 왕란 30구",
        "곰곰 무항생제 신선한 왕란 30구",
      ),
    ).toBe(true);
    expect(
      isSameProductName(
        "  곰곰 무항생제\n신선한  왕란 30구 ",
        "곰곰 무항생제 신선한 왕란 30구",
      ),
    ).toBe(true);
  });

  it("2번: 다른 상품 이름은 다르다", () => {
    expect(isSameProductName("돼지 목살 구이용 500g", "아크릴 호실 문패")).toBe(
      false,
    );
  });

  it("3번 (Q-F50-1): 같은 상품이라도 다른 크기 탭의 이름은 다르다 — 받은 g-open·g-tab 이름 그대로, 담지 않는 쪽", () => {
    expect(
      isSameProductName(
        "목우촌 국내산 소고기 등심 구이용 (냉장), 200g, 1개",
        "목우촌 국내산 소고기 실속 등심 구이용 (냉장), 1kg, 1개",
      ),
    ).toBe(false);
  });

  it("대소문자·전각은 바꾸지 않는다 (서버와 같은 규칙)", () => {
    expect(isSameProductName("CJ 햇반", "cj 햇반")).toBe(false);
    expect(isSameProductName("CJ 햇반", "ＣＪ 햇반")).toBe(false);
  });
});
