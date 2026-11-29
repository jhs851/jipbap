import { describe, expect, it } from "vitest";
import { readPathId } from "./path-id.ts";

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
