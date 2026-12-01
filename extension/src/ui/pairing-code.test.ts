import { describe, expect, it } from "vitest";
import {
  asPairReply,
  formatPairingCode,
  pairFailureText,
  pairingDigits,
} from "./pairing-code.ts";

// 연결 칸의 코드 (design-v3 35.3)

describe("코드 칸", () => {
  it.each([
    [" 4821 0937 ", "48210937"],
    ["4821-0937", "48210937"],
    ["48210937123", "48210937"],
    ["48a2", "482"],
    ["", ""],
  ])("%j → 숫자만 앞 8개 %j", (input, digits) => {
    expect(pairingDigits(input)).toBe(digits);
  });

  it.each([
    ["4821", "4821"],
    ["48210", "4821 0"],
    ["48210937", "4821 0937"],
  ])("%s는 네 자리마다 띄워 %j", (digits, shown) => {
    expect(formatPairingCode(digits)).toBe(shown);
  });

  it("띄운 값을 다시 고쳐도 숫자만 남는다", () => {
    expect(pairingDigits(`${formatPairingCode("4821093")}7`)).toBe("48210937");
  });
});

describe("실패 글", () => {
  it.each([
    [125, "시도가 너무 많습니다. 3분 뒤 다시 해 주세요."],
    [60, "시도가 너무 많습니다. 1분 뒤 다시 해 주세요."],
    [1, "시도가 너무 많습니다. 1분 뒤 다시 해 주세요."],
    [0, "시도가 너무 많습니다. 1분 뒤 다시 해 주세요."],
    [null, "시도가 너무 많습니다. 잠시 뒤 다시 해 주세요."],
  ])("Retry-After %s초 → %s", (seconds, text) => {
    expect(
      pairFailureText({ kind: "too-many", retryAfterSeconds: seconds }),
    ).toBe(text);
  });

  it("답이 없거나 모양이 틀리면 연결하지 못했습니다", () => {
    expect(asPairReply(null)).toEqual({ kind: "failed" });
    expect(asPairReply({ kind: "other" })).toEqual({ kind: "failed" });
    expect(pairFailureText(asPairReply(null) as { kind: "failed" })).toBe(
      "연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
    );
  });
});
