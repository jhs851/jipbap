import { readdirSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { getAuth } from "../../data/auth.ts";
import { createAuth } from "../../data/auth-core.ts";
import { connectAppDb } from "../../data/testing/app-db-mock.ts";
import { nextClientIp } from "../../data/testing/client-ip.ts";
import {
  createQueryLoggedDatabase,
  type QueryLoggedDatabase,
} from "../../data/testing/query-logged-database.ts";
import { TERMS_VERSION } from "../../domain/account.ts";

// B3-02 모든 앱용 API에 로그인 요구 (docs/v3-auth-design.md 1.7·4장·5장).
//
// 주소 목록을 손으로 적지 않는다. app/api 아래의 route.ts를 모두 찾아, 내보낸 메서드마다 세션 없이 부른다.
// 새 route.ts가 생기면 자동으로 "로그인 필요" 쪽에 들어간다. 세션 없이 열리는 것은 아래 SESSIONLESS(설계 5장)뿐이고,
// 거기에 넣으려면 설계 5장을 함께 고쳐야 한다.

vi.mock(
  "../../db/client.ts",
  async () => (await import("../../data/testing/app-db-mock.ts")).appDbMock,
);

const SECRET = "b3-02-test-secret-0123456789abcdefgh";
const BASE = "http://localhost:3000";

/** 세션 없이 열리는 주소 (설계 5장). 값은 그 주소가 세션 없이 무엇을 돌려주는지. */
const SESSIONLESS: Record<
  string,
  "public" | "unknown_endpoint" | "library" | "cron" | "extension_token"
> = {
  today: "public",
  "week-to-show": "public",
  "[...path]": "unknown_endpoint",
  "auth/[...all]": "library",
  "cron/wake-db": "cron",
  "cron/sunday-draft": "cron",
  // 확장 연결 코드 → 토큰 (B3-18). POST는 코드가 증명, DELETE(확장 로그아웃)는 확장 토큰이 있어야 한다
  "extension/token": "extension_token",
};

/** 확장 토큰(`Authorization: Bearer`)도 받는 주소 (B3-18, 설계 1.6). 그 밖의 주소는 토큰을 받지 않는다. */
const EXTENSION_ROUTES = new Set([
  "weeks/[weekStart]/shopping-list",
  "ingredients/[ingredientId]/coupang-product",
  // 쿠팡 위험 안내 동의 (묶음 라 B3-50, api-v3 10.4): Safari 확장이 토큰으로 부른다
  "extension/auto-cart-consent",
]);

/** 세션만 보는 주소 (B3-03): 신청서 전·승인 대기도 부를 수 있다. 세션이 없으면 다른 주소처럼 401이다. */
const SESSION_ONLY = new Set([
  "me",
  "me/application",
  "me/apple-authorization",
]);

/** 거절할 때 닿아도 되는 표: 세션 찾기(session, user). 사용자 데이터 표가 아니다. 모드(app_state)는 B3-09부터 읽지 않는다. */
const GATE_TABLES = new Set(["session", "user"]);

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
type Method = (typeof METHODS)[number];
type Handler = (
  request: Request,
  context: { params: Promise<Record<string, string | string[]>> },
) => Promise<Response> | Response;

/** 주소 칸([weekStart] 등)에 넣을 값. 검사가 먼저라 값은 무엇이든 되지만 모양은 맞춘다. */
const PARAM_VALUES: Record<string, string> = {
  weekStart: "2026-11-30",
  date: "2026-12-01",
  slot: "lunch",
  recipeId: "1",
  ingredientId: "1",
};

const API_DIR = dirname(fileURLToPath(import.meta.url));

type Route = {
  /** app/api 아래의 경로 (예: "weeks/[weekStart]/plan"). */
  dir: string;
  handlers: Partial<Record<Method, Handler>>;
};

async function discoverRoutes(): Promise<Route[]> {
  const files = readdirSync(API_DIR, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(`${sep}route.ts`) || file === "route.ts")
    .sort();
  const routes: Route[] = [];
  for (const file of files) {
    const dir = dirname(file).split(sep).join("/");
    const module = (await import(join(API_DIR, file))) as Record<
      string,
      unknown
    >;
    const handlers: Partial<Record<Method, Handler>> = {};
    for (const method of METHODS) {
      const handler = module[method];
      if (typeof handler === "function") handlers[method] = handler as Handler;
    }
    routes.push({ dir, handlers });
  }
  return routes;
}

function urlPathOf(dir: string): string {
  const segments = dir.split("/").map((segment) => {
    const name = /^\[(?:\.\.\.)?(.+)\]$/.exec(segment)?.[1];
    if (name === undefined) return segment;
    return PARAM_VALUES[name] ?? "x";
  });
  return `/api/${segments.join("/")}`;
}

function paramsOf(dir: string): Record<string, string | string[]> {
  const params: Record<string, string | string[]> = {};
  for (const segment of dir.split("/")) {
    const catchAll = /^\[\.\.\.(.+)\]$/.exec(segment)?.[1];
    const single = /^\[([^.].*)\]$/.exec(segment)?.[1];
    if (catchAll !== undefined) params[catchAll] = ["x"];
    else if (single !== undefined) params[single] = PARAM_VALUES[single] ?? "x";
  }
  return params;
}

function call(
  route: Route,
  method: Method,
  headers: Record<string, string> = {},
): Promise<Response> {
  const handler = route.handlers[method];
  if (handler === undefined) throw new Error(`${route.dir} ${method} 없음`);
  const hasBody = method === "POST" || method === "PUT" || method === "PATCH";
  const request = new Request(`${BASE}${urlPathOf(route.dir)}`, {
    method,
    headers: hasBody
      ? { "Content-Type": "application/json", ...headers }
      : headers,
    ...(hasBody ? { body: "{}" } : {}),
  });
  return Promise.resolve(
    handler(request, { params: Promise.resolve(paramsOf(route.dir)) }),
  );
}

/** SQL 한 줄이 닿는 public 표 이름들 (Drizzle은 표 이름을 큰따옴표로 감싼다). */
function tablesIn(query: string): string[] {
  return [...query.matchAll(/(?:from|into|update|join)\s+"([a-z_]+)"/gi)].map(
    (match) => match[1] ?? "",
  );
}

function sessionCookieOf(response: Response): string {
  const raw = response.headers
    .getSetCookie()
    .find((cookie) => cookie.includes("session_token"));
  if (raw === undefined) throw new Error("세션 쿠키가 없다");
  return raw.split(";")[0] ?? "";
}

async function signUp(
  auth: { handler: (request: Request) => Promise<Response> },
  email: string,
): Promise<string> {
  const response = await auth.handler(
    new Request(`${BASE}/api/auth/sign-up/email`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: BASE,
        "x-forwarded-for": nextClientIp(),
      },
      body: JSON.stringify({
        email,
        password: "password-123",
        name: "테스트",
        age14: true,
        termsVersion: TERMS_VERSION,
      }),
    }),
  );
  expect(response.status).toBe(200);
  return sessionCookieOf(response);
}

