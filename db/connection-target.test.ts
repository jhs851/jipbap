import { describe, expect, it } from "vitest";
import { readConnectionTarget } from "./connection-target.ts";

// 실제 값이 아니다. 주소 모양만 Supabase 공용 풀러와 같게 만든 예시다.
const user = "postgres.exampleref";
const password = "not/a@real:password";
const host = "pooler.example.test";

function buildUrl(port: number | null, scheme = "postgresql") {
  const portPart = port === null ? "" : `:${port}`;
  return `${scheme}://${user}:${encodeURIComponent(password)}@${host}${portPart}/postgres`;
}

describe("readConnectionTarget (B-01 5번: DB 연결 확인)", () => {
  it("값이 없으면 missing이다", () => {
    expect(readConnectionTarget(undefined)).toEqual({
      ok: false,
      reason: "missing",
    });
  });

  it("빈 문자열과 공백만 있는 값도 missing이다", () => {
    expect(readConnectionTarget("")).toEqual({ ok: false, reason: "missing" });
    expect(readConnectionTarget("   ")).toEqual({
      ok: false,
      reason: "missing",
    });
  });

  it("주소 모양이 아니면 invalid다", () => {
    expect(readConnectionTarget("여기에 주소")).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("Postgres 주소가 아니면 invalid다", () => {
    expect(readConnectionTarget("https://example.test/postgres")).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("사용자 이름이 없으면 invalid다", () => {
    expect(readConnectionTarget(`postgresql://${host}:6543/postgres`)).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("트랜잭션 모드 주소(포트 6543)를 접속 값으로 나눈다", () => {
    expect(readConnectionTarget(buildUrl(6543))).toEqual({
      ok: true,
      host,
      port: 6543,
      user,
      password,
      database: "postgres",
    });
  });

  it("비밀번호에 든 특수 문자를 원래 글자로 되돌린다", () => {
    const target = readConnectionTarget(buildUrl(5432));
    expect(target.ok && target.password).toBe(password);
  });

  it("포트가 없으면 5432, postgres:// 표기도 받는다", () => {
    const target = readConnectionTarget(buildUrl(null, "postgres"));
    expect(target.ok && target.port).toBe(5432);
  });

  it("주소 뒤의 옵션(sslmode 등)은 결과에 넣지 않는다", () => {
    const target = readConnectionTarget(`${buildUrl(6543)}?sslmode=disable`);
    expect(target).toEqual({
      ok: true,
      host,
      port: 6543,
      user,
      password,
      database: "postgres",
    });
  });

  it("앞뒤 공백과 줄바꿈을 무시한다 (붙여 넣다 딸려 온 경우)", () => {
    const target = readConnectionTarget(`  ${buildUrl(6543)}\n`);
    expect(target.ok && target.host).toBe(host);
  });
});
