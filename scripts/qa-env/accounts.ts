/**
 * qa 시나리오의 X·Y·Z 계정을 준비하고 지운다 (B3-61 1번, QA3-01 6절의 `run-api.ts setup|delete`를 다시 만든 것).
 * 이 PC의 E2E 서버(127.0.0.1:3100)와 E2E용 로컬 DB(127.0.0.1:54329)에만 닿는다. 서버·DB는 drive.ts(또는 손으로) 띄운다.
 *
 *   node scripts/qa-env/accounts.ts setup    X·Y·Z 준비, 세션을 상태 파일에 남김
 *   node scripts/qa-env/accounts.ts delete   Y·Z 계정 삭제(앱의 계정 삭제 주소), X는 고정 계정이라 남김
 *   node scripts/qa-env/accounts.ts status   세 사람의 /api/me 상태
 *
 * 계정 (QA3-08 2번):
 * - X = E2E 고정 계정(db/e2e/account.ts: 승인됨·관리자·AI 켜짐). AI 동의는 받는 버전 중 가장 새 것(사진까지), 몸 정보 동의 ①·②.
 * - Y = 이메일 신청 → X가 승인. AI 꺼짐(승인 기본값).
 * - Z = 이메일 신청만 (승인 대기).
 *
 * - 세션 쿠키는 저장소 밖 임시 폴더의 상태 파일(STATE_PATH)에 남긴다. 로그인 횟수 제한(10분에 10번)에 걸리지 않게 다른 스크립트가 다시 쓴다.
 *   개발 전용 비밀번호·E2E 서버 세션뿐이고 운영 값이 아니다.
 * - 이미 있는 계정이면 신청을 건너뛰고 로그인만 한다(두 번 돌려도 된다).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { E2E_ACCOUNT } from "../../db/e2e/account.ts";
import { LOCAL_E2E_DATABASE_URL } from "../../db/e2e/local-target.ts";
import { TERMS_VERSION } from "../../domain/account.ts";
import { AI_CONSENT_VERSIONS } from "../../domain/ai-consent.ts";
import type { ApplicantsSuccess } from "../../domain/api-responses.ts";
import { checkServerTarget } from "./target.ts";

export const STATE_PATH = join(tmpdir(), "jipbap-qa-env", "accounts.json");

/** 개발 전용 비밀번호 (E2E용 로컬 DB에만 생긴다. 운영 비밀 아님) */
export const QA_ACCOUNTS = {
  X: { email: E2E_ACCOUNT.email, password: E2E_ACCOUNT.password, name: "E2E" },
  Y: {
    email: "qa-y@example.com",
    password: "qa-y-password-1234",
    name: "QA와이",
  },
  Z: {
    email: "qa-z@example.com",
    password: "qa-z-password-1234",
    name: "QA지",
  },
} as const;

type Label = keyof typeof QA_ACCOUNTS;
type Res = { status: number; json: unknown };
type State = Partial<Record<Label, { id: string | null; cookie: string }>>;

class Session {
  readonly jar = new Map<string, string>();
  readonly base: string;
  readonly label: Label;
  constructor(base: string, label: Label) {
    this.base = base;
    this.label = label;
  }

