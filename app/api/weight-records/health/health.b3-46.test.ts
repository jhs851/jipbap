import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  countBodyRows,
  deleteAiConsentRows,
  deleteWeightRow,
} from "../../../../data/testing/body-rows.ts";
import {
  type RouteTestUser,
  setUpRouteTestDatabase,
} from "../../../../data/testing/route-test-database.ts";
import { sentToAi } from "../../../../data/testing/sent-to-ai.ts";
import { BODY_INFO_FEATURE } from "../../../../domain/assistant-body-action.ts";
import { CONVERSATION_FEATURE } from "../../../../domain/conversation.ts";
import { addDays } from "../../../../domain/date.ts";
import {
  apiRequest,
  jsonRequest,
} from "../../_shared/testing/route-request.ts";

/*
 * B3-46 건강 앱 값 받기 주소 (docs/api-v3.md 8.5·8.6·8.15): 응답 모양, ① 없음 403, 본문 모양·크기, 두 사용자 섞임(8번),
 * 이 주소로 받은 건강 앱 값과 건강 앱 키가 AI 요청에 가지 않음(7번, 가짜 AI가 받은 요청을 sentToAi로 봄). 실제 Claude는 부르지 않는다.
 * 저장 규칙(직접이 이김, 반올림, 400줄, 복원)의 자세한 경계는 data/health-records.b3-46.test.ts.
 */

vi.mock(
  "../../../../db/client.ts",
  async () =>
    (await import("../../../../data/testing/app-db-mock.ts")).appDbMock,
);

vi.mock("../../../../domain/body-consent-versions.ts", () => ({
  BODY_STORAGE_CONSENT_VERSIONS: ["v1"],
  BODY_AI_CONSENT_VERSIONS: ["v1"],
  BODY_CONSENT_E2E_VERSION: "e2e-test",
  BODY_STORAGE_CONSENT_VERSION: "v1",
  BODY_AI_CONSENT_VERSION: "v1",
}));

const askModel = vi.hoisted(() => vi.fn());
vi.mock("../../../../data/ai/assistant-model.ts", () => ({
  askClaudeAssistant: askModel,
}));

const healthRoute = await import("./route.ts");
const listRoute = await import("../route.ts");
const storageRoute = await import("../../me/body-storage-consent/route.ts");
const bodyAiRoute = await import("../../me/body-ai-consent/route.ts");
const profileRoute = await import("../../body-profile/route.ts");
const recommendationRoute = await import(
  "../../body-profile/recommendation/route.ts"
);
const { POST: proposeRoute } = await import(
  "../../assistant/proposals/route.ts"
);

const TODAY = "2026-12-07";
const test = setUpRouteTestDatabase({ today: TODAY });

const as = (user?: RouteTestUser): Record<string, string> =>
  user === undefined ? {} : { cookie: user.cookie };

const agree = (user?: RouteTestUser) =>
  storageRoute.POST(
    jsonRequest(
      "POST",
      "/api/me/body-storage-consent",
      { version: "v1" },
      as(user),
    ),
  );
const sendHealth = (body: unknown, user?: RouteTestUser) =>
  healthRoute.POST(
    jsonRequest("POST", "/api/weight-records/health", body, as(user)),
  );
const listRecords = async (user?: RouteTestUser) =>
  (
    await (
      await listRoute.GET(apiRequest("GET", "/api/weight-records", as(user)))
    ).json()
  ).view;

async function expectStatus(
  response: Promise<Response>,
  status: number,
  body: unknown,
) {
  const result = await response;
  expect(result.status).toBe(status);
  expect(await result.json()).toEqual(body);
}

/** 본문 글자를 그대로 보낸다 (크기·모양 검사용). */
function rawRequest(text: string, contentType = "application/json") {
  return healthRoute.POST(
    new Request("http://localhost:3000/api/weight-records/health", {
      method: "POST",
      headers: { "Content-Type": contentType },
      body: text,
    }),
  );
}

const ROWS = [
  { date: "2026-12-05", weightKg: 73.4, bodyFatPct: 21.7 },
  { date: "2026-12-06", weightKg: 25 },
  { date: "2026-12-07", weightKg: 73.64 },
];

let other: RouteTestUser;

beforeEach(async () => {
  askModel.mockReset();
  other = await test.signUpApprovedUser("health-other@example.com");
});