let test: QueryLoggedDatabase;
let routes: Route[];
const cookies = {
  valid: "",
  foreign: "",
  expired: "",
  pending: "",
  incomplete: "",
  mustChangePassword: "",
};

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", SECRET);
  vi.stubEnv("BETTER_AUTH_URL", BASE);
  vi.stubEnv("CRON_SECRET", "cron-secret-for-b3-02-test");
  test = await createQueryLoggedDatabase();
  connectAppDb(test.db);
  routes = await discoverRoutes();

  cookies.valid = await signUp(getAuth(), "valid@example.com");
  await test.plain.execute(
    `update "user" set status = 'approved' where email = 'valid@example.com'`,
  );
  // 이메일 신청자는 승인 대기다 (B3-03 1번)
  cookies.pending = await signUp(getAuth(), "pending@example.com");
  // 신청서 전(Apple·Google로 처음 들어온 사람)은 라이브러리가 기본값으로 만든다. 여기서는 줄을 직접 만든다.
  cookies.incomplete = await signUp(getAuth(), "incomplete@example.com");
  for (const statement of [
    `alter table "user" disable trigger user_status_forward_only`,
    `update "user" set status = 'incomplete' where email = 'incomplete@example.com'`,
    `alter table "user" enable trigger user_status_forward_only`,
  ]) {
    await test.plain.execute(statement);
  }
  // 임시 비밀번호로 들어와 아직 바꾸지 않은 승인된 사용자 (B3-19)
  cookies.mustChangePassword = await signUp(getAuth(), "temp@example.com");
  await test.plain.execute(
    `update "user" set status = 'approved', must_change_password = true,
       temp_password_expires_at = now() + interval '1 day'
     where email = 'temp@example.com'`,
  );
  // 다른 서버(다른 서명 키)가 만든 세션 값. 같은 DB에 줄이 있어도 서명이 틀리다.
  const otherServer = createAuth({
    db: test.plain,
    secret: "another-server-secret-0123456789abcdef",
    baseURL: BASE,
  });
  cookies.foreign = await signUp(otherServer, "foreign@example.com");
  // 끝난 세션: 만든 뒤 만료 시각을 지난 시각으로 바꾼다.
  cookies.expired = await signUp(getAuth(), "expired@example.com");
  await test.plain.execute(
    `update session set expires_at = now() - interval '1 second'
     where user_id = (select id from "user" where email = 'expired@example.com')`,
  );
}, 60_000);

