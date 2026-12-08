import { describe, expect, it } from "vitest";
import { bodyConsentVersionsOf } from "./body-consent.ts";
import {
  BODY_AI_CONSENT_VERSION,
  BODY_AI_CONSENT_VERSIONS,
  BODY_CONSENT_E2E_VERSION,
  BODY_STORAGE_CONSENT_VERSION,
  BODY_STORAGE_CONSENT_VERSIONS,
} from "./body-consent-versions.ts";

// B3-40 후속 (가): 운영·개발 서버(E2E 아님)의 ①·② 받는 목록 — 바꿔 끼우지 않은 실제 값으로 본다.
// B3-47(첫 배포, 359행): 첫 문구 버전은 D3-16 문구 날짜 2026-12-07이다. 시험 버전은 어느 때도 들어가면 안 된다.

const FIRST_VERSION = "2026-12-07";

describe("①·② 받는 버전 (실제 값)", () => {
  it("B3-47 뒤: 받는 목록과 지금 버전이 첫 문구 버전 2026-12-07 하나다 (앱의 D3-16 문구와 같은 날짜, B3-47 3번)", () => {
    expect(BODY_STORAGE_CONSENT_VERSIONS).toEqual([FIRST_VERSION]);
    expect(BODY_AI_CONSENT_VERSIONS).toEqual([FIRST_VERSION]);
    expect(BODY_STORAGE_CONSENT_VERSION).toBe(FIRST_VERSION);
    expect(BODY_AI_CONSENT_VERSION).toBe(FIRST_VERSION);
    for (const kind of ["body_storage", "body_ai"] as const) {
      expect(bodyConsentVersionsOf(kind, { e2e: false })).toEqual({
        accepted: [FIRST_VERSION],
        current: FIRST_VERSION,
      });
    }
  });

  it("E2E가 아니면 시험 버전은 받는 목록에도 지금 버전에도 없다 (B3-47 뒤에도)", () => {
    expect(BODY_STORAGE_CONSENT_VERSIONS).not.toContain(
      BODY_CONSENT_E2E_VERSION,
    );
    expect(BODY_AI_CONSENT_VERSIONS).not.toContain(BODY_CONSENT_E2E_VERSION);
    for (const kind of ["body_storage", "body_ai"] as const) {
      const versions = bodyConsentVersionsOf(kind, { e2e: false });
      expect(versions.accepted).not.toContain(BODY_CONSENT_E2E_VERSION);
      expect(versions.current).not.toBe(BODY_CONSENT_E2E_VERSION);
    }
  });

  it("E2E면 시험 버전도 받고, 지금 버전은 실제 지금 버전이다 (지금 버전이 있으면 시험 버전으로 알리지 않음)", () => {
    expect(bodyConsentVersionsOf("body_storage", { e2e: true })).toEqual({
      accepted: [FIRST_VERSION, BODY_CONSENT_E2E_VERSION],
      current: FIRST_VERSION,
    });
  });
});
