import { describe, expect, it } from "vitest";
import { readConnectionTarget } from "../connection-target.ts";
import { readTlsOptionsFor } from "../tls.ts";
import {
  isLocalE2eTarget,
  LOCAL_E2E_DATABASE_URL,
  LOCAL_E2E_PORT,
} from "./local-target.ts";
import { readE2eServerEnv } from "./server-env.ts";

// TLS 예외는 E2E용 로컬 DB에만 걸린다. 개발용·운영용 연결의 인증서 검증은 약해지지 않는다.
// 주소는 지어낸 값이다.

const SUPABASE = [
  { host: "aws-0-ap-northeast-2.pooler.supabase.com", port: 6543 },
  { host: "aws-0-ap-northeast-2.pooler.supabase.com", port: 5432 },
  { host: "db.someprojectref.supabase.co", port: 5432 },
  // 포트만 로컬 E2E와 같게 꾸민 Supabase 주소
  { host: "aws-0-ap-northeast-2.pooler.supabase.com", port: LOCAL_E2E_PORT },
];

describe("TLS 없이 붙는 대상은 E2E용 로컬 DB 하나뿐이다", () => {
  it("127.0.0.1의 정해 둔 포트는 TLS 없이 붙는다", () => {
    const target = { host: "127.0.0.1", port: LOCAL_E2E_PORT };
    expect(isLocalE2eTarget(target, {})).toBe(true);
    expect(readTlsOptionsFor(target, {})).toBe(false);
  });

  it("E2E 때 앱에 넘기는 주소가 바로 그 대상이다", () => {
    const env = readE2eServerEnv();
    expect(env.DATABASE_URL).toBe(LOCAL_E2E_DATABASE_URL);
    const target = readConnectionTarget(env.DATABASE_URL);
    if (!target.ok) throw new Error("주소여야 한다");
    expect(isLocalE2eTarget(target, {})).toBe(true);
    expect(target.password).toBe("");
  });

  it("E2E 서버 환경 변수 한 벌에 로그인 서명 키(32자 이상, 운영 값 아님)와 E2E 서버 주소가 함께 있다", () => {
    const env = readE2eServerEnv();
    expect(Object.keys(env).sort()).toEqual([
      "ANTHROPIC_API_KEY",
      "BETTER_AUTH_SECRET",
      "BETTER_AUTH_URL",
      "DATABASE_URL",
      "DATABASE_URL_SESSION",
    ]);
    expect(env.BETTER_AUTH_SECRET.length).toBeGreaterThanOrEqual(32);
    expect(env.BETTER_AUTH_SECRET).toContain("e2e");
    expect(env.BETTER_AUTH_URL).toBe("http://127.0.0.1:3100");
  });

  it("Supabase 주소는 어떤 포트여도 인증서 검증이 켜진 채다", () => {
    for (const target of SUPABASE) {
      expect(isLocalE2eTarget(target, {}), target.host).toBe(false);
      expect(readTlsOptionsFor(target, {})).toMatchObject({
        rejectUnauthorized: true,
      });
    }
  });

  it("같은 PC라도 다른 포트, localhost 같은 이름, 다른 루프백 표기는 예외가 아니다", () => {
    for (const target of [
      { host: "127.0.0.1", port: 5432 },
      { host: "127.0.0.1", port: 6543 },
      { host: "localhost", port: LOCAL_E2E_PORT },
      { host: "::1", port: LOCAL_E2E_PORT },
      { host: "127.0.0.1.example.com", port: LOCAL_E2E_PORT },
      { host: "0.0.0.0", port: LOCAL_E2E_PORT },
    ]) {
      expect(
        isLocalE2eTarget(target, {}),
        `${target.host}:${target.port}`,
      ).toBe(false);
      expect(readTlsOptionsFor(target, {})).toMatchObject({
        rejectUnauthorized: true,
      });
    }
  });

  it("Vercel에서는 그 주소여도 예외가 걸리지 않는다", () => {
    const target = { host: "127.0.0.1", port: LOCAL_E2E_PORT };
    for (const env of [
      { VERCEL: "1" },
      { VERCEL_ENV: "production" },
      { VERCEL_URL: "example.vercel.app" },
    ]) {
      expect(isLocalE2eTarget(target, env)).toBe(false);
      expect(readTlsOptionsFor(target, env)).toMatchObject({
        rejectUnauthorized: true,
      });
    }
  });

  it("예외를 켜는 환경 변수는 없다: 어떤 값을 넣어도 Supabase 주소의 검증은 꺼지지 않는다", () => {
    const env = {
      E2E_TODAY: "2026-12-06",
      NODE_TLS_REJECT_UNAUTHORIZED: "0",
      PGSSLMODE: "disable",
      E2E: "1",
    };
    for (const target of SUPABASE) {
      expect(readTlsOptionsFor(target, env)).toMatchObject({
        rejectUnauthorized: true,
      });
    }
  });
});
