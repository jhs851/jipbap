import { beforeEach, describe, expect, it, vi } from "vitest";
import { readConsentRows } from "../../../data/testing/account-rows.ts";
import {
  countAssistantLogs,
  insertAssistantLogs,
  insertConversationWithLog,
  readErasureKinds,
} from "../../../data/testing/assistant-log-rows.ts";
import { deleteAiConsentRows } from "../../../data/testing/body-rows.ts";
import {
  type RouteTestUser,
  setUpRouteTestDatabase,
} from "../../../data/testing/route-test-database.ts";
import { apiRequest, jsonRequest } from "../_shared/testing/route-request.ts";

// B3-75 말로 시키기 기록 동의: 켜기·끄기·/api/me 상태·끄면 지움·두 사용자 섞임. 설계 docs/api-v3.md 19.5·19.6.
// 버전 모듈을 바꿔 끼워 "v1"을 받게 하고, 한 묶음만 목록을 비워 "목록이 빈 때"(B3-80 전) 모양을 본다. 실제 값("2026-12-11")은 assistant-log-consent.b3-80.test.ts.
// 기록을 남기는 코드는 B3-76이다. 끄면 지움은 기록 줄을 표에 바로 넣어 본다(data/testing/assistant-log-rows.ts).

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const versions = vi.hoisted(() => ({
  accepted: ["v1"] as string[],
  current: "v1" as string | null,
}));
vi.mock("../../../domain/assistant-log-consent-versions.ts", () => ({
  ASSISTANT_LOG_CONSENT_VERSIONS: versions.accepted,
  ASSISTANT_LOG_CONSENT_E2E_VERSION: "e2e-test",
  get ASSISTANT_LOG_CONSENT_VERSION() {
    return versions.current;
  },
}));

const route = await import("./assistant-log-consent/route.ts");
const meRoute = await import("./route.ts");
const aiConsentRoute = await import("./ai-consent/route.ts");
const bodyStorageRoute = await import("./body-storage-consent/route.ts");

const test = setUpRouteTestDatabase({ today: "2027-01-04" });

beforeEach(() => {
  versions.accepted.splice(0, versions.accepted.length, "v1");
  versions.current = "v1";
});

const as = (user?: RouteTestUser): Record<string, string> =>
  user === undefined ? {} : { cookie: user.cookie };

function agree(version: unknown, user?: RouteTestUser) {
  return route.POST(
    jsonRequest("POST", "/api/me/assistant-log-consent", { version }, as(user)),
  );
}
function turnOff(user?: RouteTestUser) {
  return route.DELETE(
    apiRequest("DELETE", "/api/me/assistant-log-consent", as(user)),
  );
}
async function meOf(user?: RouteTestUser) {
  const response = await meRoute.GET(apiRequest("GET", "/api/me", as(user)));
  expect(response.status).toBe(200);
  return (await response.json()).me;
}
async function expectReject(
  response: Promise<Response>,
  status: number,
  reason: string,
) {
  const result = await response;
  expect(result.status).toBe(status);
  expect(await result.json()).toEqual({ ok: false, reason });
}
async function expectOk(response: Promise<Response>) {
  const result = await response;
  expect(result.status).toBe(200);
  expect(await result.json()).toEqual({ ok: true });
}
async function logConsentRows(userId: string) {
  return (await readConsentRows(test.db, userId)).filter(
    (row) => row.kind === "assistant_log",
  );
}

describe("B3-75 1번: AI 켜짐·AI 동의가 유효한 X가 앱 문구의 버전으로 동의하면 /api/me가 agreed이고 버전·시각이 남는다", () => {
  it("동의 전 none → 동의 → agreed, 동의 기록 한 줄", async () => {
    await test.enableAi();
    expect((await meOf()).assistantLogConsent).toEqual({
      status: "none",
      version: "v1",
    });
    await expectOk(agree("v1"));
    expect((await meOf()).assistantLogConsent).toEqual({
      status: "agreed",
      version: "v1",
    });
    const rows = await logConsentRows(test.userId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ version: "v1", withdrawnAt: null });
    expect(rows[0]?.agreedAt).toBeInstanceOf(Date);
  });

  it("문구 버전이 목록에서 빠지면 outdated", async () => {
    await test.enableAi();
    await expectOk(agree("v1"));
    versions.accepted.splice(0, versions.accepted.length, "v2");
    versions.current = "v2";
    expect((await meOf()).assistantLogConsent).toEqual({
      status: "outdated",
      version: "v2",
    });
  });
});

describe("B3-75 2번: AI 꺼짐이거나 AI 동의 전이면 거절되고 아무것도 남지 않는다", () => {
  it("AI 꺼짐 → 403 ai_disabled (버전이 틀려도 AI 꺼짐이 먼저)", async () => {
    await expectReject(agree("v1"), 403, "ai_disabled");
    await expectReject(agree("v0"), 403, "ai_disabled");
    expect(await logConsentRows(test.userId)).toEqual([]);
  });

  it("AI 켜짐 + AI 동의 없음 → 403 ai_consent_required", async () => {
    await test.enableAi();
    await deleteAiConsentRows(test.db, test.userId);
    await expectReject(agree("v1"), 403, "ai_consent_required");
    expect(await logConsentRows(test.userId)).toEqual([]);
  });
});

