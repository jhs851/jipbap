import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  makeAdmin,
  readConsentRows,
} from "../../../data/testing/account-rows.ts";
import { setUpRouteTestDatabase } from "../../../data/testing/route-test-database.ts";
import { AI_CONSENT_VERSION } from "../../../domain/ai-consent.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../_shared/testing/route-request.ts";

// B3-13 AI 켜기·끄기와 AI 잠금 걷어내기, B3-14 1~3번 동의 기록 (docs/api-v3.md 2장·3.2, 설계 1.7의 6번·7.1).
// test.userId(일반 사용자)가 AI 주소를 부르고, 관리자 계정 하나가 기능 주소로 AI를 켜고 끈다. AI 호출은 가짜다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const askModel = vi.hoisted(() => vi.fn());
vi.mock("../../../data/ai/assistant-model.ts", () => ({
  askClaudeAssistant: askModel,
}));

const proposalsRoute = await import("./proposals/route.ts");
const featuresRoute = await import("../admin/users/[userId]/features/route.ts");
const consentRoute = await import("../me/ai-consent/route.ts");
const meRoute = await import("../me/route.ts");
const settingsRoute = await import("../settings/route.ts");
const regenerateRoute = await import(
  "../weeks/[weekStart]/plan/regenerate/route.ts"
);

const TODAY = "2026-12-06";
const NEXT_WEEK = "2026-12-07";
const test = setUpRouteTestDatabase({ today: TODAY });

/** 대화 입력에 대한 가짜 AI 답: 할 일 없이 바로 답한다 (AI 호출 1번). */
const ANSWER = {
  stopReason: "tool_use",
  content: [
    {
      type: "tool_use",
      id: "tool-answer",
      name: "answer_question",
      input: { text: "네" },
    },
  ],
  toolUses: [
    { id: "tool-answer", name: "answer_question", input: { text: "네" } },
  ],
};

let adminCookie = "";

beforeEach(async () => {
  askModel.mockReset();
  askModel.mockResolvedValue(ANSWER);
  const admin = await test.signUpApprovedUser("admin@example.com");
  await makeAdmin(test.db, admin.userId);
  adminCookie = admin.cookie;
});

function ask() {
  return proposalsRoute.POST(
    jsonRequest("POST", "/api/assistant/proposals", {
      text: "목요일 저녁 뭐야?",
      viewedWeek: NEXT_WEEK,
      selectedDay: null,
    }),
  );
}

function setAi(aiEnabled: boolean) {
  return featuresRoute.PUT(
    jsonRequest(
      "PUT",
      `/api/admin/users/${test.userId}/features`,
      { aiEnabled },
      { cookie: adminCookie },
    ),
    routeParams({ userId: test.userId }),
  );
}

function agree(version: unknown) {
  return consentRoute.POST(
    jsonRequest("POST", "/api/me/ai-consent", { version }),
  );
}

function withdraw() {
  return consentRoute.DELETE(apiRequest("DELETE", "/api/me/ai-consent"));
}

async function aiConsentOfMe() {
  const body = await (await meRoute.GET(apiRequest("GET", "/api/me"))).json();
  return { aiEnabled: body.me.aiEnabled, aiConsent: body.me.aiConsent };
}

describe("B3-13 1번: 심바가 켜고, 사용자가 동의하면 AI가 되고, 끄면 다음 요청부터 ai_disabled", () => {
  it("켜기 → 동의 → 된다 → 끄기 → 403 ai_disabled이고 AI는 불리지 않는다", async () => {
    expect((await setAi(true)).status).toBe(200);
    expect((await agree(AI_CONSENT_VERSION)).status).toBe(200);

    const allowed = await ask();
    expect(allowed.status).toBe(200);
    expect((await allowed.json()).ok).toBe(true);
    expect(askModel).toHaveBeenCalledTimes(1);

    await setAi(false);
    const refused = await ask();
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({ ok: false, reason: "ai_disabled" });
    expect(askModel).toHaveBeenCalledTimes(1);
  });

  it("AI 잠금 코드·잠금 풀기 값 없이 AI가 켜지고 동의한 사용자는 AI를 쓴다 (5번)", async () => {
    await test.enableAi();
    const response = await ask();
    expect(response.status).toBe(200);
    expect(askModel).toHaveBeenCalledTimes(1);
  });
});

describe("B3-13 2번: AI가 켜졌지만 동의 전이면 ai_consent_required", () => {
  it("403 ai_consent_required이고 AI는 불리지 않는다", async () => {
    await setAi(true);
    const response = await ask();
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "ai_consent_required",
    });
    expect(askModel).not.toHaveBeenCalled();
  });

  it("AI가 꺼졌으면 동의가 있어도 ai_disabled가 먼저다 (설계 1.7 순서)", async () => {
    await agree(AI_CONSENT_VERSION);
    const response = await ask();
    expect((await response.json()).reason).toBe("ai_disabled");
  });
});

