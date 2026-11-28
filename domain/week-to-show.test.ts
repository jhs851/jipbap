import { describe, expect, it } from "vitest";
import { resolveDayToShow, resolveWeekToShow } from "./week-to-show.ts";

// B-20 3~10번: 주소에 실린 주, 그 주를 고른 날, 오늘을 받아 보여줄 주를 정한다 (N2, N6, F5).
// 기대값은 docs/tickets.md B-20에서 옮겨 적었다.

describe("B-20: 보여줄 주", () => {
  it("B-20 3번: 같은 날 안에서는 주소의 주를 유지한다 (일요일에 다음 주를 보는 중)", () => {
    expect(
      resolveWeekToShow({
        weekInUrl: "2026-12-07",
        pickedOn: "2026-12-06",
        today: "2026-12-06",
      }),
    ).toBe("2026-12-07");
  });

  it("B-20 4번: 날짜가 바뀌면 오늘이 속한 주다", () => {
    expect(
      resolveWeekToShow({
        weekInUrl: "2026-12-14",
        pickedOn: "2026-12-02",
        today: "2026-12-03",
      }),
    ).toBe("2026-11-30");
  });

  it("B-20 5번: 날짜가 바뀌어 오늘 주를 돌려주는데 그 주가 마침 보던 주와 같다", () => {
    expect(
      resolveWeekToShow({
        weekInUrl: "2026-12-07",
        pickedOn: "2026-12-06",
        today: "2026-12-07",
      }),
    ).toBe("2026-12-07");
  });

  it("B-20 6번: 주소에 주가 없으면 오늘이 속한 주다. 일요일에도 이번 주다 (N2)", () => {
    for (const weekInUrl of [null, undefined]) {
      expect(
        resolveWeekToShow({ weekInUrl, pickedOn: null, today: "2026-12-06" }),
      ).toBe("2026-11-30");
      expect(
        resolveWeekToShow({
          weekInUrl,
          pickedOn: "2026-12-06",
          today: "2026-12-06",
        }),
      ).toBe("2026-11-30");
    }
  });

  it("B-20 7번: 주소의 주가 월요일이 아니면 그 날짜가 속한 주의 월요일로 맞춘다", () => {
    expect(
      resolveWeekToShow({
        weekInUrl: "2026-12-09",
        pickedOn: "2026-12-06",
        today: "2026-12-06",
      }),
    ).toBe("2026-12-07");
  });

  it("B-20 8번: 주소의 주가 날짜 형식이 아니면 오류 없이 오늘이 속한 주다", () => {
    for (const weekInUrl of [
      "abc",
      "2026-13-45",
      "",
      "2026-02-30",
      "2026-12-7",
      " 2026-12-07",
      "2026-12-07T00:00:00Z",
      ["2026-12-07", "2026-12-14"],
      20261207,
    ]) {
      expect(
        resolveWeekToShow({
          weekInUrl,
          pickedOn: "2026-12-06",
          today: "2026-12-06",
        }),
        JSON.stringify(weekInUrl),
      ).toBe("2026-11-30");
    }
  });

  it("B-20 9번: 먼 과거와 먼 미래의 주도 그대로 나온다 (Q7)", () => {
    for (const weekInUrl of ["2026-09-21", "2027-01-04"]) {
      expect(
        resolveWeekToShow({
          weekInUrl,
          pickedOn: "2026-12-06",
          today: "2026-12-06",
        }),
      ).toBe(weekInUrl);
    }
  });

  it("B-20 10번: 주는 있는데 고른 날이 없거나 형식이 틀리면 오늘이 속한 주다", () => {
    for (const pickedOn of [
      null,
      undefined,
      "",
      "abc",
      "2026-13-45",
      "12-06",
    ]) {
      expect(
        resolveWeekToShow({
          weekInUrl: "2026-12-14",
          pickedOn,
          today: "2026-12-06",
        }),
        JSON.stringify(pickedOn),
      ).toBe("2026-11-30");
    }
  });

  it("B-20 10번: 고른 날이 오늘보다 뒤(있을 수 없는 값)여도 오늘이 속한 주다", () => {
    expect(
      resolveWeekToShow({
        weekInUrl: "2026-12-14",
        pickedOn: "2026-12-07",
        today: "2026-12-06",
      }),
    ).toBe("2026-11-30");
  });
});

describe("고른 요일도 같은 규칙이다 (N8, docs/design.md 1.2)", () => {
  const today = "2026-12-06";

  it("같은 날 고른 요일이 보여줄 주 안에 있으면 유지한다", () => {
    expect(
      resolveDayToShow({
        weekStart: "2026-12-07",
        dayInUrl: "2026-12-10",
        pickedOn: today,
        today,
      }),
    ).toBe("2026-12-10");
  });

  it("날짜가 바뀌었으면 이번 주에서는 오늘이 골라진다", () => {
    expect(
      resolveDayToShow({
        weekStart: "2026-11-30",
        dayInUrl: "2026-12-01",
        pickedOn: "2026-12-05",
        today,
      }),
    ).toBe("2026-12-06");
  });

  it("값이 없으면 이번 주는 오늘, 다른 주는 월요일이다", () => {
    expect(
      resolveDayToShow({
        weekStart: "2026-11-30",
        dayInUrl: null,
        pickedOn: null,
        today,
      }),
    ).toBe("2026-12-06");
    expect(
      resolveDayToShow({
        weekStart: "2026-12-07",
        dayInUrl: undefined,
        pickedOn: today,
        today,
      }),
    ).toBe("2026-12-07");
  });

  it("주소의 날짜가 보여줄 주 밖이거나 형식이 틀리면 기본 요일이다", () => {
    for (const dayInUrl of ["2026-12-01", "abc", "2026-13-45", ""]) {
      expect(
        resolveDayToShow({
          weekStart: "2026-12-07",
          dayInUrl,
          pickedOn: today,
          today,
        }),
        dayInUrl,
      ).toBe("2026-12-07");
    }
  });
});
