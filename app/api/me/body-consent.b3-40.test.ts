import { beforeEach, describe, expect, it, vi } from "vitest";
import { readConsentRows } from "../../../data/testing/account-rows.ts";
import {
  countBodyRows,
  deleteAiConsentRows,
  insertBodyInfo,
} from "../../../data/testing/body-rows.ts";
import {
  type RouteTestUser,
  setUpRouteTestDatabase,
} from "../../../data/testing/route-test-database.ts";
import { sentToAi } from "../../../data/testing/sent-to-ai.ts";
import { apiRequest, jsonRequest } from "../_shared/testing/route-request.ts";

// B3-40 몸 정보 동의 둘: 주소·`/api/me`·두 사용자 섞임·대화 요청에 몸 정보가 가는지 (가짜 AI). docs/api-v3.md 8.2·8.5·8.6·8.8.
// 첫 문구 버전은 B3-47에서 넣는다. 여기서는 버전 모듈을 바꿔 끼워 "v1"을 받게 하고, 한 묶음만 목록을 비워 B3-47 전의 모양을 본다.
// 몸 정보 줄의 준비·세기는 data/testing/body-rows.ts (app/ 아래 테스트는 db/를 import하지 않는다).

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const versions = vi.hoisted(() => ({
  storage: ["v1"] as string[],
  ai: ["v1"] as string[],
  current: "v1" as string | null,
}));
vi.mock("../../../domain/body-consent-versions.ts", () => ({
  BODY_STORAGE_CONSENT_VERSIONS: versions.storage,
  BODY_AI_CONSENT_VERSIONS: versions.ai,
  BODY_CONSENT_E2E_VERSION: "e2e-test",
  get BODY_STORAGE_CONSENT_VERSION() {
    return versions.current;
  },
  get BODY_AI_CONSENT_VERSION() {
    return versions.current;
  },
}));

const askModel = vi.hoisted(() => vi.fn());
vi.mock("../../../data/ai/assistant-model.ts", () => ({
  askClaudeAssistant: askModel,
}));

const storageRoute = await import("./body-storage-consent/route.ts");
const aiRoute = await import("./body-ai-consent/route.ts");
const meRoute = await import("./route.ts");
const proposalsRoute = await import("../assistant/proposals/route.ts");

const TODAY = "2026-12-07";
const test = setUpRouteTestDatabase({ today: TODAY });

/** 가짜 AI: 도구 없이 바로 끝낸다. 받은 요청은 askModel.mock.calls에 남는다. */
const DONE = { stopReason: "end_turn", content: [], toolUses: [] };

beforeEach(() => {
  for (const list of [versions.storage, versions.ai]) {
    list.splice(0, list.length, "v1");
  }
  versions.current = "v1";
  askModel.mockReset();
  askModel.mockResolvedValue(DONE);
});

const as = (user?: RouteTestUser): Record<string, string> =>
  user === undefined ? {} : { cookie: user.cookie };