afterAll(async () => {
  connectAppDb(undefined);
  vi.unstubAllEnvs();
  await test.close();
});

beforeEach(async () => {
  await test.setMultiUserMode(true);
  test.queries.length = 0;
});

function protectedCases(): [string, Method, Route][] {
  return routes
    .filter((route) => SESSIONLESS[route.dir] === undefined)
    .flatMap((route) =>
      (Object.keys(route.handlers) as Method[]).map(
        (method): [string, Method, Route] => [
          `${method} ${urlPathOf(route.dir)}`,
          method,
          route,
        ],
      ),
    );
}

describe("B3-02 주소 찾기", () => {
  it("route.ts를 찾았고, 세션 없이 열리는 목록(설계 5장)의 주소가 모두 실제로 있다", () => {
    expect(routes.length).toBeGreaterThan(30);
    const dirs = routes.map((route) => route.dir);
    for (const dir of Object.keys(SESSIONLESS)) expect(dirs).toContain(dir);
    expect(protectedCases().length).toBeGreaterThan(30);
  });
});

describe("B3-02 1번: 전환 뒤 모드에서 세션 없이 부르면 401 unauthenticated이고 사용자 데이터에 닿지 않는다", () => {
  it("로그인이 필요한 모든 주소·메서드", async () => {
    for (const [label, method, route] of protectedCases()) {
      test.queries.length = 0;
      const response = await call(route, method);
      expect(response.status, label).toBe(401);
      expect(await response.json(), label).toEqual({
        ok: false,
        reason: "unauthenticated",
      });
      // 세션 없는 요청은 DB에 닿지 않는다 (B3-09: 모드를 보지 않고 늘 거절)
      expect(test.queries.flatMap(tablesIn), label).toEqual([]);
    }
  });

  it("세션 없이 열리는 주소: 오늘·보여줄 주는 200, 없는 주소는 404 unknown_endpoint", async () => {
    for (const route of routes) {
      const kind = SESSIONLESS[route.dir];
      if (kind !== "public" && kind !== "unknown_endpoint") continue;
      for (const method of Object.keys(route.handlers) as Method[]) {
        const response = await call(route, method);
        const label = `${method} ${route.dir}`;
        if (kind === "public") expect(response.status, label).toBe(200);
        else {
          expect(response.status, label).toBe(404);
          expect((await response.json()).reason, label).toBe(
            "unknown_endpoint",
          );
        }
      }
    }
  });
});

