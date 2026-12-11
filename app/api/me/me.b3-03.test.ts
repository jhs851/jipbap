import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getAuth } from "../../../data/auth.ts";
import { connectAppDb } from "../../../data/testing/app-db-mock.ts";
import { nextClientIp } from "../../../data/testing/client-ip.ts";
import { createSeededDatabase } from "../../../data/testing/seeded-database.ts";
import { TERMS_VERSION } from "../../../domain/account.ts";
import { AI_CONSENT_VERSION } from "../../../domain/ai-consent.ts";
import {
  BODY_AI_CONSENT_VERSION,
  BODY_STORAGE_CONSENT_VERSION,
} from "../../../domain/body-consent-versions.ts";

// B3-03 가입 신청 상태와 승인 전 막기 (docs/v3-auth-design.md 1.7·3장, docs/api-v3.md 3.2).
// 3번(대기·신청서 전 세션은 사용자 데이터 주소에서 403)은 app/api/session-required.b3-02.test.ts가 모든 주소에 대해 본다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { GET: getMe } = await import("./route.ts");
const { POST: postApplication } = await import("./application/route.ts");
const { GET: getSettings } = await import("../settings/route.ts");
const { approveApplicant } = await import("../../../data/admin.ts");

const BASE = "http://localhost:3000";
type Db = Awaited<ReturnType<typeof createSeededDatabase>>;
let test: Db;

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "b3-03-test-secret-0123456789abcdefgh");
  vi.stubEnv("BETTER_AUTH_URL", BASE);
  test = await createSeededDatabase();
  connectAppDb(test.db);
}, 60_000);

afterAll(async () => {
  connectAppDb(undefined);
  vi.unstubAllEnvs();
  await test.close();
});

async function rows<Row>(query: string): Promise<Row[]> {
  return (await test.db.execute(query)).rows as Row[];
}

type UserRow = {
  id: string;
  name: string;
  status: string;
  /** 날 질의라 시각은 글자로 온다. */
  applied_at: string | null;
  age14_confirmed_at: string | null;
  terms_agreed_version: string | null;
  terms_agreed_at: string | null;
};

async function userByEmail(email: string): Promise<UserRow | undefined> {
  const [row] = await rows<UserRow>(
    `select * from "user" where email = '${email}'`,
  );
  return row;
}

function signUpRequest(body: Record<string, unknown>): Promise<Response> {
  return getAuth().handler(
    new Request(`${BASE}/api/auth/sign-up/email`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: BASE,
        "x-forwarded-for": nextClientIp(),
      },
      body: JSON.stringify(body),
    }),
  );
}

const VALID = {
  password: "password-123",
  name: "  김심바  ",
  age14: true,
  termsVersion: TERMS_VERSION,
};

function cookieOf(response: Response): string {
  const raw = response.headers
    .getSetCookie()
    .find((cookie) => cookie.includes("session_token"));
  if (raw === undefined) throw new Error("세션 쿠키가 없다");
  return raw.split(";")[0] ?? "";
}

async function signUp(email: string): Promise<string> {
  const response = await signUpRequest({ ...VALID, email });
  expect(response.status).toBe(200);
  return cookieOf(response);
}

/** Apple·Google로 처음 들어온 사람 (라이브러리가 기본값 incomplete로 만든다). 여기서는 이메일 가입 뒤 상태를 되돌려 흉내 낸다. */
async function signUpIncomplete(email: string): Promise<string> {
  const cookie = await signUp(email);
  for (const statement of [
    `alter table "user" disable trigger user_status_forward_only`,
    `update "user" set status = 'incomplete', applied_at = null, age14_confirmed_at = null,
       terms_agreed_version = null, terms_agreed_at = null where email = '${email}'`,
    `alter table "user" enable trigger user_status_forward_only`,
  ]) {
    await test.db.execute(statement);
  }
  return cookie;
}

function me(cookie?: string): Promise<Response> {
  return getMe(
    new Request(`${BASE}/api/me`, {
      headers: cookie === undefined ? {} : { cookie },
    }),
  );
}

