import { describe, expect, it } from "vitest";
import { isCronRequestAuthorized } from "./cron-auth.ts";

// B-22 2번: 비밀 값(CRON_SECRET)이 없거나 틀리면 거절한다.
const SECRET = "test-secret-0123456789abcdef";

describe("isCronRequestAuthorized", () => {
  it("헤더가 Bearer <CRON_SECRET>과 정확히 같으면 통과한다", () => {
    expect(isCronRequestAuthorized(`Bearer ${SECRET}`, SECRET)).toBe(true);
  });

  it("Authorization 헤더가 없으면 거절한다", () => {
    expect(isCronRequestAuthorized(null, SECRET)).toBe(false);
  });

  it.each([
    ["틀린 값", "Bearer wrong-secret"],
    ["Bearer 없이 값만", SECRET],
    ["소문자 bearer", `bearer ${SECRET}`],
    ["뒤에 공백", `Bearer ${SECRET} `],
    ["앞부분만", `Bearer ${SECRET.slice(0, 8)}`],
    ["빈 값", ""],
  ])("헤더가 %s이면 거절한다", (_label, header) => {
    expect(isCronRequestAuthorized(header, SECRET)).toBe(false);
  });

  it.each([
    ["없음", undefined],
    ["빈 문자열", ""],
  ])("서버의 CRON_SECRET이 %s이면 어떤 헤더도 거절한다", (_label, secret) => {
    expect(isCronRequestAuthorized("Bearer ", secret)).toBe(false);
    expect(isCronRequestAuthorized("Bearer undefined", secret)).toBe(false);
    expect(isCronRequestAuthorized(null, secret)).toBe(false);
  });
});