describe("B3-02 2번: 망가진 세션 값, 다른 서버의 세션 값, 끝난 세션도 1번과 같다 (500이 아니다)", () => {
  it.each([
    ["망가진 값", () => "better-auth.session_token=not-a-real-token.garbage"],
    ["다른 서버의 값", () => cookies.foreign],
    ["끝난 세션", () => cookies.expired],
  ])("%s", async (_label, cookieOf) => {
    for (const [label, method, route] of protectedCases()) {
      test.queries.length = 0;
      const response = await call(route, method, { cookie: cookieOf() });
      expect(response.status, label).toBe(401);
      expect((await response.json()).reason, label).toBe("unauthenticated");
      const touched = test.queries.flatMap(tablesIn);
      for (const table of touched) {
        expect(GATE_TABLES.has(table), `${label}: ${table}`).toBe(true);
      }
    }
  });

  // 새 계정은 아직 데이터가 없다(설정 줄은 승인 때 B3-12). 빈 목록도 200인 레시피 목록으로 본다
  it("살아 있는 세션이면 통과한다 (GET /api/recipes 200)", async () => {
    const recipesRoute = routes.find((route) => route.dir === "recipes");
    if (recipesRoute === undefined) throw new Error("recipes 주소 없음");
    const response = await call(recipesRoute, "GET", {
      cookie: cookies.valid,
    });
    expect(response.status).toBe(200);
    expect((await response.json()).ok).toBe(true);
  });
});

describe("B3-03 3번: 신청서 전·승인 대기의 세션은 사용자 데이터 주소에서 403이고 아무것도 읽거나 바꾸지 않는다", () => {
  it.each([
    ["승인 대기", () => cookies.pending, "pending_approval"],
    ["신청서 전", () => cookies.incomplete, "application_incomplete"],
  ])("%s", async (_label, cookieOf, reason) => {
    for (const [label, method, route] of protectedCases()) {
      if (SESSION_ONLY.has(route.dir)) continue;
      test.queries.length = 0;
      const response = await call(route, method, { cookie: cookieOf() });
      expect(response.status, label).toBe(403);
      expect((await response.json()).reason, label).toBe(reason);
      for (const table of test.queries.flatMap(tablesIn)) {
        expect(GATE_TABLES.has(table), `${label}: ${table}`).toBe(true);
      }
    }
  });

  it("전환 전 표시가 남아 있어도 승인 대기 세션은 403이다", async () => {
    await test.setMultiUserMode(false);
    const settingsRoute = routes.find((route) => route.dir === "settings");
    if (settingsRoute === undefined) throw new Error("settings 주소 없음");
    const response = await call(settingsRoute, "GET", {
      cookie: cookies.pending,
    });
    expect(response.status).toBe(403);
    expect((await response.json()).reason).toBe("pending_approval");
  });
});

describe("B3-19 2번: 임시 비밀번호 세션은 내 상태 말고 모든 주소에서 403 password_change_required이고 사용자 데이터에 닿지 않는다", () => {
  it("로그인이 필요한 모든 주소·메서드 (내 상태 GET /api/me만 예외)", async () => {
    for (const [label, method, route] of protectedCases()) {
      if (route.dir === "me") continue;
      test.queries.length = 0;
      const response = await call(route, method, {
        cookie: cookies.mustChangePassword,
      });
      expect(response.status, label).toBe(403);
      expect((await response.json()).reason, label).toBe(
        "password_change_required",
      );
      for (const table of test.queries.flatMap(tablesIn)) {
        expect(GATE_TABLES.has(table), `${label}: ${table}`).toBe(true);
      }
    }
  });

  it("내 상태는 200이고 mustChangePassword: true", async () => {
    const route = routes.find((candidate) => candidate.dir === "me");
    if (route === undefined) throw new Error("me 주소 없음");
    const response = await call(route, "GET", {
      cookie: cookies.mustChangePassword,
    });
    expect(response.status).toBe(200);
    expect((await response.json()).me.mustChangePassword).toBe(true);
  });
});

