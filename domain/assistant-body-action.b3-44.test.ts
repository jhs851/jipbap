import { describe, expect, it } from "vitest";
import { goalWeeksOf } from "./assistant-body-action.ts";

/* B3-44 api-v3 8.14: 대화로 말한 목표 기간을 주로 바꾸는 규칙. 오늘은 계산 예의 날짜. */
const TODAY = "2026-12-07";
const none = { weeks: null, months: null, until: null };

describe("B3-44 goalWeeksOf", () => {
  it("주는 그대로", () => {
    expect(goalWeeksOf({ ...none, weeks: 12 }, TODAY)).toBe(12);
  });

  it("개월은 365.25/12/7 주로 반올림 (1→4, 3→13, 6→26, 12→52)", () => {
    expect(
      [1, 3, 6, 12].map((months) => goalWeeksOf({ ...none, months }, TODAY)),
    ).toEqual([4, 13, 26, 52]);
  });

  it("날짜까지는 오늘부터 날 수/7 반올림 (2027-03-31 → 114일 → 16주)", () => {
    expect(goalWeeksOf({ ...none, until: "2027-03-31" }, TODAY)).toBe(16);
  });

  it("오늘·지난 날짜·0개월은 0 (칸 검사가 범위 밖으로 거름), 틀린 날짜와 빈 값은 null", () => {
    expect(goalWeeksOf({ ...none, until: TODAY }, TODAY)).toBe(0);
    expect(goalWeeksOf({ ...none, until: "2026-11-01" }, TODAY)).toBe(0);
    expect(goalWeeksOf({ ...none, months: 0 }, TODAY)).toBe(0);
    expect(goalWeeksOf({ ...none, until: "2027-02-30" }, TODAY)).toBeNull();
    expect(goalWeeksOf(none, TODAY)).toBeNull();
  });

  it("여러 개면 주 → 개월 → 날짜 순으로 처음 것", () => {
    expect(
      goalWeeksOf({ weeks: 10, months: 3, until: "2027-03-31" }, TODAY),
    ).toBe(10);
    expect(
      goalWeeksOf({ weeks: null, months: 3, until: "2027-03-31" }, TODAY),
    ).toBe(13);
  });
});
