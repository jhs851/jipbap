import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// B-22 1번: 배포 설정에 하루 한 번 실행되는 예약 작업이 하나 등록돼 있다.
// Vercel Hobby는 하루 1회보다 잦은 식이면 배포가 실패한다 (Vercel 문서 "Usage & Pricing for Cron Jobs", 2026-07-15).
type VercelConfig = {
  regions?: string[];
  crons?: { path: string; schedule: string }[];
};

const config = JSON.parse(
  readFileSync(new URL("../../../../vercel.json", import.meta.url), "utf8"),
) as VercelConfig;

describe("vercel.json crons", () => {
  it("예약 작업은 /api/cron/wake-db 하나뿐이다", () => {
    expect(config.crons).toEqual([
      { path: "/api/cron/wake-db", schedule: expect.any(String) },
    ]);
  });

  it("하루 한 번 도는 식이다 (분·시가 숫자 하나씩, 일·월·요일은 *)", () => {
    const schedule = config.crons?.[0]?.schedule ?? "";
    const [minute, hour, ...rest] = schedule.split(" ");
    expect(minute).toMatch(/^([0-9]|[1-5][0-9])$/);
    expect(hour).toMatch(/^([0-9]|1[0-9]|2[0-3])$/);
    expect(rest).toEqual(["*", "*", "*"]);
  });

  it("경로에 해당하는 route.ts가 있다 (없으면 Vercel이 404를 받는다)", () => {
    expect(existsSync(new URL("./route.ts", import.meta.url))).toBe(true);
  });

  it("함수 리전 설정(icn1)은 그대로다", () => {
    expect(config.regions).toEqual(["icn1"]);
  });
});