function apply(cookie: string, body: unknown): Promise<Response> {
  return postApplication(
    new Request(`${BASE}/api/me/application`, {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify(body),
    }),
  );
}

async function userCount(): Promise<number> {
  const [row] = await rows<{ count: number }>(
    `select count(*)::int as count from "user"`,
  );
  return row?.count ?? 0;
}

describe("B3-03 1번: 새 계정은 신청자이고 신청서가 저장된다", () => {
  it("이메일 신청: 승인 대기, 이름(앞뒤 공백 뗌), 만 14세 확인, 동의 문구 버전과 시각", async () => {
    const before = Date.now();
    await signUp("apply-email@example.com");
    const user = await userByEmail("apply-email@example.com");
    expect(user?.status).toBe("pending");
    expect(user?.name).toBe("김심바");
    expect(user?.terms_agreed_version).toBe(TERMS_VERSION);
    for (const at of [
      user?.applied_at,
      user?.age14_confirmed_at,
      user?.terms_agreed_at,
    ]) {
      expect(at).not.toBeNull();
      expect(new Date(at ?? "").getTime()).toBeGreaterThanOrEqual(
        before - 1000,
      );
    }
  });

  it("가입 본문으로 상태를 정할 수 없다 (status: approved를 보내도 승인 대기)", async () => {
    const response = await signUpRequest({
      ...VALID,
      email: "sneaky@example.com",
      status: "approved",
      aiEnabled: true,
    });
    expect(response.status).toBe(200);
    expect((await userByEmail("sneaky@example.com"))?.status).toBe("pending");
  });

  it("Apple·Google 신청(신청서 전): 신청서를 내면 승인 대기가 되고 같은 값이 저장된다", async () => {
    const cookie = await signUpIncomplete("apply-social@example.com");
    const before = await (await me(cookie)).json();
    expect(before.me.status).toBe("incomplete");

    const response = await apply(cookie, {
      name: " 애플 사용자 ",
      age14: true,
      termsVersion: TERMS_VERSION,
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, status: "pending" });
    const user = await userByEmail("apply-social@example.com");
    expect(user?.status).toBe("pending");
    expect(user?.name).toBe("애플 사용자");
    expect(user?.terms_agreed_version).toBe(TERMS_VERSION);
    expect(user?.age14_confirmed_at).not.toBeNull();
    expect(user?.terms_agreed_at).not.toBeNull();
    expect(user?.applied_at).not.toBeNull();

    // 이미 낸 사람은 아무것도 바꾸지 않는다
    const again = await apply(cookie, {
      name: "다른 이름",
      age14: true,
      termsVersion: TERMS_VERSION,
    });
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({
      ok: false,
      reason: "already_applied",
    });
    expect((await userByEmail("apply-social@example.com"))?.name).toBe(
      "애플 사용자",
    );
  });
});