  cookie(): string {
    return [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ");
  }

  load(cookie: string) {
    for (const pair of cookie.split("; ")) {
      const at = pair.indexOf("=");
      if (at > 0) this.jar.set(pair.slice(0, at), pair.slice(at + 1));
    }
  }

  async call(method: string, path: string, body?: unknown): Promise<Res> {
    const headers: Record<string, string> = { "expo-origin": "jipbap://" };
    if (this.jar.size > 0) headers.cookie = this.cookie();
    if (body !== undefined) headers["content-type"] = "application/json";
    const response = await fetch(`${this.base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
    });
    for (const raw of response.headers.getSetCookie()) {
      const [pair = ""] = raw.split(";");
      const at = pair.indexOf("=");
      const name = pair.slice(0, at);
      const value = pair.slice(at + 1);
      if (value === "" || /max-age=0/i.test(raw)) this.jar.delete(name);
      else this.jar.set(name, value);
    }
    const text = await response.text();
    try {
      return { status: response.status, json: JSON.parse(text) };
    } catch {
      return { status: response.status, json: text };
    }
  }
}

/** E2E용 로컬 DB에서 사용자 번호를 읽는다 (읽기만. 주소는 고정값이라 다른 DB에 닿지 않는다). */
async function userIdOf(email: string): Promise<string | null> {
  const client = new pg.Client({
    connectionString: LOCAL_E2E_DATABASE_URL,
    ssl: false,
  });
  await client.connect();
  try {
    const rows = (
      await client.query(`select id from "user" where email = $1`, [email])
    ).rows as { id: string }[];
    return rows[0]?.id ?? null;
  } finally {
    await client.end();
  }
}

function fail(what: string, res: Res): never {
  throw new Error(
    `${what}: ${res.status} ${JSON.stringify(res.json).slice(0, 300)}`,
  );
}

function readState(): State {
  try {
    return JSON.parse(readFileSync(STATE_PATH, "utf8")) as State;
  } catch {
    return {};
  }
}

function writeState(state: State) {
  mkdirSync(join(tmpdir(), "jipbap-qa-env"), { recursive: true });
  writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`, {
    mode: 0o600,
  });
}

async function signIn(session: Session) {
  const { email, password } = QA_ACCOUNTS[session.label];
  const res = await session.call("POST", "/api/auth/sign-in/email", {
    email,
    password,
  });
  if (res.status !== 200) fail(`${session.label} 로그인`, res);
}

/** 신청하고(이미 있으면 건너뜀) 로그인한다. */
async function signUpOrIn(session: Session) {
  const { email, password, name } = QA_ACCOUNTS[session.label];
  const res = await session.call("POST", "/api/auth/sign-up/email", {
    email,
    password,
    name,
    age14: true,
    termsVersion: TERMS_VERSION,
  });
  if (res.status !== 200 && res.status !== 422)
    fail(`${session.label} 신청`, res);
  await signIn(session);
}

type Me = {
  me: {
    status?: string;
    bodyConsent?: {
      storage: { version: string | null };
      ai: { version: string | null };
    };
  };
};

async function meOf(session: Session): Promise<Me["me"]> {
  const res = await session.call("GET", "/api/me");
  if (res.status !== 200) fail(`${session.label} /api/me`, res);
  return (res.json as Me).me;
}

/** 승인 대기 목록에서 그 이메일의 사용자 번호를 찾는다 (관리자 X의 화면과 같은 주소). */
async function applicantIdOf(
  admin: Session,
  email: string,
): Promise<string | null> {
  const res = await admin.call("GET", "/api/admin/applicants");
  if (res.status !== 200) fail("승인 대기 목록", res);
  const list = (res.json as ApplicantsSuccess).view;
  return list.find((row) => row.email === email)?.userId ?? null;
}

export async function setupAccounts(base: string): Promise<State> {
  const X = new Session(base, "X");
  const Y = new Session(base, "Y");
  const Z = new Session(base, "Z");

  await signIn(X);
  const latestAi = AI_CONSENT_VERSIONS[AI_CONSENT_VERSIONS.length - 1];
  const ai = await X.call("POST", "/api/me/ai-consent", { version: latestAi });
  if (ai.status !== 200) fail("X AI 동의", ai);
  const xMe = await meOf(X);
  const body = xMe.bodyConsent;
  if (body?.storage.version != null) {
    const storage = await X.call("POST", "/api/me/body-storage-consent", {
      version: body.storage.version,
    });
    if (storage.status !== 200) fail("X 몸 정보 저장 동의(①)", storage);
  }
  if (body?.ai.version != null) {
    const bodyAi = await X.call("POST", "/api/me/body-ai-consent", {
      version: body.ai.version,
    });
    if (bodyAi.status !== 200) fail("X 몸 정보 AI 동의(②)", bodyAi);
  }

  await signUpOrIn(Y);
  await signUpOrIn(Z);
  const yApplicant = await applicantIdOf(X, QA_ACCOUNTS.Y.email);
  if (yApplicant !== null) {
    const approve = await X.call(
      "POST",
      `/api/admin/applicants/${yApplicant}/approve`,
      {},
    );
    if (approve.status !== 200) fail("X가 Y 승인", approve);
  }

  const expected: Record<Label, string> = {
    X: "approved",
    Y: "approved",
    Z: "pending",
  };
  const state: State = {};
  for (const session of [X, Y, Z]) {
    const me = await meOf(session);
    state[session.label] = {
      id: await userIdOf(QA_ACCOUNTS[session.label].email),
      cookie: session.cookie(),
    };
    console.log(
      `${session.label} ${QA_ACCOUNTS[session.label].email}: ${me.status ?? "?"}`,
    );
    if (me.status !== expected[session.label]) {
      throw new Error(
        `${session.label}의 상태가 ${expected[session.label]}가 아니다: ${me.status ?? "?"}`,
      );
    }
  }
  writeState(state);
  console.log(`세션: ${STATE_PATH}`);
  return state;
}

export async function deleteAccounts(base: string): Promise<void> {
  const state = readState();
  for (const label of ["Y", "Z"] as const) {
    const session = new Session(base, label);
    const saved = state[label];
    if (saved !== undefined) session.load(saved.cookie);
    let res = await session.call("POST", "/api/auth/delete-user", {
      password: QA_ACCOUNTS[label].password,
    });
    if (res.status === 401) {
      // 세션이 끝났으면 다시 로그인한다. 계정이 없으면 로그인이 실패한다 → 이미 지워짐
      const signedIn = await session.call("POST", "/api/auth/sign-in/email", {
        email: QA_ACCOUNTS[label].email,
        password: QA_ACCOUNTS[label].password,
      });
      if (signedIn.status !== 200) {
        console.log(`${label}: 계정 없음 (이미 지워짐)`);
        delete state[label];
        continue;
      }
      res = await session.call("POST", "/api/auth/delete-user", {
        password: QA_ACCOUNTS[label].password,
      });
    }
    if (res.status !== 200) fail(`${label} 계정 삭제`, res);
    console.log(`${label}: 지움`);
    delete state[label];
  }
  writeState(state);
}

export async function printStatus(base: string): Promise<void> {
  const state = readState();
  for (const label of ["X", "Y", "Z"] as const) {
    const session = new Session(base, label);
    const saved = state[label];
    if (saved === undefined) {
      console.log(`${label}: 세션 없음 (setup 전)`);
      continue;
    }
    session.load(saved.cookie);
    const res = await session.call("GET", "/api/me");
    console.log(
      `${label}: ${res.status} ${JSON.stringify(res.json).slice(0, 200)}`,
    );
  }
}

async function main(argv: readonly string[]): Promise<number> {
  const [command, ...rest] = argv;
  const target = checkServerTarget(rest[0], process.env);
  if (!target.ok) {
    console.error(target.reason);
    return 2;
  }
  if (command === "setup") await setupAccounts(target.base);
  else if (command === "delete") await deleteAccounts(target.base);
  else if (command === "status") await printStatus(target.base);
  else {
    console.error(
      "쓰는 법: node scripts/qa-env/accounts.ts setup|delete|status",
    );
    return 2;
  }
  return 0;
}

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