describe("B3-75 3번: 받는 목록에 없는 버전은 400 invalid_input", () => {
  it("모르는 버전·버전 없음·숫자", async () => {
    await test.enableAi();
    await expectReject(agree("v0"), 400, "invalid_input");
    await expectReject(agree(undefined), 400, "invalid_input");
    await expectReject(agree(1), 400, "invalid_input");
    expect(await logConsentRows(test.userId)).toEqual([]);
  });

  it("목록이 빈 때(B3-80 전 모양): /api/me의 version은 null이고 동의는 400 invalid_input (서버가 먼저 나가도 0줄, ★21)", async () => {
    versions.accepted.splice(0);
    versions.current = null;
    await test.enableAi();
    await expectReject(agree("v1"), 400, "invalid_input");
    expect((await meOf()).assistantLogConsent).toEqual({
      status: "none",
      version: null,
    });
  });
});

describe("B3-75 4번: 끄면 거둔 시각이 남고 그 전 기록이 모두 지워진다", () => {
  it("동의 → 기록 3줄(대화에 이어진 줄 포함) → 끄기 → none, 기록 0줄, 지운 일 assistant_logs", async () => {
    await test.enableAi();
    await expectOk(agree("v1"));
    await insertAssistantLogs(test.db, test.userId, 2);
    await insertConversationWithLog(test.db, test.userId);
    expect(await countAssistantLogs(test.db, test.userId)).toBe(3);

    await expectOk(turnOff());

    expect(await countAssistantLogs(test.db, test.userId)).toBe(0);
    expect((await meOf()).assistantLogConsent.status).toBe("none");
    const [row] = await logConsentRows(test.userId);
    expect(row?.withdrawnAt).toBeInstanceOf(Date);
    expect(await readErasureKinds(test.db, test.userId)).toEqual([
      "assistant_logs",
    ]);
  });

  it("끄기는 AI가 꺼졌어도 되고, 동의가 없어도 ok다", async () => {
    await expectOk(turnOff());
    expect(await readErasureKinds(test.db, test.userId)).toEqual([]);
  });

  it("다시 켜면 새 동의 줄이 생기고 빈 기록에서 시작한다", async () => {
    await test.enableAi();
    await expectOk(agree("v1"));
    await insertAssistantLogs(test.db, test.userId, 1);
    await expectOk(turnOff());
    await expectOk(agree("v1"));
    expect(await logConsentRows(test.userId)).toHaveLength(2);
    expect((await meOf()).assistantLogConsent.status).toBe("agreed");
    expect(await countAssistantLogs(test.db, test.userId)).toBe(0);
  });
});

describe("★25: AI 동의 거두기·운영자가 AI를 끔·① 거두기는 기록 동의와 기록을 건드리지 않는다", () => {
  it("셋을 모두 해도 기록 동의는 그대로이고 기록 줄도 그대로다", async () => {
    await test.enableAi();
    await expectOk(agree("v1"));
    await insertAssistantLogs(test.db, test.userId, 2);
    await expectOk(
      aiConsentRoute.DELETE(apiRequest("DELETE", "/api/me/ai-consent")),
    );
    await expectOk(
      bodyStorageRoute.DELETE(
        apiRequest("DELETE", "/api/me/body-storage-consent"),
      ),
    );
    await deleteAiConsentRows(test.db, test.userId);
    expect(await countAssistantLogs(test.db, test.userId)).toBe(2);
    expect((await meOf()).assistantLogConsent.status).toBe("agreed");
    expect(await readErasureKinds(test.db, test.userId)).not.toContain(
      "assistant_logs",
    );
  });
});

describe("B3-75 5번: Y의 세션으로는 X의 기록 동의 상태를 보거나 바꿀 수 없다 (섞임)", () => {
  it("X 동의·기록 → Y가 동의 시도·끄기 → X는 그대로, Y의 /api/me는 Y 자기 상태", async () => {
    await test.enableAi();
    await expectOk(agree("v1"));
    await insertAssistantLogs(test.db, test.userId, 2);
    const y = await test.signUpApprovedUser("log-y@example.com");

    await expectReject(agree("v1", y), 403, "ai_disabled");
    await expectOk(turnOff(y));
    expect((await meOf(y)).assistantLogConsent).toEqual({
      status: "none",
      version: "v1",
    });

    expect((await meOf()).assistantLogConsent.status).toBe("agreed");
    expect(await countAssistantLogs(test.db, test.userId)).toBe(2);
    expect(await logConsentRows(test.userId)).toHaveLength(1);
    expect(await readErasureKinds(test.db, test.userId)).toEqual([]);

    // Y도 켜고 끄면 Y의 것만 지운다
    await test.enableAi(y.userId);
    await expectOk(agree("v1", y));
    await insertAssistantLogs(test.db, y.userId, 1);
    await expectOk(turnOff(y));
    expect(await countAssistantLogs(test.db, y.userId)).toBe(0);
    expect(await countAssistantLogs(test.db, test.userId)).toBe(2);
    expect((await meOf()).assistantLogConsent.status).toBe("agreed");
  });

  it("세션 없이 부르면 401이고 아무것도 바뀌지 않는다", async () => {
    await test.enableAi();
    await expectOk(agree("v1"));
    const response = await route.DELETE(
      new Request("http://localhost:3000/api/me/assistant-log-consent", {
        method: "DELETE",
      }),
    );
    expect(response.status).toBe(401);
    expect((await meOf()).assistantLogConsent.status).toBe("agreed");
  });
});