describe("B3-13 4번: AI가 꺼진 사용자도 AI를 쓰지 않는 API는 그대로다", () => {
  it("설정 읽기, 새로 짜기가 200", async () => {
    expect(
      (await settingsRoute.GET(apiRequest("GET", "/api/settings"))).status,
    ).toBe(200);
    const regenerated = await regenerateRoute.POST(
      jsonRequest("POST", `/api/weeks/${NEXT_WEEK}/plan/regenerate`, {}),
      routeParams({ weekStart: NEXT_WEEK }),
    );
    expect(regenerated.status).toBe(200);
    expect((await regenerated.json()).ok).toBe(true);
    expect(askModel).not.toHaveBeenCalled();
  });
});

describe("B3-14 1~3번: 동의 기록", () => {
  it("동의하면 누가·언제·어느 버전이 남고, 내 상태의 aiConsent.required가 false가 된다", async () => {
    expect(await aiConsentOfMe()).toEqual({
      aiEnabled: false,
      // agreedVersion: 묶음 바 B3-71 (api-v3 15.2)
      aiConsent: {
        required: true,
        version: AI_CONSENT_VERSION,
        agreedVersion: null,
      },
    });
    const response = await agree(AI_CONSENT_VERSION);
    expect(await response.json()).toEqual({ ok: true });
    // 두 번 눌러도 한 줄
    await agree(AI_CONSENT_VERSION);
    const rows = await readConsentRows(test.db, test.userId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      userId: test.userId,
      kind: "ai",
      version: AI_CONSENT_VERSION,
      withdrawnAt: null,
    });
    expect(rows[0]?.agreedAt).toBeInstanceOf(Date);
    expect((await aiConsentOfMe()).aiConsent.required).toBe(false);
  });

  it("받는 버전이 아니면 400 invalid_input이고 남지 않는다", async () => {
    for (const version of ["1999-01-01", "", null, 20261201]) {
      const response = await agree(version);
      expect(response.status, String(version)).toBe(400);
      expect((await response.json()).reason).toBe("invalid_input");
    }
    expect(await readConsentRows(test.db, test.userId)).toEqual([]);
  });

  it("동의를 거두면 다음 AI 요청부터 ai_consent_required이고, 다시 동의할 수 있다 (이력은 남는다)", async () => {
    await test.enableAi();
    expect((await ask()).status).toBe(200);

    expect(await (await withdraw()).json()).toEqual({ ok: true });
    const refused = await ask();
    expect((await refused.json()).reason).toBe("ai_consent_required");
    expect((await aiConsentOfMe()).aiConsent.required).toBe(true);

    await agree(AI_CONSENT_VERSION);
    expect((await ask()).status).toBe(200);
    const rows = await readConsentRows(test.db, test.userId);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.withdrawnAt).toBeInstanceOf(Date);
    expect(rows[1]?.withdrawnAt).toBeNull();
  });

  it("문구 버전이 바뀌면(옛 버전이 받는 목록에서 빠짐) 옛 버전 동의자는 다시 동의해야 한다", async () => {
    await setAi(true);
    // 받는 목록에 없는 옛 버전의 동의 (목록에서 빠진 것과 같다)
    await test.db.execute(
      `insert into consent_records (user_id, kind, version) values ('${test.userId}', 'ai', '2000-01-01')`,
    );
    expect((await aiConsentOfMe()).aiConsent.required).toBe(true);
    expect((await (await ask()).json()).reason).toBe("ai_consent_required");
  });

  it("심바가 AI를 껐다 다시 켜도 같은 버전의 동의는 남는다", async () => {
    await setAi(true);
    await agree(AI_CONSENT_VERSION);
    await setAi(false);
    await setAi(true);
    expect(await aiConsentOfMe()).toEqual({
      aiEnabled: true,
      aiConsent: {
        required: false,
        version: AI_CONSENT_VERSION,
        agreedVersion: AI_CONSENT_VERSION,
      },
    });
    expect((await ask()).status).toBe(200);
  });

  it("신청자·세션 없음은 동의 주소를 쓸 수 없다", async () => {
    const applicant = await test.signUpApplicant("waiting@example.com");
    const pending = await consentRoute.POST(
      jsonRequest(
        "POST",
        "/api/me/ai-consent",
        { version: AI_CONSENT_VERSION },
        { cookie: applicant.cookie },
      ),
    );
    expect(pending.status).toBe(403);
    const none = await consentRoute.POST(
      jsonRequest(
        "POST",
        "/api/me/ai-consent",
        { version: AI_CONSENT_VERSION },
        { cookie: "" },
      ),
    );
    expect(none.status).toBe(401);
    expect(await readConsentRows(test.db, applicant.userId)).toEqual([]);
  });
});
