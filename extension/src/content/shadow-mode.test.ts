import { describe, expect, it } from "vitest";
import { shadowModeFor } from "./shadow-mode.ts";

describe("그림자 DOM은 E2E 빌드에서만 열린다 (docs/stack-v2.md 쿠팡 확장 절 E.3)", () => {
  it.each([
    ["production", "closed"],
    ["development", "closed"],
    ["e2e", "open"],
  ])("%s → %s", (mode, expected) => {
    expect(shadowModeFor(mode)).toBe(expected);
  });
});
