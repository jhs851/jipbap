import { describe, expect, it } from "vitest";
import { serializeReaderConfig } from "../assistant-log/local-files.ts";
import {
  type DevAdminTargetInput,
  type DevAdminTargetRejection,
  describeDevAdminRejection,
  readDevAdminTarget,
} from "./target.ts";

// B3-56 3번: 만드는 명령이 운영 주소를 거절한다. 모두 가짜 값이고 DB에 접속하지 않는다.

const DEV_REF = "devref0000000000000";
const PROD_REF = "prodref000000000000";
const HOST = "aws-1-ap-northeast-2.pooler.supabase.com";

const sessionUrl = (ref: string, port = 5432) =>
  `postgresql://postgres.${ref}:pw-dev-1234@${HOST}:${port}/postgres`;

const envLocal = (url: string) =>
  `DATABASE_URL=${url.replace(":5432", ":6543")}\nDATABASE_URL_SESSION=${url}\n`;

const reader = (target: "production" | "development", ref: string) =>
  serializeReaderConfig({
    target,
    url: `postgresql://assistant_log_reader.${ref}:x@${HOST}:5432/postgres`,
    userId: "u1",
    account: "simba@example.com",
    projectRef: ref,
    setUpAt: "2026-12-14T00:00:00.000Z",
  });

const ok: DevAdminTargetInput = {
  env: {},
  envLocalText: envLocal(sessionUrl(DEV_REF)),
  productionReaderText: reader("production", PROD_REF),
};

describe("개발용 관리자 명령의 접속 대상", () => {
  it(".env.local의 세션 풀러가 운영 프로젝트와 다르면 그 주소로 간다", () => {
    expect(readDevAdminTarget(ok)).toMatchObject({
      ok: true,
      host: HOST,
      port: 5432,
      user: `postgres.${DEV_REF}`,
      projectRef: DEV_REF,
    });
  });

  it.each<[string, Partial<DevAdminTargetInput>, DevAdminTargetRejection]>([
    [
      "운영 프로젝트 주소",
      { envLocalText: envLocal(sessionUrl(PROD_REF)) },
      "same-as-production",
    ],
    [
      "운영 ref를 모름 (운영 읽기 파일 없음)",
      { productionReaderText: null },
      "production-unknown",
    ],
    [
      "운영 ref를 모름 (개발용 읽기 파일뿐)",
      { productionReaderText: reader("development", DEV_REF) },
      "production-unknown",
    ],
    [
      "운영 ref를 모름 (파일 모양이 다름)",
      { productionReaderText: "ASSISTANT_LOG_TARGET=production\n" },
      "production-unknown",
    ],
    ["Vercel", { env: { VERCEL: "1" } }, "on-vercel"],
    ["GitHub Actions", { env: { GITHUB_ACTIONS: "true" } }, "in-ci"],
    [".env.local 없음", { envLocalText: null }, "no-env-local"],
    ["주소 없음", { envLocalText: "DATABASE_URL=\n" }, "missing"],
    [
      "트랜잭션 풀러(6543)",
      { envLocalText: `DATABASE_URL_SESSION=${sessionUrl(DEV_REF, 6543)}\n` },
      "not-session-pooler",
    ],
    [
      "로컬 DB",
      {
        envLocalText:
          "DATABASE_URL_SESSION=postgresql://e2e@127.0.0.1:54329/postgres\n",
      },
      "not-supabase-pooler",
    ],
    [
      "주소 모양 아님",
      { envLocalText: "DATABASE_URL_SESSION=abc\n" },
      "invalid",
    ],
  ])("%s이면 거절한다", (_label, change, reason) => {
    expect(readDevAdminTarget({ ...ok, ...change })).toEqual({
      ok: false,
      reason,
    });
  });

  it("셸의 환경 변수 DATABASE_URL_SESSION은 보지 않는다 (.env.local만)", () => {
    expect(
      readDevAdminTarget({
        ...ok,
        env: { DATABASE_URL_SESSION: sessionUrl(PROD_REF) },
      }),
    ).toMatchObject({ ok: true, projectRef: DEV_REF });
  });

  it("거절 문장에는 주소·비밀번호·ref가 없고 아무것도 바꾸지 않았다고 말한다", () => {
    for (const reason of [
      "on-vercel",
      "in-ci",
      "no-env-local",
      "missing",
      "invalid",
      "not-supabase-pooler",
      "not-session-pooler",
      "production-unknown",
      "same-as-production",
    ] as const) {
      const text = describeDevAdminRejection(reason);
      expect(text).toMatch(/아무것도 바꾸지 않았습니다\.$/);
      for (const secret of [PROD_REF, DEV_REF, "pw-dev-1234", HOST]) {
        expect(text).not.toContain(secret);
      }
    }
  });
});
