import { describe, expect, it } from "vitest";
import {
  downloadFileName,
  kstDayStart,
  parseDownloadArgs,
  parseSetupArgs,
  UsageError,
} from "./args.ts";

// B3-79 명령 줄: 계정을 고르지 않음(운영), 기간은 한국 날짜 양끝 포함, 개발 DB 시험만 --dev --email

describe("parseDownloadArgs", () => {
  it("기간을 한국 날짜 0시부터 끝 날짜 다음 날 0시 전까지로 읽는다", () => {
    const args = parseDownloadArgs([
      "--from",
      "2027-01-05",
      "--to",
      "2027-01-11",
    ]);
    expect(args).toMatchObject({
      target: "production",
      from: "2027-01-05",
      to: "2027-01-11",
      out: null,
    });
    expect(args.start.toISOString()).toBe("2027-01-04T15:00:00.000Z");
    expect(args.end.toISOString()).toBe("2027-01-11T15:00:00.000Z");
    expect(downloadFileName(args)).toBe(
      "assistant-log_2027-01-05_2027-01-11.md",
    );
  });

  it("하루만도 받고, pnpm의 -- 구분자와 --out·--dev를 받는다", () => {
    const args = parseDownloadArgs([
      "--",
      "--dev",
      "--from",
      "2027-01-05",
      "--to",
      "2027-01-05",
      "--out",
      "/tmp/x",
    ]);
    expect(args.target).toBe("development");
    expect(args.out).toBe("/tmp/x");
    expect(args.end.getTime() - args.start.getTime()).toBe(24 * 60 * 60 * 1000);
    expect(downloadFileName(args)).toBe(
      "assistant-log-dev_2027-01-05_2027-01-05.md",
    );
  });

  it.each([
    [[], "기간"],
    [["--from", "2027-01-05"], "기간"],
    [["--from", "2027-1-5", "--to", "2027-01-11"], "연-월-일"],
    [["--from", "2027-02-30", "--to", "2027-03-01"], "연-월-일"],
    [["--from", "2027-01-11", "--to", "2027-01-05"], "늦습니다"],
    [
      ["--from", "2027-01-05", "--to", "2027-01-11", "--email", "a@b.c"],
      "알 수 없는",
    ],
    [
      ["--from", "2027-01-05", "--from", "2027-01-06", "--to", "2027-01-11"],
      "알 수 없는",
    ],
    [["--from", "--to", "2027-01-11"], "알 수 없는"],
  ])("잘못된 입력 %j은 거절한다", (argv, message) => {
    expect(() => parseDownloadArgs(argv)).toThrow(UsageError);
    expect(() => parseDownloadArgs(argv)).toThrow(message);
  });
});

describe("parseSetupArgs", () => {
  it("운영은 계정을 받지 않는다 (늘 관리자)", () => {
    expect(parseSetupArgs([])).toEqual({ target: "production" });
    expect(() => parseSetupArgs(["--email", "someone@example.com"])).toThrow(
      "운영에서는 계정을 고르지 않습니다",
    );
  });

  it("개발 DB 시험은 --dev와 이메일을 함께 받는다", () => {
    expect(parseSetupArgs(["--dev", "--email", " X@Example.com "])).toEqual({
      target: "development",
      email: "x@example.com",
    });
    expect(() => parseSetupArgs(["--dev"])).toThrow("이메일이 필요");
  });
});

describe("kstDayStart", () => {
  it("한국 0시는 전날 15시(UTC)이고, 없는 날짜는 null이다", () => {
    expect(kstDayStart("2027-01-01")?.toISOString()).toBe(
      "2026-12-31T15:00:00.000Z",
    );
    expect(kstDayStart("2027-13-01")).toBeNull();
    expect(kstDayStart("2027-01-01T00:00")).toBeNull();
  });
});