function agreeStorage(version: unknown, user?: RouteTestUser) {
  return storageRoute.POST(
    jsonRequest("POST", "/api/me/body-storage-consent", { version }, as(user)),
  );
}
function withdrawStorage(user?: RouteTestUser) {
  return storageRoute.DELETE(
    apiRequest("DELETE", "/api/me/body-storage-consent", as(user)),
  );
}
function agreeAi(version: unknown, user?: RouteTestUser) {
  return aiRoute.POST(
    jsonRequest("POST", "/api/me/body-ai-consent", { version }, as(user)),
  );
}
function withdrawAi(user?: RouteTestUser) {
  return aiRoute.DELETE(
    apiRequest("DELETE", "/api/me/body-ai-consent", as(user)),
  );
}
async function bodyConsentOfMe(user?: RouteTestUser) {
  const body = await (
    await meRoute.GET(apiRequest("GET", "/api/me", as(user)))
  ).json();
  return body.me.bodyConsent;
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

/** 대화 입력 한 번을 보내고, 그 요청에서 가짜 AI가 받은 것을 글자로 돌려준다. */
async function askAndCapture(): Promise<string> {
  askModel.mockClear();
  const response = await proposalsRoute.POST(
    jsonRequest("POST", "/api/assistant/proposals", {
      text: "목요일 저녁 뭐야?",
      viewedWeek: TODAY,
      selectedDay: null,
    }),
  );
  expect(response.status).toBe(200);
  expect(askModel).toHaveBeenCalled();
  return sentToAi(askModel.mock.calls.map(([request]) => request));
}

describe("B3-40 1번: ① 없음이면 ② 동의는 403 body_consent_required이고 아무것도 남지 않는다", () => {
  it("① 없음 + AI 켜짐·동의 → ② 동의 403 body_consent_required", async () => {
    await test.enableAi();
    await expectReject(agreeAi("v1"), 403, "body_consent_required");
    expect(await bodyConsentOfMe()).toEqual({
      storage: { status: "none", version: "v1" },
      ai: { status: "none", version: "v1" },
    });
  });
});

describe("B3-40 2번: ① 동의가 남고 /api/me에 ①·②의 상태와 지금 버전이 온다", () => {
  it("동의 → agreed, 받는 버전이 아니면 400 invalid_input", async () => {
    await expectReject(agreeStorage("v0"), 400, "invalid_input");
    await expectReject(agreeStorage(undefined), 400, "invalid_input");
    await expectOk(agreeStorage("v1"));
    expect(await bodyConsentOfMe()).toEqual({
      storage: { status: "agreed", version: "v1" },
      ai: { status: "none", version: "v1" },
    });
    const rows = (await readConsentRows(test.db, test.userId)).filter(
      (row) => row.kind === "body_storage",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ version: "v1", withdrawnAt: null });
    expect(rows[0]?.agreedAt).toBeInstanceOf(Date);
  });

  it("AI가 꺼진 사람도 ① 동의·거두기를 한다 (319행)", async () => {
    await expectOk(agreeStorage("v1"));
    await expectOk(withdrawStorage());
    expect((await bodyConsentOfMe()).storage.status).toBe("none");
  });

  it("B3-47 전(받는 목록이 비어 있음): /api/me의 version은 null이고 ① 동의는 400 invalid_input (운영에서 저장이 켜지지 않음)", async () => {
    versions.storage.splice(0);
    versions.ai.splice(0);
    versions.current = null;
    await expectReject(agreeStorage("v1"), 400, "invalid_input");
    expect(await bodyConsentOfMe()).toEqual({
      storage: { status: "none", version: null },
      ai: { status: "none", version: null },
    });
  });
});

describe("B3-40 3번: ② 동의는 ①, AI 켜짐, AI 동의가 모두 있어야 한다 (순서대로 거절)", () => {
  it("① 있음 + AI 꺼짐 → 403 ai_disabled", async () => {
    await expectOk(agreeStorage("v1"));
    await expectReject(agreeAi("v1"), 403, "ai_disabled");
  });

  it("① 없음 + AI 꺼짐 → ① 먼저: 403 body_consent_required", async () => {
    await expectReject(agreeAi("v1"), 403, "body_consent_required");
  });

  it("① + AI 켜짐·동의 → 받는 버전이 아니면 400, 받는 버전이면 agreed", async () => {
    await test.enableAi();
    await expectOk(agreeStorage("v1"));
    await expectReject(agreeAi("v0"), 400, "invalid_input");
    await expectOk(agreeAi("v1"));
    expect(await bodyConsentOfMe()).toEqual({
      storage: { status: "agreed", version: "v1" },
      ai: { status: "agreed", version: "v1" },
    });
  });

  it("② 거두기는 AI가 꺼졌어도 된다", async () => {
    await test.enableAi();
    await expectOk(agreeStorage("v1"));
    await expectOk(agreeAi("v1"));
    await deleteAiConsentRows(test.db, test.userId);
    await expectOk(withdrawAi());
    expect((await bodyConsentOfMe()).ai.status).toBe("none");
  });
});