describe("B3-03 2번: 만 14세·가입 동의가 없거나 이름이 비면 계정이 생기지 않는다 (이름 상한 30자)", () => {
  const thirty = "가".repeat(30);
  const thirtyOne = "가".repeat(31);

  it.each([
    ["만 14세 확인 없음", { age14: undefined }, [["age14", "required"]]],
    ["만 14세 false", { age14: false }, [["age14", "required"]]],
    ["가입 동의 없음", { termsVersion: undefined }, [["terms", "required"]]],
    [
      "옛 문구 버전",
      { termsVersion: "2000-01-01" },
      [["terms", "outdated_version"]],
    ],
    ["이름 빔", { name: "" }, [["name", "required"]]],
    ["이름 공백뿐", { name: "   " }, [["name", "required"]]],
    ["이름 31자", { name: thirtyOne }, [["name", "too_long"]]],
    [
      "모두 빠짐",
      { name: undefined, age14: undefined, termsVersion: undefined },
      [
        ["name", "required"],
        ["age14", "required"],
        ["terms", "required"],
      ],
    ],
  ] as const)(
    "이메일 신청 %s → 400 APPLICATION_INVALID, 계정 없음",
    async (_label, override, expected) => {
      const email = `invalid-${Math.random().toString(36).slice(2)}@example.com`;
      const countBefore = await userCount();
      const response = await signUpRequest({ ...VALID, email, ...override });
      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.code).toBe("APPLICATION_INVALID");
      expect(
        body.errors.map((error: { field: string; code: string }) => [
          error.field,
          error.code,
        ]),
      ).toEqual(expected);
      expect(await userCount()).toBe(countBefore);
      expect(await userByEmail(email)).toBeUndefined();
    },
  );

  it("이메일 신청: 이름 30자(앞뒤 공백 제외)는 된다", async () => {
    const response = await signUpRequest({
      ...VALID,
      email: "thirty@example.com",
      name: ` ${thirty} `,
    });
    expect(response.status).toBe(200);
    expect((await userByEmail("thirty@example.com"))?.name).toBe(thirty);
  });

  it("Apple·Google 신청서: 같은 검사이고 400 application_invalid, 상태는 그대로 신청서 전", async () => {
    const cookie = await signUpIncomplete("social-invalid@example.com");
    const cases = [
      [{ name: "   ", age14: true, termsVersion: TERMS_VERSION }, "name"],
      [{ name: thirtyOne, age14: true, termsVersion: TERMS_VERSION }, "name"],
      [{ name: "이름", termsVersion: TERMS_VERSION }, "age14"],
      [{ name: "이름", age14: true }, "terms"],
    ] as const;
    for (const [body, field] of cases) {
      const response = await apply(cookie, body);
      expect(response.status).toBe(400);
      const json = await response.json();
      expect(json.reason).toBe("application_invalid");
      expect(json.errors[0].field).toBe(field);
    }
    expect((await userByEmail("social-invalid@example.com"))?.status).toBe(
      "incomplete",
    );
    const ok = await apply(cookie, {
      name: thirty,
      age14: true,
      termsVersion: TERMS_VERSION,
    });
    expect(ok.status).toBe(200);
  });
});

describe("B3-03 3번(나머지): 신청자도 내 상태와 로그아웃은 된다", () => {
  it("승인 대기 세션으로 내 상태 200, 로그아웃 200", async () => {
    const cookie = await signUp("pending-me@example.com");
    expect((await me(cookie)).status).toBe(200);
    const signOut = await getAuth().handler(
      new Request(`${BASE}/api/auth/sign-out`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: BASE, cookie },
        body: "{}",
      }),
    );
    expect(signOut.status).toBe(200);
    expect((await me(cookie)).status).toBe(401);
  });
});

describe("B3-03 4번: 신청자의 식단·레시피·재료·설정 줄이 없다", () => {
  it("신청해도 사용자 데이터 표의 줄 수가 그대로다", async () => {
    const tables = [
      "settings",
      "recipes",
      "ingredients",
      "recipe_ingredients",
      "weekly_plans",
      "plan_items",
      "remembered_meals",
      "meal_ratings",
    ];
    const counts = async () =>
      Promise.all(
        tables.map(
          async (table) =>
            (
              await rows<{ count: number }>(
                `select count(*)::int as count from ${table}`,
              )
            )[0]?.count,
        ),
      );
    const before = await counts();
    await signUp("no-data@example.com");
    const cookie = await signUpIncomplete("no-data-social@example.com");
    await apply(cookie, {
      name: "이름",
      age14: true,
      termsVersion: TERMS_VERSION,
    });
    expect(await counts()).toEqual(before);
  });
});

