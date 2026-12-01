import { describe, expect, it } from "vitest";
import { readPathId, readPathUserId } from "./path-id.ts";

describe("readPathId: 주소의 id", () => {
  it.each([
    ["1", 1],
    ["12", 12],
    ["9007199254740991", 9007199254740991],
  ])("%s는 %i다", (value, expected) => {
    expect(readPathId(value)).toBe(expected);
  });

  it.each([
    ["abc"],
    ["0"],
    ["-3"],
    ["1.5"],
    ["12abc"],
    ["1e3"],
    [" 12"],
    ["012"],
    [""],
    ["9007199254740992"],
  ])("%j는 null이다", (value) => {
    expect(readPathId(value)).toBeNull();
  });
});

describe("readPathUserId: 관리자 주소의 사용자 id (B3-12)", () => {
  it.each(["abc", "Xy12_-z", "a".repeat(128)])("%s는 그대로", (value) => {
    expect(readPathUserId(value)).toBe(value);
  });

  it.each(["", "a b", "a/b", "아이디", "a".repeat(129), "x;drop"])(
    "%s는 null",
    (value) => {
      expect(readPathUserId(value)).toBeNull();
    },
  );
});
