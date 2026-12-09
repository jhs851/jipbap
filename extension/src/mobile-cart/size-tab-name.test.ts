import { describe, expect, it } from "vitest";
import { parseSizeTabName } from "./size-tab-name.ts";

// F3-44 2번 (옛 F3-35 3번, 팀 기본값 ★2·★3)
describe("크기 탭 이름 읽기", () => {
  it("받은 실제 이름 '200g'·'1kg'이 g 품목에서 200·1000으로 읽힌다 (stack-v2 E.14.8 (나), 등심 7006325087)", () => {
    expect(parseSizeTabName("200g", "g", "개")).toBe(200);
    expect(parseSizeTabName("1kg", "g", "개")).toBe(1000);
  });

  it.each([
    ["0.5kg", "g", 500],
    ["1.8L", "ml", 1800],
    ["500ml", "ml", 500],
    ["1L", "ml", 1000],
    ["30구", "개", 30],
    ["15구", "개", 15],
    ["3봉", "봉", 3],
  ] as const)("%s (%s 품목) → %d", (name, itemUnit, size) => {
    expect(parseSizeTabName(name, itemUnit, "개")).toBe(size);
  });

  it("공백·줄바꿈·폭 없는 글자는 지우고 읽는다", () => {
    expect(parseSizeTabName(" 1 kg\n", "g", "개")).toBe(1000);
    expect(parseSizeTabName("200​g", "g", "개")).toBe(200);
  });

  it("소수 단위 바꾸기에서 오차가 남지 않는다 (1.1kg → 1100)", () => {
    expect(parseSizeTabName("1.1kg", "g", "개")).toBe(1100);
    expect(parseSizeTabName("2.3L", "ml", "개")).toBe(2300);
  });

  it.each([
    "200g × 2팩",
    "200gx2팩",
    "30개입",
    "10구 × 2판",
    "1kg 2개",
    "대용량",
    "",
    "0g",
    "1.5g",
  ])("'%s'은 크기로 읽지 않는다", (name) => {
    expect(parseSizeTabName(name, "g", "개")).toBeNull();
    expect(parseSizeTabName(name, "개", "개")).toBeNull();
  });

  it("단위가 품목과 다르면 읽지 않는다", () => {
    expect(parseSizeTabName("200g", "ml", "개")).toBeNull();
    expect(parseSizeTabName("1L", "g", "개")).toBeNull();
    expect(parseSizeTabName("30구", "g", "개")).toBeNull();
  });

  it("★3 묶음 옵션 이름으로도 읽히는 탭은 크기가 아니다 (두부 '2모', 개수 탭 '2개')", () => {
    expect(parseSizeTabName("2모", "모", "모")).toBeNull();
    expect(parseSizeTabName("2개", "개", "개")).toBeNull();
    expect(parseSizeTabName("4개", "g", "개")).toBeNull();
  });
});