describe("B3-46 1·3번: 응답 모양과 목록", () => {
  it("① 동의 → 보냄 → { saved, unchanged, skipped }, 목록에 출처 건강 앱 (73.64 → 73.6)", async () => {
    await expectStatus(agree(), 200, { ok: true });
    await expectStatus(sendHealth({ rows: ROWS }), 200, {
      ok: true,
      saved: 2,
      unchanged: 0,
      skipped: 1,
    });
    expect(await listRecords()).toEqual([
      {
        date: "2026-12-07",
        weightKg: 73.6,
        skeletalMuscleKg: null,
        bodyFatPct: null,
        source: "health",
      },
      {
        date: "2026-12-05",
        weightKg: 73.4,
        skeletalMuscleKg: null,
        bodyFatPct: 21.7,
        source: "health",
      },
    ]);
    await expectStatus(sendHealth({ rows: ROWS }), 200, {
      ok: true,
      saved: 0,
      unchanged: 2,
      skipped: 1,
    });
    expect(await countBodyRows(test.db, test.userId)).toEqual({
      profiles: 0,
      weights: 2,
    });
  });

  it("AI가 꺼진 사람도 받는다 (319행)", async () => {
    await agree();
    await expectStatus(
      sendHealth({ rows: [{ date: TODAY, weightKg: 70 }] }),
      200,
      { ok: true, saved: 1, unchanged: 0, skipped: 0 },
    );
  });
});

describe("B3-46 4번: 400줄 (본문 16 KB를 넘어도 64 KB까지), 401줄 too_many_rows", () => {
  const days = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
      date: addDays(TODAY, -index),
      weightKg: 100.5,
      bodyFatPct: 25.5,
    }));

  it("400줄 본문은 16 KB를 넘지만 저장된다", async () => {
    await agree();
    const text = JSON.stringify({ rows: days(400) });
    expect(text.length).toBeGreaterThan(16 * 1024);
    await expectStatus(rawRequestWithSession(text), 200, {
      ok: true,
      saved: 400,
      unchanged: 0,
      skipped: 0,
    });
  });

  it("401줄 → 200 too_many_rows, 0줄", async () => {
    await agree();
    await expectStatus(sendHealth({ rows: days(401) }), 200, {
      ok: false,
      reason: "too_many_rows",
    });
    expect(await countBodyRows(test.db, test.userId)).toEqual({
      profiles: 0,
      weights: 0,
    });
  });

  it("64 KB를 넘는 본문 → 413 payload_too_large", async () => {
    await agree();
    const text = JSON.stringify({ rows: [], pad: "x".repeat(64 * 1024) });
    await expectStatus(rawRequestWithSession(text), 413, {
      ok: false,
      reason: "payload_too_large",
    });
  });
});

/** 세션 쿠키를 실은 날 본문 요청 (jsonRequest는 본문을 JSON으로 다시 만들므로 크기를 정확히 재려고 따로 둔다). */
function rawRequestWithSession(text: string) {
  const request = jsonRequest("POST", "/api/weight-records/health", {});
  return healthRoute.POST(
    new Request(request.url, {
      method: "POST",
      headers: request.headers,
      body: text,
    }),
  );
}

describe("본문 모양 (api-v2 2.3)", () => {
  it("rows가 배열이 아니면 400 invalid_input, JSON이 아니면 415·400", async () => {
    await agree();
    for (const body of [{}, { rows: null }, { rows: { date: TODAY } }]) {
      await expectStatus(sendHealth(body), 400, {
        ok: false,
        reason: "invalid_input",
      });
    }
    const textPlain = jsonRequest("POST", "/api/weight-records/health", {});
    await expectStatus(
      healthRoute.POST(
        new Request(textPlain.url, {
          method: "POST",
          headers: {
            ...Object.fromEntries(textPlain.headers),
            "content-type": "text/plain",
          },
          body: "{}",
        }),
      ),
      415,
      { ok: false, reason: "unsupported_media_type" },
    );
  });

  it("세션 없음 → 401", async () => {
    const response = await rawRequest(JSON.stringify({ rows: [] }));
    expect(response.status).toBe(401);
  });
});

describe("B3-46 6번: ① 없음이면 403 body_consent_required이고 아무것도 저장하지 않는다", () => {
  it("① 없음 → 403 (400줄이 넘어도 ① 거절이 먼저)", async () => {
    await expectStatus(sendHealth({ rows: ROWS }), 403, {
      ok: false,
      reason: "body_consent_required",
    });
    await expectStatus(
      sendHealth({
        rows: Array.from({ length: 401 }, () => ({
          date: TODAY,
          weightKg: 70,
        })),
      }),
      403,
      { ok: false, reason: "body_consent_required" },
    );
    expect(await countBodyRows(test.db, test.userId)).toEqual({
      profiles: 0,
      weights: 0,
    });
  });
});