describe("B3-18: 확장 토큰은 확장 주소에서만 받고, 토큰 주소는 세션 없이 연다", () => {
  it("살아 있는 확장 토큰(PC·Safari, B3-49)을 실어도 확장 주소 밖은 모두 401이고 사용자 데이터에 닿지 않는다", async () => {
    const tokens = { pc: "a".repeat(43), safari: "b".repeat(43) };
    for (const [client, token] of Object.entries(tokens)) {
      await test.plain.execute(
        `insert into extension_tokens (user_id, kind, client, token_hash, expires_at)
         select id, 'token', '${client}', encode(sha256('${token}'::bytea), 'hex'), now() + interval '1 day'
         from "user" where email = 'valid@example.com'`,
      );
    }
    for (const token of Object.values(tokens)) {
      for (const [label, method, route] of protectedCases()) {
        if (EXTENSION_ROUTES.has(route.dir)) continue;
        test.queries.length = 0;
        const response = await call(route, method, {
          authorization: `Bearer ${token}`,
        });
        expect(response.status, label).toBe(401);
        expect(test.queries.flatMap(tablesIn), label).toEqual([]);
      }
    }
    for (const dir of EXTENSION_ROUTES) {
      const route = routes.find((candidate) => candidate.dir === dir);
      expect(route, dir).toBeDefined();
    }
  });

  it("POST /api/extension/token은 세션 없이 열린다(틀린 코드는 400), DELETE는 토큰이 없으면 401", async () => {
    const route = routes.find(
      (candidate) => candidate.dir === "extension/token",
    );
    if (route === undefined) throw new Error("extension/token 없음");
    const posted = await call(route, "POST", {
      "x-forwarded-for": nextClientIp(),
    });
    expect(posted.status).toBe(400);
    expect((await posted.json()).reason).toBe("pairing_code_invalid");
    const deleted = await call(route, "DELETE");
    expect(deleted.status).toBe(401);
  });
});

describe("B3-02 3번: 예약 작업 주소는 세션이 아니라 비밀 값으로만 열린다", () => {
  it.each(["cron/wake-db", "cron/sunday-draft"])(
    "%s: 살아 있는 세션이 있어도 비밀 값이 없으면 401이고 DB에 닿지 않는다",
    async (dir) => {
      const route = routes.find((candidate) => candidate.dir === dir);
      if (route === undefined) throw new Error(`${dir} 없음`);
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const response = await call(route, "GET", { cookie: cookies.valid });
      expect(response.status).toBe(401);
      expect(test.queries).toEqual([]);
      vi.mocked(console.warn).mockRestore();
    },
  );
});

describe("B3-09: 마이그레이션 B 뒤 코드에는 전환 전 모드의 legacy 길(세션 없는 요청을 v2처럼 받음)이 없다", () => {
  it("app_state가 전환 전 표시(multi_user_since 빔)여도 세션 없는 요청은 401이고 DB에 닿지 않는다", async () => {
    await test.setMultiUserMode(false);
    for (const dir of ["settings", "weeks/[weekStart]/plan"]) {
      const route = routes.find((candidate) => candidate.dir === dir);
      if (route === undefined) throw new Error(`${dir} 없음`);
      test.queries.length = 0;
      const response = await call(route, "GET");
      expect(response.status, dir).toBe(401);
      expect((await response.json()).reason, dir).toBe("unauthenticated");
      expect(test.queries.flatMap(tablesIn), dir).toEqual([]);
    }
  });

  it("전환 전 모드에서도 예약 작업은 비밀 값이 없으면 401이다", async () => {
    await test.setMultiUserMode(false);
    const route = routes.find((candidate) => candidate.dir === "cron/wake-db");
    if (route === undefined) throw new Error("cron/wake-db 없음");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await call(route, "GET")).status).toBe(401);
    vi.mocked(console.warn).mockRestore();
  });
});