describe("B3-03 5번: 내 상태", () => {
  it("승인된 사용자는 approved와 AI 켜짐 여부, 신청자는 pending, 세션이 없으면 401", async () => {
    const cookie = await signUp("approved-me@example.com");
    const pending = await (await me(cookie)).json();
    expect(pending).toEqual({
      ok: true,
      me: {
        name: "김심바",
        email: "approved-me@example.com",
        providers: ["email"],
        status: "pending",
        role: "user",
        aiEnabled: false,
        // agreedVersion: 묶음 바 B3-71 (api-v3 15.2)
        aiConsent: {
          required: true,
          version: AI_CONSENT_VERSION,
          agreedVersion: null,
        },
        // 몸 정보 동의 둘 (B3-40). 첫 문구 버전은 B3-47에서 넣는다(그 전에는 null)
        bodyConsent: {
          storage: { status: "none", version: BODY_STORAGE_CONSENT_VERSION },
          ai: { status: "none", version: BODY_AI_CONSENT_VERSION },
        },
        // 말로 시키기 기록 동의 (B3-75, api-v3 19.5). 문구 버전은 D3-38 전까지 없음
        assistantLogConsent: { status: "none", version: "2026-12-11" },
        autoCartEnabled: false,
        mustChangePassword: false,
      },
    });

    await test.db.execute(
      `update "user" set status = 'approved', ai_enabled = true where email = 'approved-me@example.com'`,
    );
    const approved = await (await me(cookie)).json();
    expect(approved.me.status).toBe("approved");
    expect(approved.me.aiEnabled).toBe(true);

    const none = await me();
    expect(none.status).toBe(401);
    expect(await none.json()).toEqual({ ok: false, reason: "unauthenticated" });
  });

  it("거절된 사람(계정이 지워짐)은 그 세션으로 401 unauthenticated다", async () => {
    const cookie = await signUp("rejected@example.com");
    await test.db.execute(
      `delete from "user" where email = 'rejected@example.com'`,
    );
    const response = await me(cookie);
    expect(response.status).toBe(401);
    expect((await response.json()).reason).toBe("unauthenticated");
  });
});

describe("B3-03 6번: 승인을 거두는 길이 없다 (상태는 앞으로만)", () => {
  it.each([
    ["approved", "pending"],
    ["approved", "incomplete"],
    ["pending", "incomplete"],
  ])("%s → %s는 DB가 거절한다", async (from, to) => {
    const email = `forward-${from}-${to}@example.com`;
    await signUp(email);
    if (from === "approved") {
      await test.db.execute(
        `update "user" set status = 'approved' where email = '${email}'`,
      );
    }
    await expect(
      test.db.execute(
        `update "user" set status = '${to}' where email = '${email}'`,
      ),
    ).rejects.toThrow();
    expect((await userByEmail(email))?.status).toBe(from);
  });

  it("승인된 사람은 신청서를 다시 내도 그대로 승인이다", async () => {
    const cookie = await signUp("stay-approved@example.com");
    await test.db.execute(
      `update "user" set status = 'approved' where email = 'stay-approved@example.com'`,
    );
    const response = await apply(cookie, {
      name: "이름",
      age14: true,
      termsVersion: TERMS_VERSION,
    });
    expect((await response.json()).reason).toBe("already_applied");
    expect((await userByEmail("stay-approved@example.com"))?.status).toBe(
      "approved",
    );
  });
});

// B3-59 (M-21, decisions 425행): 받는 가입 동의 버전은 2026-12-11 하나다. 옛 넷은 새 신청에서 거절되고,
// 이미 신청·승인된 사람의 저장된 버전은 다시 보지 않는다(326행).
const OLD_TERMS_VERSIONS = [
  "2026-12-01",
  "2026-12-07",
  "2026-12-09",
  "2026-12-10",
] as const;

