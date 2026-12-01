/**
 * 로그인 스모크: **실제로 떠 있는 Next 서버**에 앱(Expo)과 같은 모양의 요청을 보내 로그인 길이 500 없이 도는지 본다.
 * vitest는 Better Auth의 handler를 직접 부르므로 Next가 만든 요청 객체를 거치지 않는다. 그 틈에서 생긴 버그
 * (f7a6213: 앱 출처 플러그인이 Next의 요청 객체로 new Request를 만들다 500)를 다시 막으려고 둔다.
 *
 *   node scripts/auth-smoke/check.ts --base http://127.0.0.1:3207            쓰는 길까지 (가입·로그인·세션·로그아웃)
 *   node scripts/auth-smoke/check.ts --base https://jipbap.vercel.app --read-only   DB에 쓰지 않는 길만 (운영 배포 뒤)
 *
 * - 앱처럼 Origin 없이 `expo-origin: jipbap://`를 싣는다 (@better-auth/expo 클라이언트가 모든 요청에 싣는다).
 * - --read-only: 틀린 비밀번호 로그인(401이어야 함), 가짜 쿠키 로그아웃, 쿠키만 있고 출처 없음(403)만. 계정을 만들지 않는다.
 * - 쓰는 길: 새 이메일로 신청 → 로그인 → 세션 보기 → 로그아웃 → 로그아웃한 쿠키로 세션 보기(없음).
 *   개발용·E2E DB에서만 쓴다. 신청한 계정은 지우지 않는다 (승인 대기 신청자로 남는다).
 * - 출력에는 쿠키·비밀번호를 찍지 않는다. 하나라도 기대와 다르면 종료 코드 1.
 */
import { randomBytes } from "node:crypto";
import { TERMS_VERSION } from "../../domain/account.ts";

const APP_ORIGIN = "jipbap://";

function arg(name: string): string | undefined {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : undefined;
}

type Step = { name: string; expected: number; actual: number };

async function call(
  base: string,
  path: string,
  init: {
    method: "GET" | "POST";
    headers?: Record<string, string>;
    body?: unknown;
  },
): Promise<Response> {
  return fetch(`${base}/api/auth${path}`, {
    method: init.method,
    headers: {
      ...(init.body === undefined
        ? {}
        : { "content-type": "application/json" }),
      ...init.headers,
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    redirect: "manual",
  });
}

function sessionCookie(response: Response): string | null {
  const raw = response.headers
    .getSetCookie()
    .find((cookie) => cookie.includes("session_token"));
  return raw?.split(";")[0] ?? null;
}

export async function runAuthSmoke(
  base: string,
  readOnly: boolean,
): Promise<Step[]> {
  const steps: Step[] = [];
  const record = (name: string, expected: number, response: Response) => {
    steps.push({ name, expected, actual: response.status });
  };
  const app = { "expo-origin": APP_ORIGIN };

  record(
    "앱 로그인, 틀린 비밀번호 (쿠키 없음) → 401",
    401,
    await call(base, "/sign-in/email", {
      method: "POST",
      headers: app,
      body: {
        email: "nobody-auth-smoke@example.com",
        password: "wrong-password-0",
      },
    }),
  );
  record(
    "앱 로그아웃, 가짜 쿠키 + expo-origin → 200",
    200,
    await call(base, "/sign-out", {
      method: "POST",
      headers: { ...app, cookie: "better-auth.session_token=invalid" },
      body: {},
    }),
  );
  record(
    "쿠키만 있고 출처 없음 → 403",
    403,
    await call(base, "/sign-out", {
      method: "POST",
      headers: { cookie: "better-auth.session_token=invalid" },
      body: {},
    }),
  );
  if (readOnly) return steps;

  const email = `auth-smoke-${randomBytes(6).toString("hex")}@example.com`;
  const password = `smoke-${randomBytes(9).toString("hex")}`;
  const signUp = await call(base, "/sign-up/email", {
    method: "POST",
    headers: app,
    body: {
      email,
      password,
      name: "스모크",
      age14: true,
      termsVersion: TERMS_VERSION,
    },
  });
  record("앱 신청 (쿠키 없음) → 200", 200, signUp);
  if (signUp.status !== 200) return steps;

  const signIn = await call(base, "/sign-in/email", {
    method: "POST",
    headers: app,
    body: { email, password },
  });
  record("앱 로그인 (쿠키 없음) → 200", 200, signIn);
  const cookie = sessionCookie(signIn);
  if (cookie === null) return steps;

  const session = await call(base, "/get-session", {
    method: "GET",
    headers: { ...app, cookie },
  });
  record("세션 보기 → 200", 200, session);

  record(
    "앱 로그아웃, 진짜 쿠키 + expo-origin → 200",
    200,
    await call(base, "/sign-out", {
      method: "POST",
      headers: { ...app, cookie },
      body: {},
    }),
  );
  const after = await call(base, "/get-session", {
    method: "GET",
    headers: { ...app, cookie },
  });
  const afterBody = (await after.json()) as unknown;
  steps.push({
    name: "로그아웃한 쿠키로 세션 보기 → 세션 없음(null)",
    expected: 1,
    actual: after.status === 200 && afterBody === null ? 1 : 0,
  });
  return steps;
}

if (import.meta.main) {
  const base = (arg("base") ?? "").replace(/\/$/, "");
  if (base === "") {
    console.error(
      "쓰는 법: node scripts/auth-smoke/check.ts --base <서버 주소> [--read-only]",
    );
    process.exit(2);
  }
  const readOnly = process.argv.includes("--read-only");
  const steps = await runAuthSmoke(base, readOnly);
  for (const step of steps) {
    console.log(
      `${step.actual === step.expected ? "통과" : "실패"}  ${step.name} (받은 값 ${step.actual})`,
    );
  }
  const failed = steps.filter((step) => step.actual !== step.expected);
  console.log(
    failed.length === 0
      ? `로그인 스모크: ${steps.length}개 모두 통과`
      : `로그인 스모크: ${failed.length}개 실패`,
  );
  process.exitCode = failed.length === 0 ? 0 : 1;
}
