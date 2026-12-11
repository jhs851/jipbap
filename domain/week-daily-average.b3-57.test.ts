import { describe, expect, it } from "vitest";
import { type AveragedDay, weekDailyAverage } from "./week-daily-average.ts";

// 묶음 바 B3-57 (C-12): 한 주의 하루 평균 규칙 (docs/api-v3.md 16.1).

const day = (
  date: string,
  status: AveragedDay["status"],
  kcal: number,
  proteinG: number,
  carbG: number | null = 200,
  fatG: number | null = 50,
): AveragedDay => ({ date, status, kcal, proteinG, carbG, fatG });

describe("B3-57 2번: 판정한 날(met·missed)만 평균, 판정 제외 날은 뺀다", () => {
  it("api-v3 16.1의 계산 예: 6일 평균, 치팅 있는 일요일은 뺌, 소수 첫째 자리", () => {
    const week = [
      day("2026-12-07", "met", 1800, 170),
      day("2026-12-08", "met", 1790, 168),
      day("2026-12-09", "missed", 1645, 118),
      day("2026-12-10", "met", 1820, 171),
      day("2026-12-11", "missed", 1645, 125),
      day("2026-12-12", "met", 1805, 166),
      day("2026-12-13", "excluded", 900, 60),
    ];
    expect(weekDailyAverage(week)).toEqual({
      countedDays: [
        "2026-12-07",
        "2026-12-08",
        "2026-12-09",
        "2026-12-10",
        "2026-12-11",
        "2026-12-12",
      ],
      skippedDays: ["2026-12-13"],
      kcal: 1750.8,
      proteinG: 153,
      carbG: 200,
      fatG: 50,
    });
  });

  it("탄수·지방은 넣는 날 중 하나라도 값이 없으면 null (뺀 날의 null은 상관없음)", () => {
    expect(
      weekDailyAverage([
        day("2026-12-07", "met", 1800, 170, 210, null),
        day("2026-12-08", "met", 1800, 170, 190, 40),
        day("2026-12-09", "excluded", 900, 60, null, null),
      ]),
    ).toMatchObject({ carbG: 200, fatG: null });
  });
});

describe("B3-57 3번: 넣을 날이 없으면 숫자를 만들지 않는다", () => {
  it("빈 주·모두 판정 제외면 null", () => {
    expect(weekDailyAverage([])).toBeNull();
    expect(
      weekDailyAverage([
        day("2026-12-07", "excluded", 900, 60),
        day("2026-12-08", "excluded", 1000, 70),
      ]),
    ).toBeNull();
  });
});
