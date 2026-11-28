import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { todayInKorea } from "./today.ts";

// B-20 1·2번: 현재 시각을 받아 한국 시간 기준 날짜를 돌려주는 순수 함수.
// 기대값은 docs/tickets.md B-20에서 옮겨 적었다.

describe("B-20 1번: 한국 시간 기준의 오늘 (S4)", () => {
  it("2026-12-05T15:00:00Z는 한국 시간 12월 6일 0시라서 2026-12-06이다", () => {
    expect(todayInKorea(new Date("2026-12-05T15:00:00Z"))).toBe("2026-12-06");
  });

  it("1초 전인 2026-12-05T14:59:59Z는 2026-12-05다", () => {
    expect(todayInKorea(new Date("2026-12-05T14:59:59Z"))).toBe("2026-12-05");
  });

  it("해와 달이 바뀌는 자정도 한국 시간으로 넘긴다", () => {
    expect(todayInKorea(new Date("2026-12-31T14:59:59Z"))).toBe("2026-12-31");
    expect(todayInKorea(new Date("2026-12-31T15:00:00Z"))).toBe("2027-01-01");
    expect(todayInKorea(new Date("2028-02-28T15:00:00Z"))).toBe("2028-02-29");
  });

  it("실행하는 곳의 시간대(TZ)가 달라도 결과가 같다", () => {
    const original = process.env.TZ;
    try {
      for (const zone of ["UTC", "America/Los_Angeles", "Pacific/Kiritimati"]) {
        process.env.TZ = zone;
        expect(todayInKorea(new Date("2026-12-05T15:00:00Z")), zone).toBe(
          "2026-12-06",
        );
        expect(todayInKorea(new Date("2026-12-05T14:59:59Z")), zone).toBe(
          "2026-12-05",
        );
      }
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });
});

describe("B-20 2번: DB·네트워크·서버 전용 코드 없이 돈다 (R3)", () => {
  it("domain/today.ts는 아무것도 import하지 않고 시계를 직접 읽지 않는다", () => {
    const source = readFileSync(
      resolve(process.cwd(), "domain/today.ts"),
      "utf8",
    );
    const code = source
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    expect(code).not.toMatch(/\bimport\b/);
    expect(code).not.toMatch(/Date\.now|new Date\(\s*\)|process\./);
  });
});
