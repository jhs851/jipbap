import { describe, expect, it } from "vitest";
import { checkUnitAmount, UNIT_AMOUNT_ERRORS } from "./unit-amount.ts";

describe("F2-38 5번: 1개에 든 양 검사 (API 5.5와 같은 규칙)", () => {
  it.each([
    ["500", 500],
    [" 15 ", 15],
    ["0.5", 0.5],
    ["99999.99", 99999.99],
  ])("%s → %s", (text, value) => {
    expect(checkUnitAmount(text)).toEqual({ ok: true, value });
  });

  it.each([
    ["", "1개에 든 양을 넣어 주세요."],
    ["   ", "1개에 든 양을 넣어 주세요."],
    ["0", "1개에 든 양은 0보다 커야 합니다."],
    ["0.00", "1개에 든 양은 0보다 커야 합니다."],
    ["-5", "숫자로 넣어 주세요."],
    ["오백", "숫자로 넣어 주세요."],
    ["1,000", "숫자로 넣어 주세요."],
    ["1e3", "숫자로 넣어 주세요."],
    ["0.505", "소수는 둘째 자리까지 넣어 주세요."],
    ["100000", "99,999.99 이하로 넣어 주세요."],
  ])("%j → %s", (text, message) => {
    const check = checkUnitAmount(text);
    expect(check.ok).toBe(false);
    if (!check.ok) expect(UNIT_AMOUNT_ERRORS[check.reason]).toBe(message);
  });
});
