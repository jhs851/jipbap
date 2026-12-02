import { formatBasis } from "../recipes/recipe-format";
import { formatAmount, formatUsage } from "./shopping-format";

describe("ml 표기 (design-v3 41.4)", () => {
  it("g처럼 숫자와 띄우고 리터로 바꾸지 않는다. 다른 단위는 붙인다", () => {
    expect(formatAmount(90, "ml")).toBe("90 ml");
    expect(formatAmount(7.5, "ml")).toBe("7.5 ml");
    expect(formatAmount(1000, "ml")).toBe("1,000 ml");
    expect(formatAmount(530, "g")).toBe("530 g");
    expect(formatAmount(4, "모")).toBe("4모");
  });

  it("합산 내역에도 ml", () => {
    expect(
      formatUsage(
        {
          date: "2026-12-09",
          weekday: "wed",
          slot: "lunch",
          recipeName: "제육볶음 + 밥",
          twoMeals: false,
          amount: 15,
        },
        "ml",
      ),
    ).toBe("수 점심 · 제육볶음 + 밥 · 15 ml");
  });

  it("두 끼 레시피의 줄에는 메뉴 이름 뒤 · 두 끼 (design-v3 38.7)", () => {
    expect(
      formatUsage(
        {
          date: "2026-12-09",
          weekday: "wed",
          slot: "lunch",
          recipeName: "두부 김치찌개 + 밥",
          twoMeals: true,
          amount: 260,
        },
        "g",
      ),
    ).toBe("수 점심 · 두부 김치찌개 + 밥 · 두 끼 · 260 g");
    expect(
      formatUsage(
        {
          date: "2026-12-09",
          weekday: "wed",
          slot: "lunch",
          recipeName: "두부 김치찌개 + 밥",
          twoMeals: true,
          amount: null,
        },
        null,
      ),
    ).toBe("수 점심 · 두부 김치찌개 + 밥 · 두 끼");
  });

  it("영양 기준은 100 ml (41.3)", () => {
    expect(formatBasis("ml")).toBe("100 ml");
    expect(formatBasis("g")).toBe("100 g");
    expect(formatBasis("개")).toBe("1개");
  });
});