describe("B3-59 2번: 옛 가입 동의 버전의 새 신청은 거절되고 저장되지 않는다", () => {
  it.each(OLD_TERMS_VERSIONS)(
    "이메일 신청 termsVersion %s → 400 APPLICATION_INVALID(terms outdated_version), 계정 없음",
    async (termsVersion) => {
      const email = `old-terms-${termsVersion}@example.com`;
      const countBefore = await userCount();
      const response = await signUpRequest({ ...VALID, email, termsVersion });
      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.code).toBe("APPLICATION_INVALID");
      expect(body.errors).toEqual([
        { field: "terms", code: "outdated_version" },
      ]);
      expect(await userCount()).toBe(countBefore);
      expect(await userByEmail(email)).toBeUndefined();
    },
  );

  it.each(OLD_TERMS_VERSIONS)(
    "Apple·Google 신청서 termsVersion %s → 400 application_invalid(terms outdated_version), 신청서 전 그대로",
    async (termsVersion) => {
      const email = `old-terms-social-${termsVersion}@example.com`;
      const cookie = await signUpIncomplete(email);
      const response = await apply(cookie, {
        name: "이름",
        age14: true,
        termsVersion,
      });
      expect(response.status).toBe(400);
      const json = await response.json();
      expect(json.reason).toBe("application_invalid");
      expect(json.errors).toEqual([
        { field: "terms", code: "outdated_version" },
      ]);
      const user = await userByEmail(email);
      expect(user?.status).toBe("incomplete");
      expect(user?.applied_at).toBeNull();
      expect(user?.terms_agreed_version).toBeNull();
    },
  );

  it("2026-12-11이면 이메일·Apple·Google 신청 모두 지금처럼 된다", async () => {
    expect(TERMS_VERSION).toBe("2026-12-11");
    await signUp("new-terms@example.com");
    const emailUser = await userByEmail("new-terms@example.com");
    expect(emailUser?.status).toBe("pending");
    expect(emailUser?.terms_agreed_version).toBe("2026-12-11");

    const cookie = await signUpIncomplete("new-terms-social@example.com");
    const response = await apply(cookie, {
      name: "이름",
      age14: true,
      termsVersion: "2026-12-11",
    });
    expect(response.status).toBe(200);
    const socialUser = await userByEmail("new-terms-social@example.com");
    expect(socialUser?.status).toBe("pending");
    expect(socialUser?.terms_agreed_version).toBe("2026-12-11");
  });
});

describe("B3-59 3번: 옛 버전으로 이미 신청·승인된 사람은 그대로다 (다시 묻지 않음, 326행)", () => {
  /** 옛 버전으로 신청했던 사람을 흉내 낸다: 지금 버전으로 가입한 뒤 저장된 버전만 옛것으로 바꾼다. */
  async function signUpWithStoredVersion(
    email: string,
    storedVersion: string,
  ): Promise<string> {
    const cookie = await signUp(email);
    await test.db.execute(
      `update "user" set terms_agreed_version = '${storedVersion}' where email = '${email}'`,
    );
    return cookie;
  }

  it.each(OLD_TERMS_VERSIONS)(
    "승인된 사람(저장된 버전 %s): 내 상태 approved, 사용자 데이터 주소 200, 다시 신청은 already_applied, 저장된 버전 그대로",
    async (storedVersion) => {
      const email = `approved-old-${storedVersion}@example.com`;
      const cookie = await signUpWithStoredVersion(email, storedVersion);
      // 관리자 승인과 같은 길(기본 재료·레시피·설정을 넣고 승인됨)
      const id = (await userByEmail(email))?.id;
      if (id === undefined) throw new Error("신청자가 없다");
      expect(await approveApplicant(id)).toEqual({ ok: true });

      const meResponse = await me(cookie);
      expect(meResponse.status).toBe(200);
      expect((await meResponse.json()).me.status).toBe("approved");

      const settings = await getSettings(
        new Request(`${BASE}/api/settings`, { headers: { cookie } }),
      );
      expect(settings.status).toBe(200);

      const again = await apply(cookie, {
        name: "이름",
        age14: true,
        termsVersion: TERMS_VERSION,
      });
      expect((await again.json()).reason).toBe("already_applied");

      const user = await userByEmail(email);
      expect(user?.status).toBe("approved");
      expect(user?.terms_agreed_version).toBe(storedVersion);
    },
  );

  it("이미 신청한 신청자(저장된 버전 2026-12-10): 내 상태 pending 그대로, 저장된 버전 그대로", async () => {
    const email = "pending-old-terms@example.com";
    const cookie = await signUpWithStoredVersion(email, "2026-12-10");
    const meResponse = await me(cookie);
    expect(meResponse.status).toBe(200);
    expect((await meResponse.json()).me.status).toBe("pending");

    const again = await apply(cookie, {
      name: "이름",
      age14: true,
      termsVersion: TERMS_VERSION,
    });
    expect((await again.json()).reason).toBe("already_applied");

    const user = await userByEmail(email);
    expect(user?.status).toBe("pending");
    expect(user?.terms_agreed_version).toBe("2026-12-10");
  });
});
