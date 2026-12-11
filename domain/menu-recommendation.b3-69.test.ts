import { describe, expect, it } from "vitest";
import {
  formatMenuRecommendation,
  menuNameOf,
  parseRecommendedMenus,
  type RecommendedMenu,
  reasonProblemOf,
  sameMenuName,
} from "./menu-recommendation.ts";

/* 묶음 바 B3-69 새 메뉴 추천 글 (design-v3 59.1) — 짓기·다시 읽기·이유 검사. docs/api-v3.md 14.4 */

const MENUS: RecommendedMenu[] = [
  {
    name: "두부 버섯 덮밥",
    meal: "lunch_dinner",
    reason: "두부 평가가 좋았습니다.",
  },
  {
    name: "닭가슴살 카레 + 밥",
    meal: "dinner",
    reason: "닭은 구이만 있습니다.",
  },
  { name: "고등어 조림 (매운맛)", meal: "lunch", reason: "생선 조림입니다." },
];

describe("formatMenuRecommendation / parseRecommendedMenus", () => {
  it("지은 글을 다시 읽으면 이름·끼니가 그대로 (이름에 괄호가 있어도)", () => {
    const text = formatMenuRecommendation(MENUS);
    expect(parseRecommendedMenus(text)).toEqual(
      MENUS.map(({ name, meal }) => ({ name, meal })),
    );
  });

  it("1개면 첫 줄에 '조건에 맞는 메뉴가 더 없었습니다.'", () => {
    const text = formatMenuRecommendation([
      { name: "그릭요거트", meal: "snack", reason: "간식입니다." },
    ]);
    expect(text.split("\n")[0]).toBe(
      "지금 레시피에 없는 메뉴 1개를 골라 봤습니다. 조건에 맞는 메뉴가 더 없었습니다.",
    );
    expect(text).toContain("1. 그릭요거트 (간식)\n간식입니다.");
  });

  it("0개면 짓지 않는다 (답으로 보낸다)", () => {
    expect(() => formatMenuRecommendation([])).toThrow();
  });

  it("추천 글이 아닌 되묻기는 빈 목록", () => {
    expect(parseRecommendedMenus("1. 김치찌개 (점심·저녁)")).toEqual([]);
    expect(parseRecommendedMenus("지금 몸무게가 몇 kg인가요?")).toEqual([]);
  });
});

describe("reasonProblemOf", () => {
  it.each([
    ["", "empty"],
    ["   ", "empty"],
    ["가".repeat(81), "too_long"],
    ["한 끼 520 kcal", "has_number"],
    ["단백질 ３０g", "has_number"],
    ["다이어트에 좋습니다", "banned_word"],
    ["혈당이 덜 오릅니다", "banned_word"],
    ["칼로리가 낮습니다", "banned_word"],
    ["KCAL 낮음", "banned_word"],
  ] as const)("'%s' → %s", (reason, problem) => {
    expect(reasonProblemOf(reason)).toBe(problem);
  });

  it("80자까지와 보통 이유는 문제 없음", () => {
    expect(reasonProblemOf("가".repeat(80))).toBeNull();
    expect(
      reasonProblemOf("닭은 구이만 있어 다른 조리법으로 골랐습니다."),
    ).toBeNull();
  });
});

describe("menuNameOf / sameMenuName", () => {
  it("줄 바꿈·연속 공백을 하나로, 비었거나 40자 초과면 null", () => {
    expect(menuNameOf("  두부\n버섯   덮밥 ")).toBe("두부 버섯 덮밥");
    expect(menuNameOf("   ")).toBeNull();
    expect(menuNameOf("가".repeat(41))).toBeNull();
    expect(menuNameOf("가".repeat(40))).toBe("가".repeat(40));
  });

  it("공백·대소문자를 무시하고 같은 이름", () => {
    expect(sameMenuName("대구구이+밥", "대구 구이 + 밥")).toBe(true);
    expect(sameMenuName("Pasta", "pasta")).toBe(true);
    expect(sameMenuName("두부 덮밥", "두부 버섯 덮밥")).toBe(false);
  });
});
