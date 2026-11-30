import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { isTodayFixed, readFixedToday } from "./fixed-today.ts";

// B-21 1·2번: E2E 테스트용 "오늘 고정". 서버의 getToday(data/today.ts)가 이 함수의 결과를 쓴다.

describe("B-21 1번: 오늘 고정 값을 주면 서버의 오늘이 그 날짜다", () => {
  it("E2E_TODAY=2026-12-06이면 2026-12-06이다", () => {
    expect(readFixedToday({ E2E_TODAY: "2026-12-06" }, undefined)).toBe(
      "2026-12-06",
    );
  });

  it("고정 값을 주지 않으면 null이다 (실제 한국 날짜를 쓴다). 빈 값도 주지 않은 것이다", () => {
    expect(readFixedToday({}, undefined)).toBeNull();
    expect(readFixedToday({ E2E_TODAY: "" }, undefined)).toBeNull();
    expect(readFixedToday({ E2E_TODAY: "  " }, undefined)).toBeNull();
  });

  it("고정이 켜져 있을 때는 요청에 실린 날짜(머리글 X-E2E-Today)가 먼저 쓰인다 (테스트 도중에 날짜를 바꿀 때)", () => {
    const env = { E2E_TODAY: "2026-12-02" };
    expect(readFixedToday(env, "2026-12-03")).toBe("2026-12-03");
    expect(readFixedToday(env, undefined)).toBe("2026-12-02");
  });

  it("요청에 실린 값이 날짜가 아니면 무시하고 환경 변수의 날짜를 쓴다", () => {
    const env = { E2E_TODAY: "2026-12-02" };
    for (const value of ["abc", "", "2026-13-45", "2026-12-3"]) {
      expect(readFixedToday(env, value), value).toBe("2026-12-02");
    }
  });

  it("고정이 꺼져 있으면 요청에 실린 값만으로는 날짜가 바뀌지 않는다", () => {
    expect(readFixedToday({}, "2026-12-03")).toBeNull();
    expect(isTodayFixed({})).toBe(false);
  });

  it("환경 변수의 값이 날짜가 아니면 조용히 실제 날짜로 넘어가지 않고 오류를 낸다", () => {
    for (const value of ["tomorrow", "2026-12-6", "2026-02-30", "20261206"]) {
      expect(() => readFixedToday({ E2E_TODAY: value }, undefined)).toThrow(
        "E2E_TODAY 값이 날짜가 아닙니다",
      );
    }
  });
});

describe("B-21 2번: Vercel에서 도는 배포본은 오늘 고정 값을 읽지 않는다", () => {
  it("VERCEL=1이면 E2E_TODAY가 설정돼 있어도 null이다 (실제 날짜를 쓴다)", () => {
    const env = { E2E_TODAY: "2026-12-06", VERCEL: "1" };
    expect(isTodayFixed(env)).toBe(false);
    expect(readFixedToday(env, undefined)).toBeNull();
  });

  it("요청에 실린 값도 읽지 않는다", () => {
    expect(
      readFixedToday({ E2E_TODAY: "2026-12-06", VERCEL: "1" }, "2026-12-03"),
    ).toBeNull();
  });

  it("Vercel이 넣어 주는 다른 변수(VERCEL_ENV, VERCEL_URL)만 있어도 읽지 않는다", () => {
    for (const marker of [
      { VERCEL_ENV: "production" },
      { VERCEL_ENV: "preview" },
      { VERCEL_URL: "example.vercel.app" },
    ]) {
      expect(
        readFixedToday({ E2E_TODAY: "2026-12-06", ...marker }, undefined),
      ).toBeNull();
    }
  });

  it("Vercel에서는 값이 날짜 모양이 아니어도 오류를 내지 않는다 (아예 읽지 않는다)", () => {
    expect(
      readFixedToday({ E2E_TODAY: "abc", VERCEL: "1" }, undefined),
    ).toBeNull();
  });
});

describe("서버의 getToday는 고정 값과 한국 시간 계산만 쓴다", () => {
  it("data/today.ts는 readFixedToday의 결과가 없을 때 todayInKorea(new Date())를 돌려준다", () => {
    const source = readFileSync(
      resolve(process.cwd(), "data/today.ts"),
      "utf8",
    );
    expect(source).toContain(
      "return readFixedToday(process.env, undefined) ?? todayInKorea(new Date());",
    );
    expect(source).toContain("return todayInKorea(new Date());");
    expect(source).toContain("await io();");
  });

  it("B2-24: 웹 화면의 쿠키 e2e-today를 더는 읽지 않는다", () => {
    const source = readFileSync(
      resolve(process.cwd(), "data/today.ts"),
      "utf8",
    );
    expect(source).not.toContain("cookies()");
    expect(source).not.toContain("next/headers");
  });

  it("앱용 API의 getTodayForApi는 머리글 X-E2E-Today를 같은 readFixedToday로 읽는다 (B2-01 4번)", () => {
    const source = readFileSync(
      resolve(process.cwd(), "data/today.ts"),
      "utf8",
    );
    expect(source).toContain("request.headers.get(FIXED_TODAY_HEADER)");
    expect(source).toContain("readFixedToday(process.env, header)");
  });
});
