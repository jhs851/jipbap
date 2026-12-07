import { chunksOf, rowsOf } from "./health-rows";

/** 한국 시각 */
function at(text: string): Date {
  return new Date(`${text}+09:00`);
}

describe("건강 앱 값을 보낼 줄로 (api-v3 8.15, F3-33 1번)", () => {
  it("날짜마다 그날 마지막 값 하나, 한국 날짜 기준, 오래된 날부터", () => {
    const rows = rowsOf(
      [
        { value: 74.84, at: at("2026-12-05T21:00:00") },
        { value: 75.2, at: at("2026-12-05T07:00:00") },
        // 한국 12월 7일 0시 30분 = UTC 12월 6일
        { value: 74.1, at: at("2026-12-07T00:30:00") },
      ],
      [{ value: 0.182, at: at("2026-12-05T07:00:00") }],
      null,
    );
    expect(rows).toEqual([
      { date: "2026-12-05", weightKg: 74.84, bodyFatPct: 18.2 },
      { date: "2026-12-07", weightKg: 74.1, bodyFatPct: null },
    ]);
  });

  it("체지방률만 있는 날은 몸무게 없이, 체지방률은 %로 (서버 아래 끝 1.0이 비율을 걸러 낸다)", () => {
    expect(
      rowsOf([], [{ value: 0.217, at: at("2026-12-05T08:00:00") }], null),
    ).toEqual([{ date: "2026-12-05", weightKg: null, bodyFatPct: 21.7 }]);
  });

  it("새 값이 들어온 날만 다시 보낸다 (그날 전체에서 마지막 값을 고른 뒤)", () => {
    const rows = rowsOf(
      [
        { value: 70, at: at("2026-12-04T20:00:00") },
        { value: 71, at: at("2026-12-05T08:00:00") },
        { value: 70.5, at: at("2026-12-05T20:00:00") },
      ],
      [],
      new Set(["2026-12-05"]),
    );
    expect(rows).toEqual([
      { date: "2026-12-05", weightKg: 70.5, bodyFatPct: null },
    ]);
  });

  it("400줄씩 나눈다 (365일은 한 번, 401줄은 둘)", () => {
    expect(chunksOf(Array.from({ length: 365 }, (_, i) => i))).toHaveLength(1);
    const split = chunksOf(Array.from({ length: 401 }, (_, i) => i));
    expect(split.map((chunk) => chunk.length)).toEqual([400, 1]);
  });
});
