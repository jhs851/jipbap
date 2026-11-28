/**
 * E2E 테스트용 DB의 주소가 "지워도 되는 DB"를 가리키는지 접속하기 전에 검사한다 (B-21 5번). 순수 함수다.
 *
 * 초기화 명령은 모든 테이블을 비운다. 개발용이나 운영용 DB에 대고 실행되면 심바의 식단과 레시피가 사라진다.
 * 그래서 초기화는 앱이 쓰는 주소(DATABASE_URL, DATABASE_URL_SESSION)를 읽지 않고 전용 변수만 읽으며,
 * 아래 검사를 전부 통과해야 접속한다. 접속한 뒤에는 DB 안의 표시를 한 번 더 확인한다 (db/e2e/marker.ts).
 *
 * 오류 문구에는 주소와 비밀번호를 넣지 않는다. 변수 이름만 넣는다.
 */
import {
  type ConnectionTarget,
  readConnectionTarget,
} from "../connection-target.ts";

/** E2E 테스트 때 앱이 쓸 주소 (Transaction pooler, 포트 6543). */
export const E2E_APP_URL_ENV = "E2E_DATABASE_URL";
/** 준비·초기화 명령이 쓸 주소 (Session pooler, 포트 5432). */
export const E2E_SESSION_URL_ENV = "E2E_DATABASE_URL_SESSION";

const APP_URL_ENVS = ["DATABASE_URL", "DATABASE_URL_SESSION"] as const;
const VERCEL_MARKERS = ["VERCEL", "VERCEL_ENV", "VERCEL_URL"] as const;

type Env = Record<string, string | undefined>;
type OkTarget = Extract<ConnectionTarget, { ok: true }>;

export type E2eTargetRefusal =
  | "running_on_vercel"
  | "missing"
  | "invalid"
  | "different_databases"
  | "same_as_app_database";

export type E2eTargetCheck =
  | { ok: true }
  | { ok: false; reason: E2eTargetRefusal; message: string };

const HOW_TO_SET =
  `Supabase에 E2E 테스트 전용 프로젝트를 만들고, 그 프로젝트의 Connect 창에서 ` +
  `Transaction pooler 주소를 ${E2E_APP_URL_ENV}에, Session pooler 주소를 ${E2E_SESSION_URL_ENV}에 넣어 주세요 ` +
  `(.env.local. README의 "화면 테스트 (E2E)"). 개발용이나 운영용 프로젝트의 주소를 넣으면 안 됩니다.`;

/**
 * 그 주소가 가리키는 DB를 구분하는 값. 같은 DB의 두 주소(풀러 포트 6543과 5432)는 같은 값이 된다.
 * Supabase 풀러 주소는 사용자 이름이 "postgres.프로젝트ref"이고, 직접 연결 주소는 호스트가 "db.프로젝트ref.supabase.co"다.
 * 프로젝트 ref를 읽을 수 없는 주소는 호스트와 DB 이름으로 구분한다 (포트는 보지 않는다. 같다고 잘못 보는 쪽이 안전하다).
 */
export function databaseIdentity(target: OkTarget): string {
  const fromUser = /^[^.]+\.([a-z0-9]+)$/i.exec(target.user)?.[1];
  const fromHost = /^db\.([a-z0-9]+)\.supabase\.co$/i.exec(target.host)?.[1];
  const projectRef = fromUser ?? fromHost;
  if (projectRef !== undefined) return `supabase:${projectRef.toLowerCase()}`;
  return `${target.host.toLowerCase()}/${target.database}`;
}

function refuse(reason: E2eTargetRefusal, message: string): E2eTargetCheck {
  return { ok: false, reason, message };
}

export function checkE2eTarget(env: Env): E2eTargetCheck {
  if (VERCEL_MARKERS.some((name) => (env[name] ?? "").trim() !== "")) {
    return refuse(
      "running_on_vercel",
      "Vercel에서는 E2E용 DB 명령을 실행하지 않습니다. 이 명령은 PC에서만 씁니다.",
    );
  }

  const targets: OkTarget[] = [];
  for (const name of [E2E_SESSION_URL_ENV, E2E_APP_URL_ENV]) {
    const target = readConnectionTarget(env[name]);
    if (!target.ok && target.reason === "missing") {
      return refuse("missing", `${name} 값이 없습니다. ${HOW_TO_SET}`);
    }
    if (!target.ok) {
      return refuse(
        "invalid",
        `${name} 값이 연결 주소 모양이 아닙니다. postgresql:// 로 시작하는 주소를 통째로 복사했는지 확인해 주세요.`,
      );
    }
    targets.push(target);
  }

  const [session, app] = targets.map(databaseIdentity);
  if (session !== app) {
    return refuse(
      "different_databases",
      `${E2E_APP_URL_ENV}과 ${E2E_SESSION_URL_ENV}이 서로 다른 DB를 가리킵니다. 같은 E2E 전용 프로젝트의 주소 두 개를 넣어 주세요.`,
    );
  }

  for (const name of APP_URL_ENVS) {
    const target = readConnectionTarget(env[name]);
    if (target.ok && databaseIdentity(target) === session) {
      return refuse(
        "same_as_app_database",
        `${E2E_SESSION_URL_ENV}이 ${name}과 같은 DB를 가리킵니다. 앱이 쓰는 DB(개발용, 운영용)는 초기화할 수 없습니다. ` +
          "E2E 테스트 전용 프로젝트를 따로 만들어 그 주소를 넣어 주세요.",
      );
    }
  }
  return { ok: true };
}

export class E2eDatabaseConfigError extends Error {
  override name = "E2eDatabaseConfigError";
}

/** 검사를 통과하지 못하면 무엇을 해야 하는지 적힌 오류를 던진다. */
export function assertE2eTarget(env: Env): void {
  const check = checkE2eTarget(env);
  if (!check.ok) throw new E2eDatabaseConfigError(check.message);
}
