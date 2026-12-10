import { describe, expect, it } from "vitest";
import { autoCartViewOf } from "./auto-cart-consent.ts";

// 묶음 라 B3-54 (docs/api-v3.md 12.1): 앱(세션 쿠키)의 자동 담기 상태.
// 옛 Safari 토큰과 같은 규칙이었고, PC 토큰만 동의를 묻지 않았다(팀 기본값 5). 확장 토큰은 라-4(B3-53)로 없어져
// 부른 쪽(client) 인자도 지웠다.

describe("autoCartViewOf (10.3·12.1 표)", () => {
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
        expect(
          autoCartViewOf({
            autoCartEnabled,
            hasCurrentConsent,
            currentVersion,
          }),
        ).toEqual({ state, consentVersion: currentVersion });
      }
    },
  );
});
