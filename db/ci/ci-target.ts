/**
 * GitHub Actions 안에서만 운영·스테이징 DB에 접속하는 길 (docs/ops-automation-design.md 7장).
 * 사람이 쓰는 `db:prod:*`(터미널에서 주소 붙여 넣기, db/production/connect.ts)는 그대로 두고, CI는 이 길을 쓴다.
 *
 * 순수 함수다. 환경 변수를 인자로 받아 "접속해도 되나"를 판단한다.
 * - GitHub Actions 안이어야 한다 (GITHUB_ACTIONS=true). Vercel에서는 돌지 않는다.
 * - 대상은 staging 또는 production. production은 main 브랜치의 push에서만 (환경 비밀이 main에만 묶여 있지만 한 번 더 본다).
 * - 주소는 Supabase 세션 모드 풀러여야 한다 (db/production/target.ts와 같은 검사).
 * - 주소의 프로젝트 ref가 그 환경에 적어 둔 ref(JIPBAP_DB_PROJECT_REF, 비밀 아님)와 같아야 한다.
 *   스테이징 환경에 운영 주소를 잘못 넣은 경우 같은 실수를 막는다.
 * 이 표시들은 흉내 낼 수 있다. 진짜 경계는 "에이전트가 운영 주소를 모른다"는 것이다 (설계 5.2).
 * 오류 문장에는 주소·비밀번호·프로젝트 ref를 넣지 않는다 (공개 저장소의 실행 기록에 남는다).
 */
import { isRunningOnVercel } from "../e2e/local-target.ts";
import {
  type ProductionTarget,
  readProductionTarget,
} from "../production/target.ts";

export const CI_TARGETS = ["staging", "production"] as const;
export type CiTarget = (typeof CI_TARGETS)[number];

type Env = Record<string, string | undefined>;

export type CiConnection =
  | { ok: true; target: CiTarget; connection: ProductionTarget }
  | { ok: false; reason: string };

export function readCiConnection(env: Env): CiConnection {
  if (env.GITHUB_ACTIONS !== "true") {
    return { ok: false, reason: "GitHub Actions 안에서만 돈다." };
  }
  if (isRunningOnVercel(env)) {
    return { ok: false, reason: "Vercel에서는 돌지 않는다." };
  }
  const target = env.JIPBAP_CI_TARGET;
  if (!CI_TARGETS.includes(target as CiTarget)) {
    return {
      ok: false,
      reason: "JIPBAP_CI_TARGET이 staging 또는 production이 아니다.",
    };
  }
  if (
    target === "production" &&
    (env.GITHUB_REF !== "refs/heads/main" || env.GITHUB_EVENT_NAME !== "push")
  ) {
    return {
      ok: false,
      reason: "production은 main 브랜치의 push에서만 돈다.",
    };
  }
  const url = env.JIPBAP_CI_DATABASE_URL ?? "";
  if (url.trim() === "") {
    return {
      ok: false,
      reason:
        "DB 주소 비밀이 비어 있다. 그 환경에 JIPBAP_CI_DATABASE_URL 비밀을 넣었는지 확인한다.",
    };
  }
  const parsed = readProductionTarget(url, null, []);
  if (!parsed.ok) {
    return {
      ok: false,
      reason: `DB 주소가 Supabase 세션 모드 풀러 주소가 아니거나 비밀번호가 없다 (${parsed.reason}).`,
    };
  }
  const expectedRef = env.JIPBAP_DB_PROJECT_REF?.trim() ?? "";
  if (expectedRef === "") {
    return {
      ok: false,
      reason: "그 환경의 변수 JIPBAP_DB_PROJECT_REF가 비어 있다.",
    };
  }
  if (parsed.target.projectRef !== expectedRef) {
    return {
      ok: false,
      reason:
        "DB 주소의 프로젝트가 그 환경에 적어 둔 프로젝트(JIPBAP_DB_PROJECT_REF)와 다르다. 다른 환경의 주소를 넣었는지 확인한다.",
    };
  }
  return { ok: true, target: target as CiTarget, connection: parsed.target };
}
