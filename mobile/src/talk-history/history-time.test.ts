import { formatHistoryMoment } from "./history-time";

// 지금: 한국 2026-12-07(월) 10:00
const NOW = new Date("2026-12-07T01:00:00.000Z");

describe("formatHistoryMoment (design-v3 46.2 {때})", () => {
  it("오늘·어제·그 전·올해가 아님", () => {
    expect(formatHistoryMoment("2026-12-07T06:20:00.000Z", NOW)).toBe(
      "오늘 오후 3:20",
    );
    expect(formatHistoryMoment("2026-12-06T06:20:00.000Z", NOW)).toBe(
      "어제 오후 3:20",
    );
    expect(formatHistoryMoment("2026-12-05T06:20:00.000Z", NOW)).toBe(
      "12.5(토) 오후 3:20",
    );
    expect(formatHistoryMoment("2025-12-05T06:20:00.000Z", NOW)).toBe(
      "2025.12.5(금) 오후 3:20",
    );
  });

  it("한국 날짜로 가른다 (UTC 전날 밤 = 한국 오늘 아침), 자정·정오는 12", () => {
    expect(formatHistoryMoment("2026-12-06T15:00:00.000Z", NOW)).toBe(
      "오늘 오전 12:00",
    );
    expect(formatHistoryMoment("2026-12-07T03:05:00.000Z", NOW)).toBe(
      "오늘 오후 12:05",
    );
  });
});
