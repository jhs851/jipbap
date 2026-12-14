import { keepUnitWithNumber } from "./keep-unit-with-number";

describe("keepUnitWithNumber (design-v3 60.4)", () => {
  it("숫자와 라틴 단위 사이 빈칸만 줄 바꿈 없는 빈칸으로", () => {
    expect(
      keepUnitWithNumber(
        "포장지 표는 1회 제공량(1스쿱 30 g)당입니다. 100 g당으로 바꿔 넣었습니다.",
      ),
    ).toBe(
      "포장지 표는 1회 제공량(1스쿱 30 g)당입니다. 100 g당으로 바꿔 넣었습니다.",
    );
    expect(keepUnitWithNumber("포장지 표도 100 ml당이라")).toBe(
      "포장지 표도 100 ml당이라",
    );
    expect(keepUnitWithNumber("2 개 남음")).toBe("2 개 남음");
  });
});
