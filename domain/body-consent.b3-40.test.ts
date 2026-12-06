import { describe, expect, it } from "vitest";
import { bodyConsentVersionsOf } from "./body-consent.ts";
import {
  BODY_AI_CONSENT_VERSION,
  BODY_AI_CONSENT_VERSIONS,
  BODY_CONSENT_E2E_VERSION,
  BODY_STORAGE_CONSENT_VERSION,
  BODY_STORAGE_CONSENT_VERSIONS,
} from "./body-consent-versions.ts";

// B3-40 후속 (가): 운영·개발 서버(E2E 아님)에서 ①·②의 받는 목록은 비어 있다 — 바꿔 끼우지 않은 실제 값으로 본다.
// B3-47(첫 배포)에서 첫 문구 버전을 넣으면 첫 묶음의 기대값을 그 버전으로 고친다. 시험 버전은 어느 때도 들어가면 안 된다.

describe("①·② 받는 버전 (실제 값)", () => {
  it("B3-47 전: 받는 목록이 비어 있고 지금 버전이 없다 (운영에서 몸 정보 저장이 켜지지 않음, 공통 사실 5)", () => {
    expect(BODY_STORAGE_CONSENT_VERSIONS).toEqual([]);
    expect(BODY_AI_CONSENT_VERSIONS).toEqual([]);
    expect(BODY_STORAGE_CONSENT_VERSION).toBeNull();
    expect(BODY_AI_CONSENT_VERSION).toBeNull();
    for (const kind of ["body_storage", "body_ai"] as const) {
      expect(bodyConsentVersionsOf(kind, { e2e: false })).toEqual({
        accepted: [],
        current: null,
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

  it("E2E면 시험 버전을 받고 지금 버전으로 알린다", () => {
    expect(bodyConsentVersionsOf("body_storage", { e2e: true })).toEqual({
      accepted: [BODY_CONSENT_E2E_VERSION],
      current: BODY_CONSENT_E2E_VERSION,
    });
  });
});