describe("B3-40 4번: ② 거두기 → 그 뒤의 대화 요청에 저장된 몸 정보가 없고, 몸 정보·몸무게 기록은 그대로 (가짜 AI가 받은 요청)", () => {
  it("①·② 있음 → 몸 정보가 간다 → ② 거둠 → 가지 않는다 → 다시 ② → 간다", async () => {
    await test.enableAi();
    await expectOk(agreeStorage("v1"));
    await expectOk(agreeAi("v1"));
    await insertBodyInfo(test.db, test.userId);

    const before = await askAndCapture();
    // 검사가 헛돌지 않음: 동의가 모두 있으면 몸 정보가 실제로 들어 있다
    expect(before).toContain("몸 정보 (사용자가 AI로 보내는 데 동의함)");
    expect(before).toContain("175.3 cm");
    expect(before).toContain("75.4 kg");
    expect(before).toContain("74.8 kg");
    expect(before).toContain("골격근량 33.2 kg");

    await expectOk(withdrawAi());
    const after = await askAndCapture();
    expect(after).not.toContain("몸 정보");
    for (const value of ["175.3", "75.4", "74.8", "33.2", "1991"]) {
      expect(after).not.toContain(value);
    }
    expect(await countBodyRows(test.db, test.userId)).toEqual({
      profiles: 1,
      weights: 2,
    });

    await expectOk(agreeAi("v1"));
    expect(await askAndCapture()).toContain("75.4 kg");
  });

  it("① 거둠 → 몸 정보도 지워져 가지 않는다", async () => {
    await test.enableAi();
    await expectOk(agreeStorage("v1"));
    await expectOk(agreeAi("v1"));
    await insertBodyInfo(test.db, test.userId);
    await expectOk(withdrawStorage());
    expect(await askAndCapture()).not.toContain("몸 정보");
    expect(await countBodyRows(test.db, test.userId)).toEqual({
      profiles: 0,
      weights: 0,
    });
  });

  it("②의 문구 버전이 바뀌면(다시 동의 전) 가지 않는다 (6번)", async () => {
    await test.enableAi();
    await expectOk(agreeStorage("v1"));
    await expectOk(agreeAi("v1"));
    await insertBodyInfo(test.db, test.userId);
    versions.ai.splice(0, versions.ai.length, "v2");
    expect(await askAndCapture()).not.toContain("몸 정보");
    expect((await bodyConsentOfMe()).ai.status).toBe("outdated");
  });

  it("①·② 있어도 건강 앱 출처 값(지금 몸무게·체지방률·키)은 가지 않는다 (공통 사실 4, api-v3 8.8)", async () => {
    await test.enableAi();
    await expectOk(agreeStorage("v1"));
    await expectOk(agreeAi("v1"));
    await insertBodyInfo(test.db, test.userId, {
      heightSource: "health",
      latest: "health",
    });
    const sent = await askAndCapture();
    // 직접 넣은 값은 간다 (검사가 헛돌지 않음)
    expect(sent).toContain("75.4 kg");
    expect(sent).toContain("지금 몸무게: 건강 앱 값이라 보낼 수 없음");
    expect(sent).toContain("키: 건강 앱 값이라 보낼 수 없음");
    for (const value of ["73.6", "21.7", "175.3"]) {
      expect(sent).not.toContain(value);
    }
  });
});

describe("B3-40 5번: ① 거두기 → 몸 정보·몸무게 기록을 지우고 ②도 거둔다 (주소)", () => {
  it("DELETE → 0줄, ①·② none, 다시 동의하면 빈 상태", async () => {
    await test.enableAi();
    await expectOk(agreeStorage("v1"));
    await expectOk(agreeAi("v1"));
    await insertBodyInfo(test.db, test.userId);
    await expectOk(withdrawStorage());
    expect(await countBodyRows(test.db, test.userId)).toEqual({
      profiles: 0,
      weights: 0,
    });
    expect(await bodyConsentOfMe()).toEqual({
      storage: { status: "none", version: "v1" },
      ai: { status: "none", version: "v1" },
    });
    await expectOk(agreeStorage("v1"));
    expect(await countBodyRows(test.db, test.userId)).toEqual({
      profiles: 0,
      weights: 0,
    });
  });
});

describe("B3-40 8번: Y의 세션으로는 X의 동의를 바꿀 수 없다 (두 사용자 섞임)", () => {
  it("Y가 ①·②를 거두고 동의해도 X의 동의·몸 정보는 그대로", async () => {
    await test.enableAi();
    await expectOk(agreeStorage("v1"));
    await expectOk(agreeAi("v1"));
    await insertBodyInfo(test.db, test.userId);
    const y = await test.signUpApprovedUser("body-y@example.com");
    const xConsents = await readConsentRows(test.db, test.userId);

    await expectOk(withdrawAi(y));
    await expectOk(withdrawStorage(y));
    await expectOk(agreeStorage("v1", y));
    await expectReject(agreeAi("v1", y), 403, "ai_disabled");

    expect(await readConsentRows(test.db, test.userId)).toEqual(xConsents);
    expect(await countBodyRows(test.db, test.userId)).toEqual({
      profiles: 1,
      weights: 2,
    });
    expect(await bodyConsentOfMe()).toEqual({
      storage: { status: "agreed", version: "v1" },
      ai: { status: "agreed", version: "v1" },
    });
    expect(await bodyConsentOfMe(y)).toEqual({
      storage: { status: "agreed", version: "v1" },
      ai: { status: "none", version: "v1" },
    });
  });

  it("세션 없음 → 401, 승인 대기 → 403 pending_approval", async () => {
    await expectReject(
      storageRoute.POST(
        jsonRequest(
          "POST",
          "/api/me/body-storage-consent",
          { version: "v1" },
          { cookie: "" },
        ),
      ),
      401,
      "unauthenticated",
    );
    const z = await test.signUpApplicant("body-z@example.com");
    await expectReject(agreeStorage("v1", z), 403, "pending_approval");
    await expectReject(withdrawAi(z), 403, "pending_approval");
  });
});
