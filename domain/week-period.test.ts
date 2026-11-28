import { describe, expect, it } from "vitest";
import { weekPeriodOf, weeksFromToday } from "./week-period.ts";

// 과거 주 / 이번 주 / 미래 주 (docs/tickets.md 공통 용어). 오늘은 2026-12-02(수)다.

describe("weekPeriodOf", () => {
  const today = "2026-12-02";

  it("B-13 12번: 2026-11-23 주는 과거, 2026-11-30 주는 이번 주, 2026-12-07 주는 미래다", () => {
    expect(weekPeriodOf("2026-11-23", today)).toBe("past");
    expect(weekPeriodOf("2026-11-30", today)).toBe("current");
    expect(weekPeriodOf("2026-12-07", today)).toBe("future");
  });

  it("이번 주의 경계: 월요일과 일요일에도 그 주는 이번 주다", () => {
    expect(weekPeriodOf("2026-11-30", "2026-11-30")).toBe("current");
    expect(weekPeriodOf("2026-11-30", "2026-12-06")).toBe("current");
    expect(weekPeriodOf("2026-11-30", "2026-12-07")).toBe("past");
    expect(weekPeriodOf("2026-11-30", "2026-11-29")).toBe("future");
  });

  it("몇 주 떨어져 있는지 (주 라벨에 쓴다)", () => {
    expect(weeksFromToday("2026-11-30", today)).toBe(0);
    expect(weeksFromToday("2026-12-07", today)).toBe(1);
    expect(weeksFromToday("2026-11-23", today)).toBe(-1);
    expect(weeksFromToday("2026-11-09", today)).toBe(-3);
    expect(weeksFromToday("2027-01-04", today)).toBe(5);
  });
});
