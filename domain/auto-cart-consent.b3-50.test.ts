import { beforeEach, describe, expect, it, vi } from "vitest";

// 묶음 라 B3-50 (docs/api-v3.md 10.4): 받는 버전과 지금 버전, E2E 시험 버전. 버전 모듈을 바꿔 끼워 목록을 넣어 본다.

const versions = vi.hoisted(() => ({
  accepted: [] as string[],
  current: null as string | null,
}));
vi.mock("./auto-cart-consent-versions.ts", () => ({
  get AUTO_CART_CONSENT_VERSIONS() {
    return versions.accepted;
  },
  get AUTO_CART_CONSENT_VERSION() {
    return versions.current;
  },
  AUTO_CART_CONSENT_E2E_VERSION: "e2e-test",
}));

const { autoCartConsentVersionsOf, isAcceptedAutoCartConsentVersion } =
  await import("./auto-cart-consent.ts");

beforeEach(() => {
  versions.accepted = [];
  versions.current = null;
});

describe("autoCartConsentVersionsOf", () => {
  it("운영·개발 서버(e2e 아님)는 목록 그대로 — 비어 있으면 받는 것이 없고 지금 버전 null", () => {
    expect(autoCartConsentVersionsOf({ e2e: false })).toEqual({
      accepted: [],
      current: null,
    });
    versions.accepted = ["2026-12-10"];
    versions.current = "2026-12-10";
    expect(autoCartConsentVersionsOf({ e2e: false })).toEqual({
      accepted: ["2026-12-10"],
      current: "2026-12-10",
    });
  });

  it("E2E 서버는 시험 버전을 더 받고, 지금 버전이 없으면 시험 버전을 알린다", () => {
    expect(autoCartConsentVersionsOf({ e2e: true })).toEqual({
      accepted: ["e2e-test"],
      current: "e2e-test",
    });
    versions.accepted = ["2026-12-10"];
    versions.current = "2026-12-10";
    expect(autoCartConsentVersionsOf({ e2e: true })).toEqual({
      accepted: ["2026-12-10", "e2e-test"],
      current: "2026-12-10",
    });
  });
});

describe("isAcceptedAutoCartConsentVersion", () => {
  const accepted = { accepted: ["2026-12-10"], current: "2026-12-10" };

  it("받는 목록 안의 글자만 받는다", () => {
    expect(isAcceptedAutoCartConsentVersion(accepted, "2026-12-10")).toBe(true);
  });

  it.each([
    "2026-12-09",
    "",
    "e2e-test",
    null,
    undefined,
    20261210,
    ["2026-12-10"],
  ])("%j → 받지 않음", (version) => {
    expect(isAcceptedAutoCartConsentVersion(accepted, version)).toBe(false);
  });

  it("목록이 비면 아무것도 받지 않는다", () => {
    expect(
      isAcceptedAutoCartConsentVersion(
        { accepted: [], current: null },
        "2026-12-10",
      ),
    ).toBe(false);
  });
});
