import { describe, expect, it } from "vitest";
import {
  addDays,
  daysBetween,
  isDateString,
  isSupportedDate,
  isWeekStart,
  weekDates,
  weekdayOf,
  weekStartOf,
} from "./date.ts";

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

describe("weekStartOf", () => {
  it("B-13 2번: 2026-12-03(목)의 주는 2026-11-30, 2026-11-29(일)의 주는 2026-11-23이다", () => {
    expect(weekStartOf("2026-12-03")).toBe("2026-11-30");
    expect(weekStartOf("2026-11-29")).toBe("2026-11-23");
  });

  it("월요일은 그 날짜 그대로이고, 일요일은 6일 전 월요일이다", () => {
    expect(weekStartOf("2026-11-30")).toBe("2026-11-30");
    expect(weekStartOf("2026-12-06")).toBe("2026-11-30");
    expect(weekStartOf("2027-01-01")).toBe("2026-12-28");
  });
});

describe("isDateString", () => {
  it("있는 날짜의 YYYY-MM-DD만 참이다", () => {
    expect(isDateString("2026-11-30")).toBe(true);
    expect(isDateString("2028-02-29")).toBe(true);
    for (const value of [
      "2026-02-30",
      "2026-13-01",
      "2026-2-3",
      "",
      "abc",
      null,
      undefined,
      20261130,
    ]) {
      expect(isDateString(value), String(value)).toBe(false);
    }
  });
});

describe("isWeekStart (B2-01 3번)", () => {
  it("월요일 날짜만 참이다", () => {
    expect(isWeekStart("2026-11-30")).toBe(true);
    expect(isWeekStart("2026-12-07")).toBe(true);
    for (const value of [
      "abc",
      "2026-12-06",
      "2026-12-01",
      "2026-02-30",
      "2026-11-30T00:00:00Z",
      " 2026-11-30",
      "",
      null,
      undefined,
      ["2026-11-30"],
    ]) {
      expect(isWeekStart(value), String(value)).toBe(false);
    }
  });
});

describe("daysBetween", () => {
  it("뒤 날짜에서 앞 날짜를 뺀 날 수다", () => {
    expect(daysBetween("2026-11-30", "2026-12-07")).toBe(7);
    expect(daysBetween("2026-12-07", "2026-11-30")).toBe(-7);
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
  });
});

describe("isSupportedDate (BUG2-04)", () => {
  it("그 주와 앞뒤 주(다음 주 일요일까지)가 네 자리 연도 안이면 받고, 넘으면 받지 않는다", () => {
    expect(isSupportedDate("2026-12-02")).toBe(true);
    // 9999-12-13 주의 다음 주는 9999-12-20 ~ 12-26이라 받는다
    expect(isSupportedDate("9999-12-19")).toBe(true);
    // 9999-12-20 주의 다음 주는 9999-12-27 ~ 10000-01-02라 받지 않는다
    expect(isSupportedDate("9999-12-20")).toBe(false);
    expect(isSupportedDate("9999-12-31")).toBe(false);
    expect(isWeekStart("9999-12-13")).toBe(true);
    expect(isWeekStart("9999-12-20")).toBe(false);
    expect(isWeekStart("9999-12-27")).toBe(false);
  });
});
