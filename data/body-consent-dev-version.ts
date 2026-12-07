import "server-only";

/**
 * 개발 서버에서만 받는 몸 정보 동의 ①·②의 시험 버전 (B3-45 실제 AI 확인, 심바 2026-12-07, docs/api-v3.md 8.2).
 *
 * B3-47 전에는 ①·②의 받는 목록이 비어 있어 개발 서버에서 몸 정보 대화를 실제 AI로 확인할 수 없다.
 * E2E 서버의 "e2e-test"는 가짜 AI만 도는 서버라 실제 AI 확인에 못 쓴다. 그래서 개발 서버에서만 켜는 환경 변수 둘을 둔다.
 *
 *   BODY_CONSENT_DEV_VERSION=dev-…          받을 시험 버전. "dev-"로 시작하는 소문자·숫자·붙임표 (날짜 버전·"e2e-test"와 겹치지 않음)
 *   BODY_CONSENT_DEV_PROJECT_REF=<ref>      개발용 Supabase 프로젝트 ref (비밀 아님)
 *
 * 아래를 **모두** 만족할 때만 그 버전을 돌려준다. 하나라도 아니면 null(받지 않음)이다.
 * 1. Vercel이 아님 (VERCEL·VERCEL_ENV·VERCEL_URL이 모두 비어 있음) — 운영 배포본에서는 값이 있어도 무시한다.
 * 2. NODE_ENV가 production이 아님 — `next dev`에서만. `next build`·`next start`(운영과 같은 모드)에서는 무시한다.
 * 3. 오늘 고정(E2E_TODAY)이 꺼져 있음 — E2E 서버의 "e2e-test" 길과 겹치지 않는다(E2E 서버면 이 버전을 받지 않는다).
 * 4. 앱의 DB(DATABASE_URL)가 Supabase 풀러 주소이고 그 프로젝트 ref가 BODY_CONSENT_DEV_PROJECT_REF와 같음 —
 *    운영 DB 주소로 띄운 서버는 ref가 달라 무시한다. 로컬 DB·ref가 없는 주소도 무시한다.
 * 5. 버전 모양이 맞음.
 *
 * 이 버전으로 남긴 동의 줄은 다른 서버(운영·E2E·변수를 끈 개발 서버)에서는 받는 목록 밖이라 늘 무효다.
 */
import { readConnectionTarget } from "../db/connection-target.ts";
import { readProjectRef } from "../db/production/target.ts";

type Env = Record<string, string | undefined>;

export const BODY_CONSENT_DEV_VERSION_ENV = "BODY_CONSENT_DEV_VERSION";
export const BODY_CONSENT_DEV_PROJECT_REF_ENV = "BODY_CONSENT_DEV_PROJECT_REF";

const DEV_VERSION_PATTERN = /^dev-[a-z0-9][a-z0-9-]{0,40}$/;
const VERCEL_MARKERS = ["VERCEL", "VERCEL_ENV", "VERCEL_URL"] as const;

function isSet(value: string | undefined): value is string {
  return value !== undefined && value.trim() !== "";
}

/** 개발 서버의 시험 버전. 조건(위 1~5)을 모두 만족하지 않으면 null. */
export function devBodyConsentVersion(env: Env): string | null {
  const version = env[BODY_CONSENT_DEV_VERSION_ENV]?.trim();
  const devRef = env[BODY_CONSENT_DEV_PROJECT_REF_ENV]?.trim();
  if (!isSet(version) || !isSet(devRef)) return null;
  if (!DEV_VERSION_PATTERN.test(version)) return null;
  if (VERCEL_MARKERS.some((name) => isSet(env[name]))) return null;
  if (env.NODE_ENV === "production") return null;
  if (isSet(env.E2E_TODAY)) return null;
  const target = readConnectionTarget(env.DATABASE_URL);
  if (!target.ok || !target.host.endsWith(".pooler.supabase.com")) return null;
  return readProjectRef(target.user) === devRef ? version : null;
}
