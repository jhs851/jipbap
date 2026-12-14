/**
 * 개발용 관리자 계정 명령(`pnpm dev-admin`, B3-56)의 접속 대상 판단. 순수 함수만 둔다. DB에 접속하지 않고 아무것도 출력하지 않는다.
 *
 * 대상은 늘 **`.env.local`의 `DATABASE_URL_SESSION`(개발용 Supabase 세션 풀러)** 하나다. 셸의 환경 변수는 읽지 않는다
 * (`node --env-file`은 이미 있는 환경 변수를 덮어쓰지 않아, 셸에 운영 주소가 있으면 그쪽으로 갈 수 있기 때문이다).
 *
 * 운영 DB를 거절하는 방법 (B3-56 3번):
 * - 이 맥의 운영 읽기 접속 값 파일(`~/.jipbap/assistant-log-reader.env`, SB3-04 7번에서 심바가 만듦)의 운영 프로젝트 ref와
 *   대상의 ref가 같으면 거절한다.
 * - 그 파일이 없거나 운영용이 아니면 "운영 ref를 몰라 확인할 수 없다"로 **거절한다**(모르면 멈춤).
 * - Vercel·GitHub Actions 안에서는 돌지 않는다.
 * 오류 문장에는 주소·비밀번호·프로젝트 ref를 넣지 않는다.
 */
import { parseEnv } from "node:util";
import { isRunningOnVercel } from "../../db/e2e/local-target.ts";
import { readProductionTarget } from "../../db/production/target.ts";
import { parseReaderConfig } from "../assistant-log/local-files.ts";

type Env = Record<string, string | undefined>;

export type DevAdminTargetInput = {
  /** 지금 프로세스의 환경 변수 (Vercel·CI인지만 본다) */
  env: Env;
  /** 저장소의 `.env.local` 글. 없으면 null. */
  envLocalText: string | null;
  /** `~/.jipbap/assistant-log-reader.env` 글. 없으면 null. */
  productionReaderText: string | null;
};

export type DevAdminTargetRejection =
  | "on-vercel"
  | "in-ci"
  | "no-env-local"
  | "missing"
  | "invalid"
  | "not-supabase-pooler"
  | "not-session-pooler"
  | "production-unknown"
  | "same-as-production";

export type DevAdminTarget =
  | {
      ok: true;
      host: string;
      port: number;
      user: string;
      password: string;
      database: string;
      projectRef: string;
    }
  | { ok: false; reason: DevAdminTargetRejection };

export function readDevAdminTarget(input: DevAdminTargetInput): DevAdminTarget {
  if (isRunningOnVercel(input.env)) return { ok: false, reason: "on-vercel" };
  if ((input.env.GITHUB_ACTIONS ?? "").trim() !== "") {
    return { ok: false, reason: "in-ci" };
  }
  if (input.envLocalText === null) {
    return { ok: false, reason: "no-env-local" };
  }
  const url = parseEnv(input.envLocalText).DATABASE_URL_SESSION ?? "";
  // 세션 풀러 모양 검사는 운영 준비와 같은 함수를 쓴다. 개발 ref 비교는 하지 않는다(대상이 개발용이므로 빈 목록).
  const parsed = readProductionTarget(url, null, []);
  if (!parsed.ok) {
    switch (parsed.reason) {
      case "missing":
        return { ok: false, reason: "missing" };
      case "not-supabase-pooler":
      case "not-session-pooler":
        return { ok: false, reason: parsed.reason };
      default:
        return { ok: false, reason: "invalid" };
    }
  }
  const production =
    input.productionReaderText === null
      ? null
      : parseReaderConfig(input.productionReaderText);
  if (production === null || production.target !== "production") {
    return { ok: false, reason: "production-unknown" };
  }
  if (production.projectRef === parsed.target.projectRef) {
    return { ok: false, reason: "same-as-production" };
  }
  const { host, port, user, password, database, projectRef } = parsed.target;
  return { ok: true, host, port, user, password, database, projectRef };
}

/** 거절 이유를 사람이 읽을 문장으로. 주소·비밀번호·ref는 넣지 않는다. 모두 "아무것도 바꾸지 않았습니다"로 끝난다. */
export function describeDevAdminRejection(
  reason: DevAdminTargetRejection,
): string {
  const body = {
    "on-vercel": "Vercel에서는 실행하지 않습니다.",
    "in-ci": "GitHub Actions 안에서는 실행하지 않습니다.",
    "no-env-local":
      "저장소 폴더에 .env.local이 없습니다. 저장소 맨 위 폴더에서 실행해 주세요.",
    missing: ".env.local에 DATABASE_URL_SESSION이 없습니다.",
    invalid: ".env.local의 DATABASE_URL_SESSION이 연결 주소 모양이 아닙니다.",
    "not-supabase-pooler":
      ".env.local의 DATABASE_URL_SESSION이 Supabase 공용 풀러 주소가 아닙니다.",
    "not-session-pooler":
      ".env.local의 DATABASE_URL_SESSION이 세션 풀러(포트 5432)가 아닙니다.",
    "production-unknown":
      "운영 프로젝트를 알 수 없어 운영 DB가 아닌지 확인하지 못했습니다 (~/.jipbap/assistant-log-reader.env가 없거나 운영용이 아님, SB3-04 7번).",
    "same-as-production":
      ".env.local의 DATABASE_URL_SESSION이 운영 프로젝트입니다. 이 명령은 운영 DB에 계정을 만들지 않습니다.",
  } satisfies Record<DevAdminTargetRejection, string>;
  return `${body[reason]} 아무것도 바꾸지 않았습니다.`;
}
