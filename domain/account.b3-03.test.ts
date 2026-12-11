import { describe, expect, it } from "vitest";
import {
  APPLICANT_NAME_MAX,
  checkApplication,
  TERMS_VERSION,
  TERMS_VERSIONS,
} from "./account.ts";

// B3-03 2번 신청서 검사의 경계 (이름 1~30자, 앞뒤 공백 제외, 글자 수는 코드 포인트).

const OK = { age14: true, termsVersion: TERMS_VERSION };

describe("checkApplication", () => {
  it("상한은 30자다", () => {
    expect(APPLICANT_NAME_MAX).toBe(30);
  });

  it.each([
    ["한 글자", "가", true],
    ["30자", "가".repeat(30), true],
    ["31자", "가".repeat(31), false],
    ["앞뒤 공백을 빼면 30자", `  ${"a".repeat(30)}\t`, true],
    ["이모지 30개 (코드 포인트 30)", "😀".repeat(30), true],
    ["이모지 31개", "😀".repeat(31), false],
  ])("%s → 통과 %s", (_label, name, ok) => {
    expect(checkApplication({ name, ...OK }).ok).toBe(ok);
  });

  it("이름은 앞뒤 공백을 뗀 값으로 돌려준다", () => {
    expect(checkApplication({ name: "  김심바 ", ...OK })).toEqual({
      ok: true,
      name: "김심바",
      termsVersion: TERMS_VERSION,
    });
  });

  it("받는 가입 동의 버전은 모두 받고, 보낸 버전을 그대로 돌려준다 (설계 7.1, 저장용)", () => {
    expect(TERMS_VERSIONS).toContain(TERMS_VERSION);
    for (const termsVersion of TERMS_VERSIONS) {
      expect(
        checkApplication({ name: "이름", age14: true, termsVersion }),
      ).toEqual({ ok: true, name: "이름", termsVersion });
    }
  });

  it.each([
    ["문자가 아님", 123],
    ["null", null],
    ["빈 글자", ""],
    ["공백뿐", " \n\t "],
  ])("이름 %s → required", (_label, name) => {
    expect(checkApplication({ name, ...OK })).toEqual({
      ok: false,
      errors: [{ field: "name", code: "required" }],
    });
  });

  it.each([
    ["없음", undefined],
    ["false", false],
    ["글자 true", "true"],
    ["1", 1],
  ])("만 14세 %s → required (정확히 true만 받는다)", (_label, age14) => {
    expect(
      checkApplication({ name: "이름", age14, termsVersion: TERMS_VERSION }),
    ).toEqual({ ok: false, errors: [{ field: "age14", code: "required" }] });
  });

  it("받는 가입 동의 버전은 2026-12-11 하나다 (B3-59 1번, decisions 425행)", () => {
    expect(TERMS_VERSIONS).toEqual(["2026-12-11"]);
    expect(TERMS_VERSION).toBe("2026-12-11");
  });

  it.each(["2026-12-01", "2026-12-07", "2026-12-09", "2026-12-10"])(
    "옛 가입 동의 버전 %s → outdated_version (B3-59 2번)",
    (termsVersion) => {
      expect(
        checkApplication({ name: "이름", age14: true, termsVersion }),
      ).toEqual({
        ok: false,
        errors: [{ field: "terms", code: "outdated_version" }],
      });
    },
  );

  it.each([
    ["없음", undefined, "required"],
    ["빈 글자", "", "required"],
    ["옛 버전", "1999-01-01", "outdated_version"],
  ])("가입 동의 %s → %s", (_label, termsVersion, code) => {
    expect(
      checkApplication({ name: "이름", age14: true, termsVersion }),
    ).toEqual({ ok: false, errors: [{ field: "terms", code }] });
  });
});
