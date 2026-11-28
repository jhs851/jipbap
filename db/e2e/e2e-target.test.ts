import { describe, expect, it } from "vitest";
import { readConnectionTarget } from "../connection-target.ts";
import {
  assertE2eTarget,
  checkE2eTarget,
  databaseIdentity,
} from "./e2e-target.ts";

// B-21 5번: 초기화 명령은 운영용·개발용 DB 주소에 대고는 실행을 거부한다.
// 여기서는 접속하기 전의 주소 검사를 본다. 주소는 전부 지어낸 값이다 (실제 DB에 접속하지 않는다).

const pooler = (ref: string, port: number) =>
  `postgresql://postgres.${ref}:pw-${ref}@aws-0-ap-northeast-2.pooler.supabase.com:${port}/postgres`;

const DEV = {
  app: pooler("devprojectref", 6543),
  session: pooler("devprojectref", 5432),
};
const PROD = {
  app: pooler("prodprojectref", 6543),
  session: pooler("prodprojectref", 5432),
};
const E2E = {
  app: pooler("e2eprojectref", 6543),
  session: pooler("e2eprojectref", 5432),
};

const LOCAL_ENV = {
  DATABASE_URL: DEV.app,
  DATABASE_URL_SESSION: DEV.session,
  E2E_DATABASE_URL: E2E.app,
  E2E_DATABASE_URL_SESSION: E2E.session,
};

function identityOf(url: string): string {
  const target = readConnectionTarget(url);
  if (!target.ok) throw new Error("주소여야 한다");
  return databaseIdentity(target);
}

describe("databaseIdentity: 주소가 가리키는 DB를 구분한다", () => {
  it("같은 프로젝트의 풀러 주소 두 개(6543, 5432)와 직접 연결 주소는 같은 DB다", () => {
    expect(identityOf(DEV.app)).toBe(identityOf(DEV.session));
    expect(
      identityOf(
        "postgresql://postgres:pw@db.devprojectref.supabase.co:5432/postgres",
      ),
    ).toBe(identityOf(DEV.app));
  });

  it("프로젝트가 다르면 다른 DB다 (풀러의 호스트는 같아도)", () => {
    expect(identityOf(DEV.app)).not.toBe(identityOf(E2E.app));
    expect(identityOf(PROD.session)).not.toBe(identityOf(E2E.session));
  });

  it("Supabase 주소가 아니면 호스트와 DB 이름으로 구분한다. 포트는 보지 않는다", () => {
    expect(identityOf("postgresql://me:pw@localhost:5432/app")).toBe(
      identityOf("postgresql://other:pw@localhost:6543/app"),
    );
    expect(identityOf("postgresql://me:pw@localhost:5432/app")).not.toBe(
      identityOf("postgresql://me:pw@localhost:5432/test"),
    );
  });
});

describe("B-21 5번: 초기화가 접속하기 전에 주소를 검사한다", () => {
  it("E2E 전용 프로젝트의 주소 두 개가 있고 앱의 DB와 다르면 통과한다", () => {
    expect(checkE2eTarget(LOCAL_ENV)).toEqual({ ok: true });
  });

  it("운영용 DB 주소를 E2E 변수에 넣었고 앱도 그 DB를 쓰면 거부한다", () => {
    const check = checkE2eTarget({
      DATABASE_URL: PROD.app,
      DATABASE_URL_SESSION: PROD.session,
      E2E_DATABASE_URL: PROD.app,
      E2E_DATABASE_URL_SESSION: PROD.session,
    });
    expect(check).toMatchObject({ ok: false, reason: "same_as_app_database" });
  });

  it("개발용 DB 주소를 E2E 변수에 넣으면 거부한다. 풀러 주소와 직접 연결 주소가 섞여도 같은 DB로 본다", () => {
    expect(
      checkE2eTarget({
        ...LOCAL_ENV,
        E2E_DATABASE_URL: DEV.app,
        E2E_DATABASE_URL_SESSION: DEV.session,
      }),
    ).toMatchObject({ ok: false, reason: "same_as_app_database" });
    expect(
      checkE2eTarget({
        DATABASE_URL:
          "postgresql://postgres:pw@db.e2eprojectref.supabase.co:5432/postgres",
        E2E_DATABASE_URL: E2E.app,
        E2E_DATABASE_URL_SESSION: E2E.session,
      }),
    ).toMatchObject({ ok: false, reason: "same_as_app_database" });
  });

  it("E2E 변수가 없으면 앱의 주소로 대신하지 않고 거부한다. 무엇을 해야 하는지 알려 준다", () => {
    for (const missing of ["E2E_DATABASE_URL", "E2E_DATABASE_URL_SESSION"]) {
      const check = checkE2eTarget({ ...LOCAL_ENV, [missing]: undefined });
      expect(check).toMatchObject({ ok: false, reason: "missing" });
      if (check.ok) throw new Error("거부돼야 한다");
      expect(check.message).toContain(`${missing} 값이 없습니다`);
      expect(check.message).toContain("E2E 테스트 전용 프로젝트");
      expect(check.message).toContain(".env.local");
    }
    expect(
      checkE2eTarget({
        DATABASE_URL: DEV.app,
        DATABASE_URL_SESSION: DEV.session,
      }),
    ).toMatchObject({ ok: false, reason: "missing" });
    expect(
      checkE2eTarget({ ...LOCAL_ENV, E2E_DATABASE_URL_SESSION: "  " }),
    ).toMatchObject({ ok: false, reason: "missing" });
  });

  it("주소 모양이 아니면 거부한다", () => {
    expect(
      checkE2eTarget({ ...LOCAL_ENV, E2E_DATABASE_URL_SESSION: "not a url" }),
    ).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("E2E 주소 두 개가 서로 다른 DB를 가리키면 거부한다 (앱은 다른 DB에 쓰고 초기화는 엉뚱한 DB를 비우는 일을 막는다)", () => {
    expect(
      checkE2eTarget({
        ...LOCAL_ENV,
        E2E_DATABASE_URL: pooler("anotherref", 6543),
      }),
    ).toMatchObject({ ok: false, reason: "different_databases" });
  });

  it("Vercel에서는 주소가 맞아도 거부한다", () => {
    for (const marker of ["VERCEL", "VERCEL_ENV", "VERCEL_URL"]) {
      expect(checkE2eTarget({ ...LOCAL_ENV, [marker]: "1" })).toMatchObject({
        ok: false,
        reason: "running_on_vercel",
      });
    }
  });

  it("거부 문구에 주소와 비밀번호가 들어 있지 않다", () => {
    const refusals = [
      checkE2eTarget({
        ...LOCAL_ENV,
        E2E_DATABASE_URL: DEV.app,
        E2E_DATABASE_URL_SESSION: DEV.session,
      }),
      checkE2eTarget({
        ...LOCAL_ENV,
        E2E_DATABASE_URL: pooler("anotherref", 6543),
      }),
      checkE2eTarget({
        ...LOCAL_ENV,
        E2E_DATABASE_URL_SESSION: "postgresql://",
      }),
    ];
    for (const check of refusals) {
      if (check.ok) throw new Error("거부돼야 한다");
      expect(check.message).not.toMatch(
        /pw-|projectref|anotherref|pooler\.supabase/,
      );
    }
  });

  it("assertE2eTarget은 거부될 때 그 문구로 오류를 던진다", () => {
    expect(() => assertE2eTarget(LOCAL_ENV)).not.toThrow();
    expect(() => assertE2eTarget({})).toThrow(
      "E2E_DATABASE_URL_SESSION 값이 없습니다",
    );
  });
});