describe("B3-46 8번: Y의 세션으로는 X에 건강 앱 값을 넣을 수 없다 (두 사용자 섞임)", () => {
  it("Y(① 없음)는 403, Y(① 있음)가 같은 날짜로 보내도 Y의 줄만 생기고 X의 줄은 그대로다", async () => {
    await agree();
    await sendHealth({ rows: [{ date: "2026-12-06", weightKg: 73.1 }] });
    const xBefore = await listRecords();

    await expectStatus(
      sendHealth({ rows: [{ date: "2026-12-06", weightKg: 99.8 }] }, other),
      403,
      { ok: false, reason: "body_consent_required" },
    );
    await agree(other);
    await expectStatus(
      sendHealth(
        { rows: [{ date: "2026-12-06", weightKg: 99.8, bodyFatPct: 30 }] },
        other,
      ),
      200,
      { ok: true, saved: 1, unchanged: 0, skipped: 0 },
    );
    expect(await listRecords()).toEqual(xBefore);
    expect(await listRecords(other)).toEqual([
      {
        date: "2026-12-06",
        weightKg: 99.8,
        skeletalMuscleKg: null,
        bodyFatPct: 30,
        source: "health",
      },
    ]);
    expect(JSON.stringify(await listRecords(other))).not.toContain("73.1");
  });
});

// ── 7번 ─────────────────────────────────────────────────────────────────

const DONE = { stopReason: "end_turn", content: [], toolUses: [] };

/** 대화 첫 문장 한 번. calls는 AI 호출마다 돌려줄 도구(빈 배열이면 도구 없이 끝냄). 받은 요청과 응답 본문을 돌려준다. */
async function askOnce(
  text: string,
  calls: readonly (readonly { name: string; input: unknown }[])[] = [],
): Promise<{ sent: string; body: Record<string, unknown> }> {
  let count = 0;
  askModel.mockReset();
  askModel.mockImplementation(async () => {
    const uses = (calls[count] ?? []).map((call, index) => ({
      id: `tool-${count}-${index}`,
      name: call.name,
      input: call.input,
    }));
    count += 1;
    return uses.length === 0
      ? DONE
      : {
          stopReason: "tool_use",
          content: uses.map((use) => ({ type: "tool_use" as const, ...use })),
          toolUses: uses,
        };
  });
  const response = await proposeRoute(
    jsonRequest("POST", "/api/assistant/proposals", {
      text,
      viewedWeek: TODAY,
      selectedDay: null,
      features: [CONVERSATION_FEATURE, BODY_INFO_FEATURE],
    }),
  );
  expect(response.status).toBe(200);
  expect(askModel).toHaveBeenCalled();
  return {
    sent: sentToAi(askModel.mock.calls.map(([request]) => request)),
    body: await response.json(),
  };
}

