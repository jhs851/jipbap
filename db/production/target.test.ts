import { describe, expect, it } from "vitest";
import {
  describeRejection,
  isPasswordPlaceholder,
  readDevelopmentProjectRefs,
  readProductionTarget,
  readProjectRef,
} from "./target.ts";

// 모두 지어낸 값이다. 실제 프로젝트 ref나 비밀번호가 아니다.
const HOST = "aws-1-ap-northeast-2.pooler.supabase.com";
const PROD_REF = "prodrefaaaaaaaaaaaaa";
const DEV_REF = "devrefbbbbbbbbbbbbbb";

function sessionUrl(ref: string, password: string, port = 5432): string {
  return `postgresql://postgres.${ref}:${password}@${HOST}:${port}/postgres`;
}

describe("readProjectRef", () => {
  it("풀러 사용자 이름 postgres.[ref]에서 ref를 꺼낸다", () => {
    expect(readProjectRef(`postgres.${PROD_REF}`)).toBe(PROD_REF);
  });

  it("모양이 다르면 null이다", () => {
    expect(readProjectRef("postgres")).toBeNull();
    expect(readProjectRef("e2e")).toBeNull();
    expect(readProjectRef("postgres.")).toBeNull();
    expect(readProjectRef("postgres.ABC-def")).toBeNull();
  });
});

describe("isPasswordPlaceholder", () => {
  it("비었거나 대괄호 자리 표시면 참이다", () => {
    expect(isPasswordPlaceholder("")).toBe(true);
    expect(isPasswordPlaceholder("[YOUR-PASSWORD]")).toBe(true);
  });

  it("실제 값처럼 보이면 거짓이다", () => {
    expect(isPasswordPlaceholder("fake-password-1")).toBe(false);
  });
});

describe("readDevelopmentProjectRefs (.env.local에서 개발용 프로젝트 찾기)", () => {
  it("두 주소의 ref를 중복 없이 모은다", () => {
    const text = [
      "# 주석",
      `DATABASE_URL=postgresql://postgres.${DEV_REF}:pw@${HOST}:6543/postgres`,
      `DATABASE_URL_SESSION=${sessionUrl(DEV_REF, "pw")}`,
      "E2E_TODAY=",
    ].join("\n");

    expect(readDevelopmentProjectRefs(text)).toEqual([DEV_REF]);
  });

  it("파일이 없거나 주소가 비었으면 빈 목록이다", () => {
    expect(readDevelopmentProjectRefs(null)).toEqual([]);
    expect(
      readDevelopmentProjectRefs("DATABASE_URL=\nDATABASE_URL_SESSION=\n"),
    ).toEqual([]);
  });
});

describe("readProductionTarget (운영용 DB 준비의 접속 대상)", () => {
  it("운영용 세션 풀러 주소면 접속 값과 프로젝트 ref를 돌려준다", () => {
    const result = readProductionTarget(
      sessionUrl(PROD_REF, "fake-password-1"),
      null,
      [DEV_REF],
    );

    expect(result).toEqual({
      ok: true,
      target: {
        host: HOST,
        port: 5432,
        user: `postgres.${PROD_REF}`,
        password: "fake-password-1",
        database: "postgres",
        projectRef: PROD_REF,
      },
    });
  });

  it("주소의 비밀번호가 자리 표시면 따로 받은 비밀번호를 쓴다", () => {
    const result = readProductionTarget(
      sessionUrl(PROD_REF, "[YOUR-PASSWORD]"),
      "p@ss:w/rd",
      [DEV_REF],
    );

    expect(result.ok && result.target.password).toBe("p@ss:w/rd");
  });

  it("비밀번호가 어디에도 없으면 거절한다", () => {
    expect(
      readProductionTarget(sessionUrl(PROD_REF, "[YOUR-PASSWORD]"), "", []),
    ).toEqual({ ok: false, reason: "no-password" });
    expect(
      readProductionTarget(sessionUrl(PROD_REF, "[YOUR-PASSWORD]"), null, []),
    ).toEqual({ ok: false, reason: "no-password" });
  });

  it(".env.local의 개발용 프로젝트와 같으면 거절한다", () => {
    expect(
      readProductionTarget(sessionUrl(DEV_REF, "fake-password-1"), null, [
        DEV_REF,
      ]),
    ).toEqual({ ok: false, reason: "same-as-development" });
  });

  it("트랜잭션 모드(6543) 주소는 거절한다", () => {
    expect(
      readProductionTarget(sessionUrl(PROD_REF, "pw", 6543), null, []),
    ).toEqual({ ok: false, reason: "not-session-pooler" });
  });

  it("Supabase 풀러가 아닌 주소(E2E 로컬 DB, 직접 연결)는 거절한다", () => {
    expect(
      readProductionTarget(
        "postgresql://e2e@127.0.0.1:54329/postgres",
        null,
        [],
      ),
    ).toEqual({ ok: false, reason: "not-supabase-pooler" });
    expect(
      readProductionTarget(
        `postgresql://postgres:pw@db.${PROD_REF}.supabase.co:5432/postgres`,
        null,
        [],
      ),
    ).toEqual({ ok: false, reason: "not-supabase-pooler" });
  });

  it("빈 값과 주소가 아닌 값은 거절한다", () => {
    expect(readProductionTarget("", null, [])).toEqual({
      ok: false,
      reason: "missing",
    });
    expect(readProductionTarget("hello", null, [])).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("거절 문구에 주소나 비밀번호가 들어가지 않는다", () => {
    const reasons = [
      "missing",
      "invalid",
      "not-supabase-pooler",
      "not-session-pooler",
      "no-password",
      "same-as-development",
    ] as const;
    for (const reason of reasons) {
      const message = describeRejection(reason);
      expect(message).not.toContain("postgresql://postgres.");
      expect(message).not.toContain(PROD_REF);
    }
  });
});
