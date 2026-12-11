import { describe, expect, it, vi } from "vitest";
import { readConsentRows } from "../../../data/testing/account-rows.ts";
import { setUpRouteTestDatabase } from "../../../data/testing/route-test-database.ts";
import { apiRequest, jsonRequest } from "../_shared/testing/route-request.ts";

// B3-80 기록 동의 문구 버전 값: 버전 모듈을 바꿔 끼우지 않고 실제 값("2026-12-11", design-v3 33.9)으로 주소를 본다 (api-v3 19.5).
// E2E 서버인지는 DATABASE_URL로 가른다(Vercel 아님 + 오늘 고정은 setUpRouteTestDatabase가 맞춘다, data/ai/e2e-ai-script.ts).
// 앱의 DB는 db/client.ts를 바꿔 끼운 메모리 DB라 DATABASE_URL은 E2E 서버 판정에만 쓰인다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const route = await import("./assistant-log-consent/route.ts");
const meRoute = await import("./route.ts");

const test = setUpRouteTestDatabase({ today: "2027-01-04" });

/** E2E용 로컬 DB 주소 (db/e2e/local-target.ts의 값, app/은 db/를 import하지 않아 글자로 둔다. e2e-ai.test.ts와 같음). */
const LOCAL_E2E_DATABASE_URL = "postgresql://e2e@127.0.0.1:54329/postgres";
/** E2E용 로컬 DB가 아닌 주소 (개발 서버 자리). 닿지 않는다 — 판정에만 쓴다. */
const DEV_DATABASE_URL = "postgresql://dev@db.example.invalid:5432/postgres";

function agree(version: unknown) {
  return route.POST(
    jsonRequest("POST", "/api/me/assistant-log-consent", { version }),
  );
}
async function logConsentOfMe() {
  const response = await meRoute.GET(apiRequest("GET", "/api/me"));
  expect(response.status).toBe(200);
  return (await response.json()).me.assistantLogConsent;
}
async function logConsentVersions(): Promise<string[]> {
  return (await readConsentRows(test.db, test.userId))
    .filter((row) => row.kind === "assistant_log")
    .map((row) => row.version);
}
async function expectStatus(
  response: Promise<Response>,
  status: number,
  body: unknown,
) {
  const result = await response;
  expect(result.status).toBe(status);
  expect(await result.json()).toEqual(body);
}

describe("B3-80 개발 서버 (E2E 아님)", () => {
  it("1번: AI 켜짐·AI 동의가 유효한 X의 /api/me는 none + 2026-12-11", async () => {
    vi.stubEnv("DATABASE_URL", DEV_DATABASE_URL);
    await test.enableAi();
    expect(await logConsentOfMe()).toEqual({
      status: "none",
      version: "2026-12-11",
    });
  });

  it("2번: 2026-12-11로 동의하면 ok이고 다시 읽은 /api/me는 agreed", async () => {
    vi.stubEnv("DATABASE_URL", DEV_DATABASE_URL);
    await test.enableAi();
    await expectStatus(agree("2026-12-11"), 200, { ok: true });
    expect(await logConsentOfMe()).toEqual({
      status: "agreed",
      version: "2026-12-11",
    });
    expect(await logConsentVersions()).toEqual(["2026-12-11"]);
  });

  it("3번: 2026-12-10과 e2e-test는 400 invalid_input이고 아무것도 남지 않는다", async () => {
    vi.stubEnv("DATABASE_URL", DEV_DATABASE_URL);
    await test.enableAi();
    const invalid = { ok: false, reason: "invalid_input" };
    await expectStatus(agree("2026-12-10"), 400, invalid);
    await expectStatus(agree("e2e-test"), 400, invalid);
    expect(await logConsentVersions()).toEqual([]);
    expect((await logConsentOfMe()).status).toBe("none");
  });
});

describe("B3-80 E2E 서버", () => {
  it("4번: e2e-test를 지금처럼 받고, /api/me는 실제 문구 버전을 알린다", async () => {
    vi.stubEnv("DATABASE_URL", LOCAL_E2E_DATABASE_URL);
    await test.enableAi();
    expect(await logConsentOfMe()).toEqual({
      status: "none",
      version: "2026-12-11",
    });
    await expectStatus(agree("e2e-test"), 200, { ok: true });
    expect((await logConsentOfMe()).status).toBe("agreed");
    expect(await logConsentVersions()).toEqual(["e2e-test"]);
  });

  it("4번: E2E 서버도 실제 버전 2026-12-11을 받는다 (섞임 검사는 /api/me의 버전을 그대로 보낸다)", async () => {
    vi.stubEnv("DATABASE_URL", LOCAL_E2E_DATABASE_URL);
    await test.enableAi();
    await expectStatus(agree("2026-12-11"), 200, { ok: true });
    expect(await logConsentVersions()).toEqual(["2026-12-11"]);
  });
});