describe("B3-46 7번 (323·331행): 이 주소로 받은 건강 앱 값과 건강 앱 키는 AI 요청에 가지 않는다 (B3-44 5번을 출처 표시로 지킴)", () => {
  /** ①·②, AI 켜짐·동의. 몸 정보는 계산 예 가(키는 건강 앱에서 채운 그대로 175.0 → 출처 건강 앱)이고 오늘 직접 75.0. */
  async function prepare(heightSource: "health" | "manual") {
    await test.enableAi();
    await agree();
    await expectStatus(
      bodyAiRoute.POST(
        jsonRequest("POST", "/api/me/body-ai-consent", { version: "v1" }),
      ),
      200,
      { ok: true },
    );
    await expectStatus(
      profileRoute.PUT(
        jsonRequest("PUT", "/api/body-profile", {
          birthYear: 1991,
          sex: "male",
          heightCm: 175,
          heightSource,
          weightKg: 75,
          activity: "sedentary",
          strengthTraining: true,
          goalKind: "lose",
          goalAmountKg: 5,
          goalWeeks: 13,
        }),
      ),
      200,
      { ok: true },
    );
  }

  it("문맥: 건강 앱 몸무게·체지방률·키가 없고 직접 몸무게(75.0)는 있다", async () => {
    await prepare("health");
    // 어제·그제 건강 앱 값 (오늘은 직접 줄이라 바뀌지 않는다)
    await expectStatus(
      sendHealth({
        rows: [
          { date: "2026-12-05", weightKg: 76.3, bodyFatPct: 24.6 },
          { date: "2026-12-06", weightKg: 75.9, bodyFatPct: 24.4 },
        ],
      }),
      200,
      { ok: true, saved: 2, unchanged: 0, skipped: 0 },
    );
    const { sent } = await askOnce("목요일 저녁 뭐야?");
    expect(sent).toContain("몸 정보 (사용자가 AI로 보내는 데 동의함)");
    expect(sent).toContain("75.0 kg");
    expect(sent).toContain("키: 건강 앱 값이라 보낼 수 없음");
    for (const value of ["76.3", "75.9", "24.6", "24.4", "175.0"]) {
      expect(sent).not.toContain(value);
    }
  });

  it("지금 몸무게가 이 주소로 받은 건강 앱 값이면: 다시 계산 숫자는 줄에만, AI에는 numbersShownToUserOnly만", async () => {
    await prepare("manual");
    // 오늘 직접 줄을 지우고 오늘 건강 앱 값을 받는다 → 지금 몸무게가 건강 앱
    await deleteTodayManual();
    await expectStatus(
      sendHealth({ rows: [{ date: TODAY, weightKg: 73.6, bodyFatPct: 21.7 }] }),
      200,
      { ok: true, saved: 1, unchanged: 0, skipped: 0 },
    );
    const official = await (
      await recommendationRoute.GET(
        apiRequest("GET", "/api/body-profile/recommendation"),
      )
    ).json();
    expect(official.view.currentWeight).toEqual({
      date: TODAY,
      weightKg: 73.6,
      source: "health",
    });
    const { sent, body } = await askOnce("기준 다시 계산해 줘", [
      [{ name: "propose_recalculate_daily_standard", input: {} }],
    ]);
    const proposal = body.proposal as {
      lines: { preview: { action: unknown; outcome: unknown } }[];
    };
    expect(proposal.lines[0]?.preview.action).toEqual({
      type: "apply_daily_standard",
      kcal: official.view.kcal,
      proteinG: official.view.proteinG,
    });
    expect(proposal.lines[0]?.preview.outcome).toMatchObject({
      standard: { numbersShownToUserOnly: true },
    });
    expect(sent).toContain("지금 몸무게: 건강 앱 값이라 보낼 수 없음");
    expect(sent).toContain("numbersShownToUserOnly");
    for (const value of [
      "73.6",
      "21.7",
      String(official.view.kcal),
      String(official.view.proteinG),
    ]) {
      expect(sent).not.toContain(value);
    }
  });

  it("같은 경우 직접 키·직접 몸무게면 그 값이 들어 있다 (검사가 헛돌지 않음)", async () => {
    await prepare("manual");
    const { sent } = await askOnce("목요일 저녁 뭐야?");
    expect(sent).toContain("키: 175.0 cm");
    expect(sent).toContain("75.0 kg");
  });

  it("AI 동의가 없으면(대화 주소 403) 건강 앱 받기는 그대로 된다 — AI와 상관없다", async () => {
    await prepare("manual");
    await deleteAiConsentRows(test.db, test.userId);
    await expectStatus(
      sendHealth({ rows: [{ date: "2026-12-06", weightKg: 75.9 }] }),
      200,
      { ok: true, saved: 1, unchanged: 0, skipped: 0 },
    );
  });
});

describe("B3-65: 지우기 주소로 지운 날 (응답 모양은 빌드 8 그대로)", () => {
  it("오늘 건강 앱 줄을 지운 뒤 오늘의 건강 앱 값은 다시 생기지 않고 unchanged로 센다", async () => {
    await agree();
    await expectStatus(
      sendHealth({ rows: [{ date: TODAY, weightKg: 73.6 }] }),
      200,
      { ok: true, saved: 1, unchanged: 0, skipped: 0 },
    );
    const recordRoute = await import("../[date]/route.ts");
    const response = await recordRoute.DELETE(
      apiRequest("DELETE", `/api/weight-records/${TODAY}`),
      { params: Promise.resolve({ date: TODAY }) },
    );
    expect(response.status).toBe(200);
    await expectStatus(
      sendHealth({
        rows: [
          { date: TODAY, weightKg: 73.6, bodyFatPct: 21.7 },
          { date: "2026-12-06", weightKg: 75.9 },
        ],
      }),
      200,
      { ok: true, saved: 1, unchanged: 1, skipped: 0 },
    );
    expect(
      (await listRecords()).map((row: { date: string }) => row.date),
    ).toEqual(["2026-12-06"]);
  });
});

/**
 * 오늘 직접 줄을 표에서 바로 없앤다 (준비용). 지우기 주소로 지우면 B3-65부터 그 날이 지운 날이 되어
 * 오늘의 건강 앱 값을 받지 않는다(아래 B3-65 묶음). 여기서는 "지금 몸무게가 건강 앱 값"인 상태만 만든다.
 */
async function deleteTodayManual() {
  await deleteWeightRow(test.db, test.userId, TODAY);
}
