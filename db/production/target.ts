/**
 * 운영용 DB 준비(`pnpm db:prod:setup`)의 접속 대상 판단. 순수 함수만 둔다. DB에 접속하지 않고 아무것도 출력하지 않는다.
 *
 * 막으려는 사고는 두 가지다.
 * 1. 운영용이라고 생각하고 개발용 프로젝트 주소를 넣음 → .env.local의 개발용 주소와 프로젝트가 같으면 거절한다.
 * 2. Supabase 세션 모드 풀러가 아닌 곳(로컬 DB, 트랜잭션 모드, 직접 연결)에 씀 → 호스트·포트·사용자 모양으로 거절한다.
 */
import { parseEnv } from "node:util";
import { readConnectionTarget } from "../connection-target.ts";

/** Supabase 공용 풀러의 호스트 끝부분. 예: aws-1-ap-northeast-2.pooler.supabase.com */
const SUPABASE_POOLER_HOST_SUFFIX = ".pooler.supabase.com";
/** 세션 모드 풀러의 포트. 마이그레이션과 시드는 세션 모드로 한다 (docs/stack.md 3.5). */
const SESSION_POOLER_PORT = 5432;
/** 풀러 주소의 사용자 이름은 "postgres.[프로젝트 ref]" 모양이다. */
const POOLER_USER_PREFIX = "postgres.";

export type ProductionTarget = {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  /** Supabase 프로젝트 ref. 대시보드 주소(supabase.com/dashboard/project/[ref])에 보이는 값과 같다. 비밀번호가 아니다. */
  projectRef: string;
};

export type ProductionTargetResult =
  | { ok: true; target: ProductionTarget }
  | {
      ok: false;
      reason:
        | "missing"
        | "invalid"
        | "not-supabase-pooler"
        | "not-session-pooler"
        | "no-password"
        | "same-as-development";
    };

/** 풀러 주소의 사용자 이름에서 프로젝트 ref를 꺼낸다. 모양이 다르면 null. */
export function readProjectRef(user: string): string | null {
  if (!user.startsWith(POOLER_USER_PREFIX)) {
    return null;
  }
  const ref = user.slice(POOLER_USER_PREFIX.length);
  return /^[a-z0-9]+$/.test(ref) ? ref : null;
}

/**
 * 비밀번호 자리가 비었거나 대시보드의 자리 표시(`[YOUR-PASSWORD]` 같은 대괄호 글자) 그대로인지.
 * 그렇다면 비밀번호를 따로 물어야 한다.
 */
export function isPasswordPlaceholder(password: string): boolean {
  const trimmed = password.trim();
  return trimmed === "" || /^\[.*\]$/.test(trimmed);
}

/**
 * .env.local 내용에서 개발용 프로젝트 ref를 모은다 (DATABASE_URL, DATABASE_URL_SESSION).
 * 파일이 없거나(null) 주소가 없으면 빈 목록이다. 값은 돌려주지 않고 ref만 돌려준다.
 */
export function readDevelopmentProjectRefs(
  envFileText: string | null,
): string[] {
  if (envFileText === null) {
    return [];
  }
  const env = parseEnv(envFileText);
  const refs = new Set<string>();
  for (const name of ["DATABASE_URL", "DATABASE_URL_SESSION"]) {
    const target = readConnectionTarget(env[name]);
    if (!target.ok) {
      continue;
    }
    const ref = readProjectRef(target.user);
    if (ref !== null) {
      refs.add(ref);
    }
  }
  return [...refs];
}

/**
 * 붙여 넣은 주소(와 따로 받은 비밀번호)를 운영용 접속 대상으로 읽는다.
 * @param url 대시보드 Connect 창의 Session pooler 주소
 * @param password 주소에 비밀번호가 자리 표시로 들어 있을 때 따로 받은 비밀번호. 주소에 비밀번호가 있으면 null.
 * @param developmentRefs .env.local의 개발용 프로젝트 ref (readDevelopmentProjectRefs)
 */
export function readProductionTarget(
  url: string,
  password: string | null,
  developmentRefs: readonly string[],
): ProductionTargetResult {
  const parsed = readConnectionTarget(url);
  if (!parsed.ok) {
    return { ok: false, reason: parsed.reason };
  }
  const projectRef = readProjectRef(parsed.user);
  if (
    !parsed.host.endsWith(SUPABASE_POOLER_HOST_SUFFIX) ||
    projectRef === null
  ) {
    return { ok: false, reason: "not-supabase-pooler" };
  }
  if (parsed.port !== SESSION_POOLER_PORT) {
    return { ok: false, reason: "not-session-pooler" };
  }
  const finalPassword = isPasswordPlaceholder(parsed.password)
    ? (password ?? "")
    : parsed.password;
  if (isPasswordPlaceholder(finalPassword)) {
    return { ok: false, reason: "no-password" };
  }
  if (developmentRefs.includes(projectRef)) {
    return { ok: false, reason: "same-as-development" };
  }
  return {
    ok: true,
    target: {
      host: parsed.host,
      port: parsed.port,
      user: parsed.user,
      password: finalPassword,
      database: parsed.database,
      projectRef,
    },
  };
}

/** 거절 이유를 사람이 읽을 문장으로. 주소와 비밀번호는 넣지 않는다. */
export function describeRejection(
  reason: Extract<ProductionTargetResult, { ok: false }>["reason"],
): string {
  switch (reason) {
    case "missing":
      return "주소가 비어 있습니다.";
    case "invalid":
      return "주소 모양이 올바르지 않습니다. postgresql:// 로 시작하는 주소를 통째로 붙여 넣어 주세요.";
    case "not-supabase-pooler":
      return "Supabase 공용 풀러 주소가 아닙니다 (호스트가 ….pooler.supabase.com 이고 사용자 이름이 postgres.[프로젝트 ref] 여야 합니다). 대시보드 Connect 창의 Session pooler 주소를 붙여 넣어 주세요.";
    case "not-session-pooler":
      return "포트가 5432가 아닙니다. Transaction pooler(6543)가 아니라 Session pooler 주소를 붙여 넣어 주세요.";
    case "no-password":
      return "비밀번호가 비어 있습니다. 운영용 프로젝트를 만들 때 정한 DB 비밀번호를 넣어 주세요.";
    case "same-as-development":
      return "개발용 프로젝트(.env.local)와 같은 프로젝트입니다. 운영용 프로젝트의 Connect 창에서 주소를 다시 복사해 주세요. 아무것도 바꾸지 않았습니다.";
  }
}
