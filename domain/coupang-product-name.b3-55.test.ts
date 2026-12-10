import { describe, expect, it } from "vitest";
import {
  COUPANG_PRODUCT_NAME_MAX_LENGTH,
  normalizeCoupangProductName,
} from "./coupang-product.ts";

// 묶음 라 B3-55 상품 이름을 저장할 모양으로 맞추기 (docs/api-v3.md 12.3).
// 앱이 열린 상품 이름과 저장한 이름을 견줄 때(F3-50)도 같은 함수를 쓰면 서버와 같은 규칙이 된다.

describe("normalizeCoupangProductName", () => {
  it.each([
    ["곰곰 소고기 안심 200g", "곰곰 소고기 안심 200g"],
    ["  앞뒤 공백  ", "앞뒤 공백"],
    ["줄\n바꿈과\t탭", "줄 바꿈과 탭"],
    ["여러   칸", "여러 칸"],
    ["줄 바꿈 없는 공백", "줄 바꿈 없는 공백"],
    ["Ｆｕｌｌ 폭·기호 [1+1] 100%", "Ｆｕｌｌ 폭·기호 [1+1] 100%"],
    ["가", "가"],
  ])("%j → %j (글자는 바꾸지 않는다)", (input, expected) => {
    expect(normalizeCoupangProductName(input)).toBe(expected);
  });

  it("상한까지 받고 넘으면 null (맞춘 뒤 길이로 센다)", () => {
    const max = "가".repeat(COUPANG_PRODUCT_NAME_MAX_LENGTH);
    expect(normalizeCoupangProductName(max)).toBe(max);
    expect(normalizeCoupangProductName(`  ${max}  `)).toBe(max);
    expect(normalizeCoupangProductName(`${max}가`)).toBeNull();
  });

  it.each([
    ["빈 값", ""],
    ["공백만", " \n\t  "],
    ["숫자", 1],
    ["null", null],
    ["undefined", undefined],
    ["객체", { name: "x" }],
    ["널 문자", "a\u0000b"],
    ["제어 문자", "a\u001bb"],
    ["DEL", "a\u007fb"],
  ])("%s → null", (_label, value) => {
    expect(normalizeCoupangProductName(value)).toBeNull();
  });

  it("같은 이름의 다른 공백 모양은 같은 값이 된다 (F3-50 비교)", () => {
    expect(normalizeCoupangProductName("돼지 목살\n구이용 500g")).toBe(
      normalizeCoupangProductName(" 돼지  목살 구이용 500g "),
    );
  });
});
