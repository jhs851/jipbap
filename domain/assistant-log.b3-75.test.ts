import { describe, expect, it } from "vitest";
import { assistantLogConsentVersionsOf } from "./assistant-log.ts";
import {
  ASSISTANT_LOG_CONSENT_VERSION,
  ASSISTANT_LOG_CONSENT_VERSIONS,
} from "./assistant-log-consent-versions.ts";

// B3-75: D3-38 문구 전에는 받는 버전이 없어 운영·개발 서버에서 기록 동의를 받을 수 없다 (★21, api-v3 19.5).
// 바꿔 끼우지 않은 실제 값을 고정한다. 첫 버전을 넣을 때 이 테스트를 그 값으로 고친다.

describe("기록 동의 버전 (실제 값)", () => {
  it("D3-38 전: 받는 목록이 비어 있고 지금 버전은 null", () => {
    expect(ASSISTANT_LOG_CONSENT_VERSIONS).toEqual([]);
    expect(ASSISTANT_LOG_CONSENT_VERSION).toBeNull();
    expect(assistantLogConsentVersionsOf({ e2e: false })).toEqual({
      accepted: [],
      current: null,
    });
  });

  it("E2E 서버만 시험 버전을 받고 그것을 지금 버전으로 알린다", () => {
    expect(assistantLogConsentVersionsOf({ e2e: true })).toEqual({
      accepted: ["e2e-test"],
      current: "e2e-test",
    });
  });
});
