import { describe, expect, it } from "vitest";
import { autoCartConsentVersions } from "./auto-cart.ts";

// 묶음 라 B3-50 (docs/api-v3.md 10.4): 쿠팡 위험 안내 동의의 E2E 시험 버전은 E2E 서버에서만 받는다 (몸 정보 동의와 같은 막음).
// 운영의 받는 목록은 비어 있다(designer 문구 확정 전). 목록을 넣은 동작은 app/api/extension/auto-cart-consent.b3-50.test.ts.

const E2E_SERVER = {
  E2E_TODAY: "2026-12-07",
  DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:54329/postgres",
};
const SUPABASE =
  "postgresql://postgres.dev:pw@aws-0-ap-northeast-2.pooler.supabase.com:5432/postgres";

describe("autoCartConsentVersions", () => {
  it("E2E 서버: 시험 버전을 받고 지금 버전으로 알린다 (운영 목록이 빈 동안)", () => {
    const versions = autoCartConsentVersions(E2E_SERVER);
    expect(versions.accepted).toContain("e2e-test");
    expect(versions.current).not.toBeNull();
  });

  it.each([
    ["운영 (Vercel)", { ...E2E_SERVER, VERCEL: "1", VERCEL_ENV: "production" }],
    ["개발 서버 (Supabase, 오늘 고정 없음)", { DATABASE_URL: SUPABASE }],
    [
      "오늘 고정만 있고 DB가 Supabase",
      { E2E_TODAY: "2026-12-07", DATABASE_URL: SUPABASE },
    ],
    [
      "E2E 로컬 DB지만 오늘 고정 없음",
      { DATABASE_URL: E2E_SERVER.DATABASE_URL },
    ],
    ["환경 변수 없음", {}],
  ])("%s → 시험 버전을 받지 않는다", (_name, env) => {
    const versions = autoCartConsentVersions(env);
    expect(versions.accepted).not.toContain("e2e-test");
    expect(versions.current).not.toBe("e2e-test");
  });
});
