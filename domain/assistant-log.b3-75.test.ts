import { describe, expect, it } from "vitest";
import { assistantLogConsentVersionsOf } from "./assistant-log.ts";
import {
  ASSISTANT_LOG_CONSENT_VERSION,
  ASSISTANT_LOG_CONSENT_VERSIONS,
} from "./assistant-log-consent-versions.ts";

// B3-75 → B3-80: 바꿔 끼우지 않은 실제 값을 고정한다. 첫 버전은 D3-38 문구 버전 "2026-12-11"이다 (design-v3 33.9, api-v3 19.5).
// "목록이 빈 때"(지금 버전 null, 동의 400) 갈래는 app/api/me/assistant-log-consent.b3-75.test.ts가 버전 모듈을 바꿔 끼워 본다.

describe("기록 동의 버전 (실제 값)", () => {
  it("B3-80: 받는 목록은 2026-12-11 하나이고 지금 버전도 2026-12-11", () => {
    expect(ASSISTANT_LOG_CONSENT_VERSIONS).toEqual(["2026-12-11"]);
    expect(ASSISTANT_LOG_CONSENT_VERSION).toBe("2026-12-11");
    expect(assistantLogConsentVersionsOf({ e2e: false })).toEqual({
      accepted: ["2026-12-11"],
      current: "2026-12-11",
    });
  });

  it("E2E 서버만 시험 버전을 더 받고, 지금 버전은 실제 문구 버전이다", () => {
    expect(assistantLogConsentVersionsOf({ e2e: true })).toEqual({
      accepted: ["2026-12-11", "e2e-test"],
      current: "2026-12-11",
    });
  });
});
