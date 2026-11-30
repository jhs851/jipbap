import { describe, expect, it } from "vitest";
import { readCiConnection } from "./ci-target.ts";

// docs/ops-automation-design.md 7장: CI 경로는 GitHub Actions 안, 정해 둔 환경·브랜치·프로젝트에서만 접속한다.
// 여기 주소는 모양만 맞춘 가짜다.

const REF = "abcdefghijklmnopqrst";
const URL = `postgresql://postgres.${REF}:pw-1234@aws-1-ap-northeast-2.pooler.supabase.com:5432/postgres`;

const base = {
  GITHUB_ACTIONS: "true",
  JIPBAP_CI_TARGET: "staging",
  JIPBAP_CI_DATABASE_URL: URL,
  JIPBAP_DB_PROJECT_REF: REF,
};

describe("CI 접속 조건", () => {
  it("스테이징: 조건이 맞으면 접속 대상을 돌려준다", () => {
    const result = readCiConnection(base);
    expect(result).toMatchObject({
      ok: true,
      target: "staging",
      connection: { projectRef: REF, port: 5432 },
    });
  });

  it("GitHub Actions 밖(맥의 터미널)에서는 거절한다", () => {
    expect(readCiConnection({ ...base, GITHUB_ACTIONS: undefined })).toEqual({
      ok: false,
      reason: "GitHub Actions 안에서만 돈다.",
    });
  });

  it("Vercel에서는 거절한다", () => {
    expect(readCiConnection({ ...base, VERCEL: "1" }).ok).toBe(false);
  });

  it("production은 main 브랜치의 push에서만", () => {
    const production = { ...base, JIPBAP_CI_TARGET: "production" };
    expect(
      readCiConnection({
        ...production,
        GITHUB_REF: "refs/heads/main",
        GITHUB_EVENT_NAME: "push",
      }).ok,
    ).toBe(true);
    expect(
      readCiConnection({
        ...production,
        GITHUB_REF: "refs/heads/feature",
        GITHUB_EVENT_NAME: "push",
      }).ok,
    ).toBe(false);
    expect(
      readCiConnection({
        ...production,
        GITHUB_REF: "refs/heads/main",
        GITHUB_EVENT_NAME: "workflow_dispatch",
      }).ok,
    ).toBe(false);
  });

  it("대상 이름이 없거나 틀리면 거절한다", () => {
    expect(readCiConnection({ ...base, JIPBAP_CI_TARGET: "prod" }).ok).toBe(
      false,
    );
  });

  it("세션 모드 풀러가 아닌 주소(6543 트랜잭션 풀러)는 거절한다", () => {
    expect(
      readCiConnection({
        ...base,
        JIPBAP_CI_DATABASE_URL: URL.replace(":5432/", ":6543/"),
      }).ok,
    ).toBe(false);
  });

  it("주소의 프로젝트가 그 환경에 적어 둔 프로젝트와 다르면 거절한다 (스테이징에 운영 주소를 넣은 경우)", () => {
    const result = readCiConnection({
      ...base,
      JIPBAP_DB_PROJECT_REF: "zzzzzzzzzzzzzzzzzzzz",
    });
    expect(result.ok).toBe(false);
  });

  it("거절 문장에 주소·비밀번호·프로젝트 ref가 들어가지 않는다 (공개 실행 기록)", () => {
    const cases = [
      { ...base, JIPBAP_DB_PROJECT_REF: "zzzzzzzzzzzzzzzzzzzz" },
      { ...base, JIPBAP_CI_DATABASE_URL: URL.replace(":5432/", ":6543/") },
      { ...base, JIPBAP_DB_PROJECT_REF: "" },
      { ...base, JIPBAP_CI_DATABASE_URL: "" },
    ];
    for (const env of cases) {
      const result = readCiConnection(env);
      if (result.ok) throw new Error("거절이어야 한다");
      expect(result.reason).not.toContain(REF);
      expect(result.reason).not.toContain("pw-1234");
      expect(result.reason).not.toContain("pooler.supabase.com");
    }
  });
});
