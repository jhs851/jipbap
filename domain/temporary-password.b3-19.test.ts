import { describe, expect, it } from "vitest";
import {
  generateTemporaryPassword,
  isTemporaryPasswordExpired,
  TEMPORARY_PASSWORD_ALPHABET,
  temporaryPasswordExpiresAt,
} from "./temporary-password.ts";

// B3-19 임시 비밀번호의 값 규칙 (docs/v3-auth-design.md 7장)

describe("generateTemporaryPassword", () => {
  it("12자이고 헷갈리는 글자 0·O·1·l이 없다", () => {
    for (const ch of "0O1l") {
      expect(TEMPORARY_PASSWORD_ALPHABET).not.toContain(ch);
    }
    expect(new Set(TEMPORARY_PASSWORD_ALPHABET).size).toBe(
      TEMPORARY_PASSWORD_ALPHABET.length,
    );
    let seed = 7;
    const password = generateTemporaryPassword((max) => {
      seed = (seed * 31 + 11) % 1009;
      return seed % max;
    });
    expect(password).toHaveLength(12);
    expect(password).toMatch(/^[^0O1l]+$/);
  });

  it("같은 무작위 수면 같은 값이다 (맨 앞·맨 뒤 글자까지 고를 수 있다)", () => {
    expect(generateTemporaryPassword(() => 0)).toBe("AAAAAAAAAAAA");
    expect(generateTemporaryPassword((max) => max - 1)).toBe("999999999999");
  });
});

describe("만료 경계: 만든 시각 + 24시간 정각부터 못 쓴다 (B3-19 3번)", () => {
  const issued = new Date("2026-12-01T09:00:00.000Z");
  const expiresAt = temporaryPasswordExpiresAt(issued);

  it("끝나는 시각은 24시간 뒤", () => {
    expect(expiresAt.toISOString()).toBe("2026-12-02T09:00:00.000Z");
  });

  it.each([
    ["1밀리초 전", -1, false],
    ["정각", 0, true],
    ["1밀리초 뒤", 1, true],
  ] as const)("%s", (_label, offset, expired) => {
    expect(
      isTemporaryPasswordExpired(
        expiresAt,
        new Date(expiresAt.getTime() + offset),
      ),
    ).toBe(expired);
  });
});
