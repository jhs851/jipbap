import { describe, expect, it } from "vitest";
import {
  AI_CONSENT_VERSION,
  AI_CONSENT_VERSIONS,
  AI_PHOTO_CONSENT_VERSIONS,
  isAcceptedAiConsentVersion,
  isPhotoAiConsentVersion,
} from "./ai-consent.ts";

// 묶음 바 B3-71 AI 동의 문구 버전 올림 (docs/api-v3.md 15.1, design-v3 60.6, ★ 팀 기본값 13).
// 지금은 1단계다. 3단계(옛 버전 빼기)를 할 때 1단계 칸의 기대를 3단계 칸으로 옮긴다.

describe("B3-71 1번: 1단계 — 새 버전을 받는 목록에 더하고, 앱이 보여 줄 버전은 아직 옛것", () => {
  it("받는 목록은 2026-12-07과 2026-12-11, 보여 줄 버전은 2026-12-07", () => {
    expect([...AI_CONSENT_VERSIONS]).toEqual(["2026-12-07", "2026-12-11"]);
    expect(AI_CONSENT_VERSION).toBe("2026-12-07");
    expect(isAcceptedAiConsentVersion("2026-12-07")).toBe(true);
    expect(isAcceptedAiConsentVersion("2026-12-11")).toBe(true);
    expect(isAcceptedAiConsentVersion("2026-12-01")).toBe(false);
  });

  it("사진 판독은 2026-12-11만 받는다 (★13)", () => {
    expect([...AI_PHOTO_CONSENT_VERSIONS]).toEqual(["2026-12-11"]);
    expect(isPhotoAiConsentVersion("2026-12-11")).toBe(true);
    expect(isPhotoAiConsentVersion("2026-12-07")).toBe(false);
  });
});

describe("세 단계 내내 지키는 것", () => {
  it("보여 줄 버전과 사진 버전은 늘 받는 목록 안이다", () => {
    expect(AI_CONSENT_VERSIONS).toContain(AI_CONSENT_VERSION);
    for (const version of AI_PHOTO_CONSENT_VERSIONS) {
      expect(AI_CONSENT_VERSIONS).toContain(version);
    }
  });

  it("버전은 YYYY-MM-DD라 글자 순서가 날짜 순서다 (앱이 agreedVersion을 글자로 비교, design-v3 60.7)", () => {
    for (const version of AI_CONSENT_VERSIONS) {
      expect(version).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});
