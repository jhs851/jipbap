import { describe, expect, it } from "vitest";
import { bodyConsentVersions } from "./body-consent.ts";
import { devBodyConsentVersion } from "./body-consent-dev-version.ts";

// B3-45 준비: 개발 서버에서만 받는 몸 정보 동의 시험 버전 (docs/api-v3.md 8.2). 운영(Vercel)·운영 DB·E2E 서버에서는 받지 않는다.
// 버전 모듈은 바꿔 끼우지 않는다(실제 값). B3-47 뒤에 실제 버전이 생겨도 이 테스트가 깨지지 않게 "들어 있음/없음"만 본다.

const DEV_REF = "devprojectref0000001";
const PROD_REF = "prodprojectref000002";
const pooler = (ref: string, port = 6543) =>
  `postgresql://postgres.${ref}:pw@aws-0-ap-northeast-2.pooler.supabase.com:${port}/postgres`;

/** `next dev` + .env.local의 개발용 Supabase 주소 + 두 변수. */
const DEV_SERVER = {
  NODE_ENV: "development",
  DATABASE_URL: pooler(DEV_REF),
  BODY_CONSENT_DEV_VERSION: "dev-b3-45",
  BODY_CONSENT_DEV_PROJECT_REF: DEV_REF,
};

describe("개발 서버에서 두 변수를 켜면 시험 버전을 받는다", () => {
  it("devBodyConsentVersion → dev-b3-45, ①·② 모두 받고 지금 버전이 없으면 그것을 알린다", () => {
    expect(devBodyConsentVersion(DEV_SERVER)).toBe("dev-b3-45");
    for (const kind of ["body_storage", "body_ai"] as const) {
      const versions = bodyConsentVersions(kind, DEV_SERVER);
      expect(versions.accepted).toContain("dev-b3-45");
      expect(versions.accepted).not.toContain("e2e-test");
      expect(versions.current).not.toBeNull();
    }
  });

  it("세션 풀러 주소(5432)여도 ref가 같으면 받는다", () => {
    expect(
      devBodyConsentVersion({
        ...DEV_SERVER,
        DATABASE_URL: pooler(DEV_REF, 5432),
      }),
    ).toBe("dev-b3-45");
  });
});

describe("하나라도 어긋나면 받지 않는다 (운영에 새지 않음)", () => {
  it.each([
    [
      "Vercel 운영 배포본",
      { ...DEV_SERVER, VERCEL: "1", VERCEL_ENV: "production" },
    ],
    ["Vercel 미리 보기", { ...DEV_SERVER, VERCEL_URL: "x.vercel.app" }],
    [
      "next build·next start (NODE_ENV production)",
      { ...DEV_SERVER, NODE_ENV: "production" },
    ],
    [
      "운영 DB 주소 (ref가 다름)",
      { ...DEV_SERVER, DATABASE_URL: pooler(PROD_REF) },
    ],
    [
      "로컬 DB",
      {
        ...DEV_SERVER,
        DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
      },
    ],
    [
      "Supabase 직접 연결 주소 (풀러가 아님)",
      {
        ...DEV_SERVER,
        DATABASE_URL: `postgresql://postgres:pw@db.${DEV_REF}.supabase.co:5432/postgres`,
      },
    ],
    ["DB 주소 없음", { ...DEV_SERVER, DATABASE_URL: undefined }],
    [
      "ref 변수 없음",
      { ...DEV_SERVER, BODY_CONSENT_DEV_PROJECT_REF: undefined },
    ],
    ["버전 변수 없음", { ...DEV_SERVER, BODY_CONSENT_DEV_VERSION: "" }],
    [
      // B3-47 뒤 실제 문구 버전(2026-12-07)은 원래 받는 목록에 있으므로, 목록에 없는 날짜로 "날짜 모양은 받지 않음"을 본다
      "버전이 날짜 모양 (실제 문구 버전과 겹칠 수 있음)",
      { ...DEV_SERVER, BODY_CONSENT_DEV_VERSION: "2099-01-01" },
    ],
    [
      "버전이 e2e-test",
      { ...DEV_SERVER, BODY_CONSENT_DEV_VERSION: "e2e-test" },
    ],
    ["버전에 대문자", { ...DEV_SERVER, BODY_CONSENT_DEV_VERSION: "dev-B3" }],
    ["오늘 고정이 켜진 서버", { ...DEV_SERVER, E2E_TODAY: "2026-12-07" }],
  ])("%s → null, 받는 목록에 없음", (_name, env) => {
    expect(devBodyConsentVersion(env)).toBeNull();
    for (const kind of ["body_storage", "body_ai"] as const) {
      const versions = bodyConsentVersions(kind, env);
      expect(versions.accepted).not.toContain(env.BODY_CONSENT_DEV_VERSION);
      expect(versions.current).not.toBe(env.BODY_CONSENT_DEV_VERSION);
    }
  });
});

describe("E2E 서버의 e2e-test 길과 겹치지 않는다", () => {
  it("E2E 서버(오늘 고정 + E2E 로컬 DB)에 두 변수가 있어도 e2e-test만 더한다", () => {
    const env = {
      ...DEV_SERVER,
      E2E_TODAY: "2026-12-07",
      DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:54329/postgres",
    };
    for (const kind of ["body_storage", "body_ai"] as const) {
      const versions = bodyConsentVersions(kind, env);
      expect(versions.accepted).toContain("e2e-test");
      expect(versions.accepted).not.toContain("dev-b3-45");
    }
  });
});
