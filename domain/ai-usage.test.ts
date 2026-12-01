import { describe, expect, it } from "vitest";
import {
  AI_MONTHLY_ALERT_USD,
  approxUsdOf,
  crossesMonthlyAlert,
  kstMonthRange,
  kstMonthStart,
} from "./ai-usage.ts";

// B3-14 4·5·6번: 대략 금액, 이번 달 경계(한국 1일 00:00), 전체 월 비용 경보.

describe("kstMonthStart: 한국 시각 매달 1일 00:00", () => {
  it.each([
    // 한국 12월 1일 00:00 = UTC 11월 30일 15:00
    ["2026-11-30T15:00:00.000Z", "2026-11-30T15:00:00.000Z"],
    // 그 1밀리초 전은 한국 11월 30일 23:59:59.999 → 11월
    ["2026-11-30T14:59:59.999Z", "2026-10-31T15:00:00.000Z"],
    // UTC로는 12월 1일이지만 한국은 12월 1일 오전 → 12월
    ["2026-12-01T00:00:00.000Z", "2026-11-30T15:00:00.000Z"],
    // 한국 12월 31일 23:59 → 12월, 한국 1월 1일 00:00 → 새해 1월
    ["2026-12-31T14:59:59.999Z", "2026-11-30T15:00:00.000Z"],
    ["2026-12-31T15:00:00.000Z", "2026-12-31T15:00:00.000Z"],
    // 3월 1일 (2월은 28일)
    ["2027-02-28T15:00:00.000Z", "2027-02-28T15:00:00.000Z"],
    ["2027-02-28T14:59:59.999Z", "2027-01-31T15:00:00.000Z"],
  ])("%s → %s", (now, start) => {
    expect(kstMonthStart(new Date(now)).toISOString()).toBe(start);
  });
});

describe("kstMonthRange: 그달 1일 00:00부터 다음 달 1일 00:00 전까지 (한국)", () => {
  it.each([
    [
      "2026-12-15T03:00:00.000Z",
      "2026-11-30T15:00:00.000Z",
      "2026-12-31T15:00:00.000Z",
    ],
    [
      "2027-02-10T00:00:00.000Z",
      "2027-01-31T15:00:00.000Z",
      "2027-02-28T15:00:00.000Z",
    ],
  ])("%s → [%s, %s)", (now, start, end) => {
    const range = kstMonthRange(new Date(now));
    expect(range.start.toISOString()).toBe(start);
    expect(range.end.toISOString()).toBe(end);
  });
});

describe("approxUsdOf: 토큰 × Sonnet 5.5 가격", () => {
  it("입력 $2, 출력 $10, 캐시 쓰기 $2.5, 캐시 읽기 $0.1 / 100만 토큰", () => {
    expect(
      approxUsdOf({
        input_tokens: 1_000_000,
        output_tokens: 1_000_000,
        cache_creation_input_tokens: 1_000_000,
        cache_read_input_tokens: 1_000_000,
      }),
    ).toBeCloseTo(14.6, 10);
  });

  it("캐시 칸이 없거나 null이면 0으로 본다", () => {
    expect(
      approxUsdOf({
        input_tokens: 500_000,
        output_tokens: 100_000,
        cache_creation_input_tokens: null,
      }),
    ).toBeCloseTo(2, 10);
  });
});

describe("crossesMonthlyAlert: 경보 값을 처음 넘는 호출에서만", () => {
  it.each([
    [0, AI_MONTHLY_ALERT_USD, false],
    [AI_MONTHLY_ALERT_USD, AI_MONTHLY_ALERT_USD + 0.01, true],
    [AI_MONTHLY_ALERT_USD - 1, AI_MONTHLY_ALERT_USD + 1, true],
    [AI_MONTHLY_ALERT_USD + 1, AI_MONTHLY_ALERT_USD + 2, false],
  ])("%d → %d: %s", (before, after, crossed) => {
    expect(crossesMonthlyAlert(before, after)).toBe(crossed);
  });
});
