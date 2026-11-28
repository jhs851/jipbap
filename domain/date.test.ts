import { describe, expect, it } from "vitest";
import { addDays, weekDates, weekdayOf } from "./date.ts";

describe("addDays", () => {
  it("달과 해를 넘긴다", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-12-01", -1)).toBe("2026-11-30");
  });

  it("윤년의 2월 29일을 지난다", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
  });

  it("모양이 틀리거나 없는 날짜면 오류다", () => {
    expect(() => addDays("2026-2-3", 1)).toThrow();
    expect(() => addDays("2026-02-30", 1)).toThrow();
    expect(() => addDays("", 1)).toThrow();
  });
});

describe("weekdayOf", () => {
  it("2026-11-30은 월요일, 2026-12-06은 일요일이다 (docs/tickets.md 공통 용어의 예)", () => {
    expect(weekdayOf("2026-11-30")).toBe("mon");
    expect(weekdayOf("2026-12-06")).toBe("sun");
    expect(weekdayOf("2026-11-29")).toBe("sun");
  });
});

describe("weekDates", () => {
  it("월요일부터 일요일까지 7일을 돌려준다", () => {
    expect(weekDates("2026-11-30")).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);
  });

  it("월요일이 아니면 오류다", () => {
    expect(() => weekDates("2026-12-01")).toThrow();
  });
});
