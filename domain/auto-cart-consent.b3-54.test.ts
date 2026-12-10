import { describe, expect, it } from "vitest";
import { autoCartViewOf } from "./auto-cart-consent.ts";

// 묶음 라 B3-54 (docs/api-v3.md 12.1): 앱(세션 쿠키)의 자동 담기 상태는 Safari 토큰과 같은 규칙이다.

describe("autoCartViewOf: 앱은 Safari와 같다", () => {
  const cases = [
    { autoCartEnabled: false, hasCurrentConsent: false, state: "off" },
    { autoCartEnabled: false, hasCurrentConsent: true, state: "off" },
    {
      autoCartEnabled: true,
      hasCurrentConsent: false,
      state: "consent_required",
    },
    { autoCartEnabled: true, hasCurrentConsent: true, state: "on" },
  ] as const;

  it.each(cases)(
    "켜짐 $autoCartEnabled, 동의 $hasCurrentConsent → $state, consentVersion은 지금 버전",
    ({ autoCartEnabled, hasCurrentConsent, state }) => {
      for (const currentVersion of ["2026-12-09", null]) {
        const input = { autoCartEnabled, hasCurrentConsent, currentVersion };
        const app = autoCartViewOf({ ...input, client: "app" });
        expect(app).toEqual({ state, consentVersion: currentVersion });
        expect(app).toEqual(autoCartViewOf({ ...input, client: "safari" }));
      }
    },
  );

  it("PC 토큰만 동의를 묻지 않는다 (팀 기본값 5): 켜짐 + 동의 없음이면 PC는 on, 앱은 consent_required", () => {
    const input = {
      autoCartEnabled: true,
      hasCurrentConsent: false,
      currentVersion: "v1",
    };
    expect(autoCartViewOf({ ...input, client: "pc" })).toEqual({
      state: "on",
      consentVersion: null,
    });
    expect(autoCartViewOf({ ...input, client: "app" }).state).toBe(
      "consent_required",
    );
  });
});
