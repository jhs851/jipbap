import { describe, expect, it } from "vitest";
import { parseProdReadArgs } from "./args.ts";

describe("parseProdReadArgs", () => {
  it("기본은 운영, 표 모양이다 (pnpm의 -- 구분자는 건너뛴다)", () => {
    expect(parseProdReadArgs(["--", "select 1"])).toEqual({
      target: "production",
      format: "table",
      sql: "select 1",
    });
  });

  it("--dev, --json은 어느 자리에 와도 된다", () => {
    expect(parseProdReadArgs(["select 1", "--json", "--dev"])).toEqual({
      target: "development",
      format: "json",
      sql: "select 1",
    });
  });

  it.each([
    [[]],
    [["select 1", "select 2"]],
    [["--url", "postgresql://x"]],
    [["--dev", "--dev", "select 1"]],
  ])("SQL이 하나가 아니거나 모르는 입력이면 거절한다: %j", (argv) => {
    expect(() => parseProdReadArgs(argv)).toThrow("쓰는 법");
  });
});
