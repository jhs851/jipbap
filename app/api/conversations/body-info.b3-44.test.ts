import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  countBodyRows,
  deleteAiConsentRows,
  insertBodyInfo,
  insertBodyProfileRow,
  insertWeightRows,
} from "../../../data/testing/body-rows.ts";
import { setUpRouteTestDatabase } from "../../../data/testing/route-test-database.ts";
import { sentToAi } from "../../../data/testing/sent-to-ai.ts";
import { BODY_INFO_FEATURE } from "../../../domain/assistant-body-action.ts";
import { BODY_RECOMMENDATION_DISCLAIMER } from "../../../domain/body-recommendation.ts";
import { CONVERSATION_FEATURE } from "../../../domain/conversation.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../_shared/testing/route-request.ts";

/*
 * B3-44 대화 입구: 몸 정보 도구 (서버, 가짜 AI). docs/api-v3.md 8.14, tickets-v3 묶음 나 B3-44 1~9번.
 * 실제 route.ts(첫 문장, 이어 말하기, 적용, 몸 정보·몸무게·추천·설정 읽기)를 부르고 DB만 메모리 DB로 바꾼다. 실제 Claude는 부르지 않는다.
 * 숫자는 묶음 나 머리의 "계산 예"(오늘 2026-12-07)와 같다. "가짜 AI가 받은 내용"은 sentToAi(api-v3 8.8)로 본다.
 */

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const askModel = vi.hoisted(() => vi.fn());
vi.mock("../../../data/ai/assistant-model.ts", () => ({
  askClaudeAssistant: askModel,
}));

// ①·② 문구 버전 (B3-47 전에는 받는 목록이 비어 있어 바꿔 끼운다, B3-40·41·43 테스트와 같다)
vi.mock("../../../domain/body-consent-versions.ts", () => ({
  BODY_STORAGE_CONSENT_VERSIONS: ["v1"],
  BODY_AI_CONSENT_VERSIONS: ["v1"],
  BODY_CONSENT_E2E_VERSION: "e2e-test",
  BODY_STORAGE_CONSENT_VERSION: "v1",
  BODY_AI_CONSENT_VERSION: "v1",
}));

const { POST: proposeRoute } = await import("../assistant/proposals/route.ts");
const { POST: applyRoute } = await import(
  "../assistant/proposals/apply/route.ts"
);
const { POST: messageRoute } = await import(
  "./[conversationId]/messages/route.ts"
);
const { GET: readConversationRoute } = await import(
  "./[conversationId]/route.ts"
);
const storageRoute = await import("../me/body-storage-consent/route.ts");
const bodyAiRoute = await import("../me/body-ai-consent/route.ts");
const aiConsentRoute = await import("../me/ai-consent/route.ts");
const profileRoute = await import("../body-profile/route.ts");
const recommendationRoute = await import(
  "../body-profile/recommendation/route.ts"
);
const weightListRoute = await import("../weight-records/route.ts");
const weightRoute = await import("../weight-records/[date]/route.ts");
const settingsRoute = await import("../settings/route.ts");

const TODAY = "2026-12-07"; // 월요일 (계산 예의 날짜)
const FEATURES = [CONVERSATION_FEATURE, BODY_INFO_FEATURE];

const test = setUpRouteTestDatabase({ today: TODAY });

beforeEach(async () => {
  askModel.mockReset();
  sent.length = 0;
  await test.enableAi();
});

// ── 가짜 AI ─────────────────────────────────────────────────────────────

type Call = { name: string; input: Record<string, unknown> };

type SentRequest = {
  tools: { name: string }[];
  messages: { role: string; content: unknown }[];
};

/** 가짜 AI가 받은 요청들 (받은 순서). */
const sent: SentRequest[] = [];

/** AI 호출마다 차례로 돌려줄 도구들 (빈 배열이면 도구 없이 끝냄). 여러 요청에 걸쳐 이어진다. */
function replies(...calls: readonly (readonly Call[])[]) {
  let count = 0;
  askModel.mockImplementation(async (request: unknown) => {
    sent.push(structuredClone(request) as SentRequest);
    const uses = (calls[count] ?? []).map((call, index) => ({
      id: `tool-${count}-${index}`,
      name: call.name,
      input: call.input,
    }));
    count += 1;
    return {
      stopReason: uses.length === 0 ? "end_turn" : "tool_use",
      content: uses.map((use) => ({ type: "tool_use" as const, ...use })),
      toolUses: uses,
    };
  });
}

const ask = (question: string): Call => ({
  name: "ask_clarification",
  input: { question },
});
const answer = (text: string): Call => ({
  name: "answer_question",
  input: { text },
});
const recalc: Call = { name: "propose_recalculate_daily_standard", input: {} };
const recordWeight = (weightKg: number, date = TODAY): Call => ({
  name: "propose_record_weight",
  input: { date, weightKg, skeletalMuscleKg: null },
});

/** 몸 정보 저장 도구의 입력: 말하지 않은 칸은 null. */
function saveProfile(spoken: Record<string, unknown>): Call {
  return {
    name: "propose_save_body_profile",
    input: {
      birthYear: null,
      sex: null,
      heightCm: null,
      weightKg: null,
      skeletalMuscleKg: null,
      bmrKcal: null,
      bmrMeasuredOn: null,
      activity: null,
      strengthTraining: null,
      goalKind: null,
      goalAmountKg: null,
      goalWeeks: null,
      goalMonths: null,
      goalUntil: null,
      ...spoken,
    },
  };
}

/** n번째 AI 호출이 받은 마지막 도구 결과들 (앞 호출에서 부른 도구의 결과). */
function toolResultsIn(
  index: number,
): { tool_use_id: string; content: string }[] {
  const request = sent[index];
  if (request === undefined) throw new Error(`AI 호출 ${index}이 없다`);
  const last = request.messages.at(-1);
  return Array.isArray(last?.content)
    ? (last.content as { tool_use_id: string; content: string }[])
    : [];
}

// ── 요청 ────────────────────────────────────────────────────────────────

type Sent = { status: number; body: Record<string, unknown> };

async function send(response: Promise<Response>): Promise<Sent> {
  const done = await response;
  return { status: done.status, body: await done.json() };
}

const headers = { "X-E2E-Today": TODAY };

function first(text: string, features: string[] = FEATURES) {
  return send(
    proposeRoute(
      jsonRequest(
        "POST",
        "/api/assistant/proposals",
        { text, viewedWeek: TODAY, selectedDay: null, features },
        headers,
      ),
    ),
  );
}

function say(conversationId: number, text: string) {
  return send(
    messageRoute(
      jsonRequest(
        "POST",
        `/api/conversations/${conversationId}/messages`,
        { text, viewedWeek: TODAY, selectedDay: null, features: FEATURES },
        headers,
      ),
      routeParams({ conversationId: String(conversationId) }),
    ),
  );
}

type Line = {
  preview: {
    action: Record<string, unknown> & { type: string };
    outcome: Record<string, unknown>;
    basis: { before: string; after: string } | null;
    fields: { field: string; before: unknown; after: unknown }[] | null;
  };
};
type Note = { reason: string; screen: string | null; currentValues?: unknown };

function proposalOf(result: Sent): {
  lines: Line[];
  notes: Note[];
  answer: string | null;
} {
  const proposal = result.body.proposal as
    | { lines: Line[]; notes: Note[]; answer: string | null }
    | undefined;
  if (proposal === undefined) {
    throw new Error(`할 일 목록이 아니다: ${JSON.stringify(result.body)}`);
  }
  return proposal;
}

function apply(lines: readonly Line[], conversationId?: number) {
  return send(
    applyRoute(
      jsonRequest(
        "POST",
        "/api/assistant/proposals/apply",
        {
          lines: lines.map((line) => ({
            action: line.preview.action,
            basis: line.preview.basis,
          })),
          ...(conversationId === undefined ? {} : { conversationId }),
        },
        headers,
      ),
    ),
  );
}

async function agreeStorage() {
  const response = await storageRoute.POST(
    jsonRequest("POST", "/api/me/body-storage-consent", { version: "v1" }),
  );
  expect(await response.json()).toEqual({ ok: true });
}

async function agreeBodyAi() {
  const response = await bodyAiRoute.POST(
    jsonRequest("POST", "/api/me/body-ai-consent", { version: "v1" }),
  );
  expect(await response.json()).toEqual({ ok: true });
}

async function standard() {
  const { view } = await (
    await settingsRoute.GET(apiRequest("GET", "/api/settings"))
  ).json();
  return { kcal: view.dailyKcal, proteinG: view.dailyProteinG };
}

async function bodyProfile() {
  const { view } = await (
    await profileRoute.GET(apiRequest("GET", "/api/body-profile", headers))
  ).json();
  return view;
}

async function weights() {
  const { view } = await (
    await weightListRoute.GET(apiRequest("GET", "/api/weight-records"))
  ).json();
  return view;
}

async function recommendation() {
  return (
    await recommendationRoute.GET(
      apiRequest("GET", "/api/body-profile/recommendation", headers),
    )
  ).json();
}

/** ①·② 모두 (AI 켜짐·AI 동의는 beforeEach). */
async function agreeBoth() {
  await agreeStorage();
  await agreeBodyAi();
}

const SEED_STANDARD = { kcal: 1800, proteinG: 165 };

// ── 1번 ─────────────────────────────────────────────────────────────────

describe("B3-44 1번: 처음 말 → 모자란 칸 되묻기 → 몸 정보 저장 + 하루 기준 1,800 → 2,140·165 → 150", () => {
  const SPOKEN = {
    birthYear: 1991,
    sex: "male",
    heightCm: 175,
    weightKg: 75,
    goalKind: "lose",
    goalAmountKg: 5,
    goalMonths: 3,
  };

  it("모자란 칸(활동량·근력 운동)을 서버가 알려 AI가 되묻고, 이어 말한 뒤 두 줄이 온다. 확인 전에는 아무것도 저장되지 않는다", async () => {
    await agreeBoth();
    replies(
      [saveProfile(SPOKEN)],
      [ask("평소 활동량과 근력 운동을 하시는지 알려 주세요.")],
      [
        saveProfile({
          ...SPOKEN,
          activity: "sedentary",
          strengthTraining: true,
        }),
      ],
      [],
    );
    const started = await first(
      "175에 75킬로, 91년생 남자인데 3개월에 5킬로 빼고 싶어",
    );
    expect(started.status).toBe(200);
    expect(started.body.clarification).toEqual({
      question: "평소 활동량과 근력 운동을 하시는지 알려 주세요.",
    });
    // 첫 도구 결과: 모자란 칸이 칸 이름과 required로 (AI가 그 칸을 묻는다)
    expect(JSON.parse(toolResultsIn(1)[0]?.content ?? "{}")).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [
        { field: "activity", code: "required" },
        { field: "strengthTraining", code: "required" },
      ],
    });
    const { id } = started.body.conversation as { id: number };

    const reply = await say(id, "앉아서 일하고 근력 운동은 해");
    const { lines, notes } = proposalOf(reply);
    expect(notes).toEqual([]);
    expect(lines.map((line) => line.preview.action.type)).toEqual([
      "save_body_profile",
      "apply_daily_standard",
    ]);
    const [saveLine, standardLine] = lines as [Line, Line];
    // 3개월 → 13주 (서버가 바꿈), 목표는 오늘 75.0에서 70.0, 2027-03-08
    expect(saveLine.preview.action.input).toMatchObject({
      birthYear: 1991,
      sex: "male",
      heightCm: 175,
      heightSource: "manual",
      weightKg: 75,
      activity: "sedentary",
      strengthTraining: true,
      goalKind: "lose",
      goalAmountKg: 5,
      goalWeeks: 13,
    });
    expect(saveLine.preview.fields).toEqual(
      expect.arrayContaining([
        { field: "goalWeeks", before: null, after: 13 },
        { field: "goalTargetWeightKg", before: null, after: 70 },
        { field: "goalTargetDate", before: null, after: "2027-03-08" },
        { field: "weightKg", before: null, after: 75 },
      ]),
    );
    // 하루 기준: 서버 값 (계산 예 가)
    expect(standardLine.preview.action).toEqual({
      type: "apply_daily_standard",
      kcal: 2140,
      proteinG: 150,
    });
    expect(standardLine.preview.fields).toEqual([
      { field: "dailyKcal", before: 1800, after: 2140 },
      { field: "dailyProteinG", before: 165, after: 150 },
    ]);
    expect(standardLine.preview.outcome).toEqual({
      ok: true,
      standard: {
        bmrSource: "calculated",
        // 묶음 바 B3-66: 계산에 쓴 기초대사량 (몸 정보 화면 추천과 같은 값, 계산 예 가)
        bmrKcal: 1673.75,
        warnings: [],
        goalReached: false,
        remeasureBmr: false,
        disclaimer: BODY_RECOMMENDATION_DISCLAIMER,
        numbersShownToUserOnly: false,
      },
    });

    // 확인 전: 아무것도 저장되지 않았다
    expect(await countBodyRows(test.db, test.userId)).toEqual({
      profiles: 0,
      weights: 0,
    });
    expect(await standard()).toEqual(SEED_STANDARD);

    // 확인 뒤: 몸 정보·몸무게 기록(직접)·하루 기준
    const applied = await apply(lines, id);
    expect(applied.body).toEqual({ ok: true, applied: 2 });
    const view = await bodyProfile();
    expect(view.profile).toMatchObject({
      birthYear: 1991,
      goalWeeks: 13,
      goalSetOn: TODAY,
      goalTargetWeightKg: 70,
      goalTargetDate: "2027-03-08",
      heightSource: "manual",
    });
    expect(await weights()).toEqual([
      {
        date: TODAY,
        weightKg: 75,
        skeletalMuscleKg: null,
        bodyFatPct: null,
        source: "manual",
      },
    ]);
    expect(await standard()).toEqual({ kcal: 2140, proteinG: 150 });
  });

  it("기간을 '12주'·'내년 3월까지'로 말해도 서버가 주로 바꾼다 (12주, 2027-03-31까지 114일 → 16주)", async () => {
    await agreeBoth();
    const full = {
      ...SPOKEN,
      goalMonths: null,
      activity: "sedentary",
      strengthTraining: true,
    };
    replies([saveProfile({ ...full, goalWeeks: 12 })], []);
    const weeks = proposalOf(await first("12주에 5킬로 빼고 싶어"));
    expect(weeks.lines[0]?.preview.action.input).toMatchObject({
      goalWeeks: 12,
    });
    replies([saveProfile({ ...full, goalUntil: "2027-03-31" })], []);
    const until = proposalOf(await first("내년 3월까지 5킬로 빼고 싶어"));
    expect(until.lines[0]?.preview.action.input).toMatchObject({
      goalWeeks: 16,
    });
    expect(until.lines[0]?.preview.fields).toEqual(
      expect.arrayContaining([
        { field: "goalTargetDate", before: null, after: "2027-03-29" },
      ]),
    );
  });

  it("저장된 몸 정보가 있으면 말하지 않은 칸은 그 값으로 채우고, 건강 앱 키는 출처째 그대로 둔다(AI에게는 가지 않음)", async () => {
    await agreeBoth();
    await insertBodyProfileRow(test.db, test.userId, {
      heightCm: 178.4,
      heightSource: "health",
    });
    await insertWeightRows(test.db, test.userId, [
      { date: TODAY, weightKg: 75, source: "manual" },
    ]);
    replies([saveProfile({ weightKg: 76.2, goalKind: "maintain" })], []);
    const { lines } = proposalOf(
      await first("지금 76.2킬로인데 유지로 바꿔 줘"),
    );
    const [saveLine] = lines as [Line];
    expect(saveLine.preview.action.input).toMatchObject({
      birthYear: 1991,
      heightCm: 178.4,
      heightSource: "health",
      weightKg: 76.2,
      goalKind: "maintain",
    });
    const all = sentToAi(sent);
    expect(all).not.toContain("178.4");
    expect(all).toContain("키: 건강 앱 값이라 보낼 수 없음");
    // 도구 결과는 줄 종류만 (합친 본문 없이)
    expect(JSON.parse(toolResultsIn(1)[0]?.content ?? "{}")).toEqual({
      ok: true,
      action: { type: "save_body_profile" },
    });
    expect((await apply(lines)).body).toMatchObject({ ok: true });
    expect((await bodyProfile()).profile).toMatchObject({
      heightCm: 178.4,
      heightSource: "health",
      goalKind: "maintain",
    });
  });

  it("범위 밖·소수 둘째 자리는 사유로 오고 저장할 줄이 없다", async () => {
    await agreeBoth();
    replies(
      [
        saveProfile({
          ...SPOKEN,
          weightKg: 75.25,
          heightCm: 300,
          activity: "sedentary",
          strengthTraining: true,
        }),
      ],
      [],
    );
    const { lines, notes } = proposalOf(await first("300에 75.25킬로"));
    expect(lines).toEqual([]);
    expect(notes).toMatchObject([
      {
        reason: "invalid_input",
        actionType: "update_body_profile",
        fieldErrors: [
          { field: "weightKg", code: "too_precise" },
          { field: "heightCm", code: "out_of_range" },
        ],
      },
    ]);
  });
});

// ── 2번 ─────────────────────────────────────────────────────────────────

describe("B3-44 2번: '오늘 72.4킬로' → 몸무게 기록 줄, 확인 뒤 직접. 같은 날 건강 앱 값이 있어도 직접이 이긴다", () => {
  it("단위 없이 '72.4'만 말해도 같은 줄이고, 같은 날 건강 앱 줄(73.6·체지방률 21.7)이 직접 72.4로 바뀐다", async () => {
    await agreeBoth();
    await insertBodyInfo(test.db, test.userId, { latest: "health" });
    replies([recordWeight(72.4)], []);
    const result = await first("72.4");
    expect(result.body.conversation).toBeUndefined();
    const { lines } = proposalOf(result);
    expect(lines.map((line) => line.preview.action)).toEqual([
      {
        type: "record_weight",
        date: TODAY,
        weightKg: 72.4,
        skeletalMuscleKg: null,
      },
    ]);
    expect(lines[0]?.preview.fields).toEqual([
      { field: "weightKg", before: 73.6, after: 72.4 },
      { field: "bodyFatPct", before: 21.7, after: null },
      { field: "source", before: "health", after: "manual" },
    ]);
    // 건강 앱 값은 AI에게 가지 않았다 (문맥에도 도구 결과에도)
    const all = sentToAi(sent);
    expect(all).not.toContain("73.6");
    expect(all).not.toContain("21.7");
    expect(all).toContain("지금 몸무게: 건강 앱 값이라 보낼 수 없음");
    // 확인 전에는 그대로
    expect((await weights())[0]).toMatchObject({
      weightKg: 73.6,
      source: "health",
    });
    expect((await apply(lines)).body).toEqual({ ok: true, applied: 1 });
    expect((await weights())[0]).toEqual({
      date: TODAY,
      weightKg: 72.4,
      skeletalMuscleKg: null,
      bodyFatPct: null,
      source: "manual",
    });
  });

  it("골격근량을 말하지 않으면 그날 직접 줄의 골격근량을 그대로 둔다", async () => {
    await agreeBoth();
    await insertBodyInfo(test.db, test.userId); // 오늘 직접 74.8, 골격근량 33.2
    replies([recordWeight(74.1)], []);
    const { lines } = proposalOf(await first("오늘 74.1킬로"));
    expect(lines[0]?.preview.action).toEqual({
      type: "record_weight",
      date: TODAY,
      weightKg: 74.1,
      skeletalMuscleKg: 33.2,
    });
    expect((await apply(lines)).body).toMatchObject({ ok: true });
    expect((await weights())[0]).toMatchObject({
      weightKg: 74.1,
      skeletalMuscleKg: 33.2,
    });
  });

  it("미래 날짜는 사유(future_date)이고 줄이 없다", async () => {
    await agreeBoth();
    replies([recordWeight(72.4, "2026-12-08")], []);
    const { lines, notes } = proposalOf(await first("내일 72.4킬로"));
    expect(lines).toEqual([]);
    expect(notes).toMatchObject([
      {
        reason: "invalid_input",
        fieldErrors: [{ field: "date", code: "future_date" }],
      },
    ]);
  });
});

// ── 3번 ─────────────────────────────────────────────────────────────────

describe("B3-44 3번: '기준 다시 계산해 줘' → B3-43과 같은 숫자. 지금 몸무게가 오래됐으면 먼저 되묻는다", () => {
  it("저장된 몸 정보·지금 몸무게로 계산한 줄이 공식 추천(GET)과 같은 숫자다", async () => {
    await agreeBoth();
    await insertBodyInfo(test.db, test.userId); // 175.3 cm, 지금 74.8 직접
    const official = await recommendation();
    expect(official.ok).toBe(true);
    replies([recalc], []);
    const { lines } = proposalOf(await first("기준 다시 계산해 줘"));
    expect(lines.map((line) => line.preview.action)).toEqual([
      {
        type: "apply_daily_standard",
        kcal: official.view.kcal,
        proteinG: official.view.proteinG,
      },
    ]);
    // 직접 값으로 계산한 줄은 숫자를 AI에게 돌려준다(답에 써도 되게)
    expect(JSON.parse(toolResultsIn(1)[0]?.content ?? "{}")).toEqual({
      ok: true,
      action: {
        type: "apply_daily_standard",
        kcal: official.view.kcal,
        proteinG: official.view.proteinG,
        warnings: official.view.warnings,
        goalReached: false,
      },
    });
    expect((await apply(lines)).body).toEqual({ ok: true, applied: 1 });
    expect(await standard()).toEqual({
      kcal: official.view.kcal,
      proteinG: official.view.proteinG,
    });
  });

  it("계산 예 파 (2027-01-04, 지금 73.0) → 2,160·146", async () => {
    await agreeBoth();
    await insertBodyProfileRow(test.db, test.userId);
    await insertWeightRows(test.db, test.userId, [
      { date: "2027-01-04", weightKg: 73, source: "manual" },
    ]);
    replies([recalc], []);
    const result = await send(
      proposeRoute(
        jsonRequest(
          "POST",
          "/api/assistant/proposals",
          {
            text: "기준 다시 계산해 줘",
            viewedWeek: "2027-01-04",
            selectedDay: null,
            features: FEATURES,
          },
          { "X-E2E-Today": "2027-01-04" },
        ),
      ),
    );
    expect(proposalOf(result).lines[0]?.preview.action).toEqual({
      type: "apply_daily_standard",
      kcal: 2160,
      proteinG: 146,
    });
  });

  it("오래된 몸무게(15일 전)면 stale_weight → AI가 지금 몸무게를 묻고, 답(73킬로)을 받으면 몸무게 기록 + 그 몸무게로 계산한 줄", async () => {
    await agreeBoth();
    await insertBodyProfileRow(test.db, test.userId);
    await insertWeightRows(test.db, test.userId, [
      { date: "2026-11-22", weightKg: 75, source: "manual" },
    ]);
    replies(
      [recalc],
      [ask("지금 몸무게는요?")],
      // 하루 기준 도구를 먼저 불러도 같은 응답의 몸무게 기록 뒤에 계산한다
      [recalc, recordWeight(73)],
      [],
    );
    const started = await first("기준 다시 계산해 줘");
    expect(started.body.clarification).toEqual({
      question: "지금 몸무게는요?",
    });
    expect(JSON.parse(toolResultsIn(1)[0]?.content ?? "{}")).toEqual({
      ok: false,
      reason: "stale_weight",
    });
    const { id } = started.body.conversation as { id: number };
    const reply = await say(id, "73킬로");
    const { lines, notes } = proposalOf(reply);
    expect(notes).toEqual([]);
    expect(lines.map((line) => line.preview.action.type)).toEqual([
      "record_weight",
      "apply_daily_standard",
    ]);
    // 도구 결과는 부른 순서대로 (하루 기준 도구가 먼저)
    const results = toolResultsIn(3);
    expect(results.map((result) => result.tool_use_id)).toEqual([
      "tool-2-0",
      "tool-2-1",
    ]);
    expect(JSON.parse(results[0]?.content ?? "{}")).toMatchObject({
      ok: true,
      action: { type: "apply_daily_standard" },
    });
    expect((await apply(lines, id)).body).toEqual({ ok: true, applied: 2 });
    const after = await recommendation();
    expect(after.view.currentWeight).toEqual({
      date: TODAY,
      weightKg: 73,
      source: "manual",
    });
    expect(await standard()).toEqual({
      kcal: after.view.kcal,
      proteinG: after.view.proteinG,
    });
    expect(lines[1]?.preview.action).toEqual({
      type: "apply_daily_standard",
      kcal: after.view.kcal,
      proteinG: after.view.proteinG,
    });
  });

  it("14일 전 몸무게는 오래되지 않아 바로 계산한다", async () => {
    await agreeBoth();
    await insertBodyProfileRow(test.db, test.userId);
    await insertWeightRows(test.db, test.userId, [
      { date: "2026-11-23", weightKg: 75, source: "manual" },
    ]);
    replies([recalc], []);
    const { lines } = proposalOf(await first("기준 다시 계산해 줘"));
    expect(lines[0]?.preview.action.type).toBe("apply_daily_standard");
  });

  it("미리 본 뒤 다른 곳에서 몸무게가 바뀌면 적용이 recommendation_changed로 거절되고 하루 기준은 그대로다", async () => {
    await agreeBoth();
    await insertBodyProfileRow(test.db, test.userId);
    await insertWeightRows(test.db, test.userId, [
      { date: TODAY, weightKg: 75, source: "manual" },
    ]);
    replies([recalc], []);
    const { lines } = proposalOf(await first("기준 다시 계산해 줘"));
    const response = await weightRoute.PUT(
      jsonRequest("PUT", `/api/weight-records/${TODAY}`, { weightKg: 74 }),
      routeParams({ date: TODAY }),
    );
    expect(await response.json()).toEqual({ ok: true });
    expect((await apply(lines)).body).toEqual({
      ok: false,
      reason: "rejected",
      rejected: [{ index: 0, reason: "recommendation_changed" }],
    });
    expect(await standard()).toEqual(SEED_STANDARD);
  });

  it("계산한 기준이 지금 기준과 같으면 already_set 사유", async () => {
    await agreeBoth();
    await insertBodyProfileRow(test.db, test.userId);
    await insertWeightRows(test.db, test.userId, [
      { date: TODAY, weightKg: 75, source: "manual" },
    ]);
    const put = await settingsRoute.PUT(
      jsonRequest("PUT", "/api/settings", {
        dailyKcal: 2140,
        dailyProteinG: 150,
        cheatWeekday: "sun",
        cheatSlot: "lunch",
      }),
    );
    expect(await put.json()).toMatchObject({ ok: true });
    replies([recalc], []);
    const { lines, notes } = proposalOf(await first("기준 다시 계산해 줘"));
    expect(lines).toEqual([]);
    expect(notes).toMatchObject([
      {
        reason: "already_set",
        currentValues: [
          { field: "dailyKcal", value: 2140 },
          { field: "dailyProteinG", value: 150 },
        ],
      },
    ]);
  });
});

// ── 4번 ─────────────────────────────────────────────────────────────────

describe("B3-44 4번 (325행): ① 있음·② 없음 → ② 필요, AI가 받은 내용에 저장된 몸 정보가 없다. ① 없음 → 몸 정보 화면 안내", () => {
  const STORED = ["175.3", "75.4", "74.8", "33.2", "몸 정보 (사용자가"];

  it("첫 문장: 200 body_ai_consent_required, 대화·저장 없음. ②에 동의한 뒤 같은 말이면 2번처럼 된다", async () => {
    await agreeStorage();
    await insertBodyInfo(test.db, test.userId);
    replies([recordWeight(72.4)], [recordWeight(72.4)], []);
    const refused = await first("오늘 72.4킬로");
    expect(refused).toEqual({
      status: 200,
      body: { ok: false, reason: "body_ai_consent_required" },
    });
    // 그 요청에서 AI가 받은 것: 저장된 몸 정보·몸무게 기록이 없다 (호출은 한 번, 도구 결과도 보내지 않았다)
    expect(sent).toHaveLength(1);
    const before = sentToAi(sent);
    for (const value of STORED) expect(before).not.toContain(value);
    expect((await weights())[0]).toMatchObject({ weightKg: 74.8 });

    await agreeBodyAi();
    sent.length = 0;
    const again = await first("오늘 72.4킬로");
    expect(proposalOf(again).lines[0]?.preview.action).toMatchObject({
      type: "record_weight",
      weightKg: 72.4,
    });
    // 검사가 헛돌지 않음: ② 뒤에는 같은 몸 정보가 들어 있다
    const after = sentToAi(sent);
    expect(after).toContain("175.3");
    expect(after).toContain("74.8");
  });

  it("대화 중: ② 필요는 턴으로 세지 않고(conversation.turn 그대로), ② 뒤 같은 대화로 같은 말을 보내면 이어진다", async () => {
    await agreeStorage();
    await insertBodyInfo(test.db, test.userId);
    replies([ask("무엇을 도와드릴까요?")], [recalc], [recalc], []);
    const started = await first("몸 정보로 뭐 좀 해 줘");
    const { id } = started.body.conversation as { id: number };
    const refused = await say(id, "기준 다시 계산해 줘");
    expect(refused.body).toEqual({
      ok: false,
      reason: "body_ai_consent_required",
      conversation: { id, turn: 1, maxTurns: 10, limitReached: false },
    });
    for (const value of STORED) {
      expect(sentToAi(sent.slice(1))).not.toContain(value);
    }
    await agreeBodyAi();
    const reply = await say(id, "기준 다시 계산해 줘");
    expect(reply.body.conversation).toMatchObject({ id, turn: 2 });
    expect(proposalOf(reply).lines[0]?.preview.action.type).toBe(
      "apply_daily_standard",
    );
    const { view } = await (
      await readConversationRoute(
        apiRequest("GET", `/api/conversations/${id}`),
        routeParams({ conversationId: String(id) }),
      )
    ).json();
    expect(
      view.turns.map((turn: { userText: string }) => turn.userText),
    ).toEqual(["몸 정보로 뭐 좀 해 줘", "기준 다시 계산해 줘"]);
  });

  it("AI를 끄거나 AI 동의를 거두면 ② 줄이 남아 있어도 ② 필요다", async () => {
    await agreeBoth();
    await insertBodyInfo(test.db, test.userId);
    await deleteAiConsentRows(test.db, test.userId);
    // AI 동의 없음은 주소 입구에서 403 (AI 안 부름) — 8번. 여기서는 AI 동의를 다시 하고 ②를 거둔다
    await test.enableAi();
    const withdrawn = await bodyAiRoute.DELETE(
      apiRequest("DELETE", "/api/me/body-ai-consent"),
    );
    expect(await withdrawn.json()).toEqual({ ok: true });
    replies([recalc], []);
    expect((await first("기준 다시 계산해 줘")).body).toEqual({
      ok: false,
      reason: "body_ai_consent_required",
    });
  });

  it("① 없음: 사유 body_consent_required(설정 화면 안내)만 오고 아무것도 저장되지 않으며 몸 정보는 AI에게 가지 않는다", async () => {
    replies([recordWeight(72.4), recalc], []);
    const result = await first("오늘 72.4킬로, 기준도 다시 계산해 줘");
    const { lines, notes } = proposalOf(result);
    expect(lines).toEqual([]);
    expect(notes).toMatchObject([
      {
        reason: "body_consent_required",
        screen: "settings",
        actionType: "record_weight",
      },
      {
        reason: "body_consent_required",
        screen: "settings",
        actionType: "recalculate_daily_standard",
      },
    ]);
    expect(await countBodyRows(test.db, test.userId)).toEqual({
      profiles: 0,
      weights: 0,
    });
    expect(sentToAi(sent)).not.toContain("몸 정보 (사용자가");
  });
});

// ── 5번 ─────────────────────────────────────────────────────────────────

describe("B3-44 5번 (323·331행): 건강 앱 출처 값과 그 값으로 계산한 숫자는 AI에게 가지 않고 할 일 목록에만 있다", () => {
  it("지금 몸무게가 건강 앱: 몸무게·체지방률·계산한 kcal·g이 AI 요청(다음 턴 포함)에 없고, 줄에는 있다", async () => {
    await agreeBoth();
    await insertBodyInfo(test.db, test.userId, { latest: "health" });
    const official = await recommendation();
    expect(official.view.currentWeight.source).toBe("health");
    replies(
      [ask("무엇을 할까요?")],
      [recalc],
      [answer("기준을 새로 계산했어요. 확인 화면에서 숫자를 보세요.")],
    );
    const started = await first("몸 정보로 기준 좀 봐 줘");
    const { id } = started.body.conversation as { id: number };
    const reply = await say(id, "기준 다시 계산해 줘");
    const { lines } = proposalOf(reply);
    expect(lines[0]?.preview.action).toEqual({
      type: "apply_daily_standard",
      kcal: official.view.kcal,
      proteinG: official.view.proteinG,
    });
    expect(lines[0]?.preview.outcome).toMatchObject({
      standard: { numbersShownToUserOnly: true },
    });
    expect(JSON.parse(toolResultsIn(2)[0]?.content ?? "{}")).toEqual({
      ok: true,
      action: { type: "apply_daily_standard", numbersShownToUserOnly: true },
    });
    // 다음 턴: 앞 턴의 "보인 것"에도 숫자가 없다
    await say(id, "고마워");
    const all = sentToAi(sent);
    for (const value of [
      "73.6",
      "21.7",
      String(official.view.kcal),
      String(official.view.proteinG),
    ]) {
      expect(all).not.toContain(value);
    }
    expect(all).toContain("numbersShownToUserOnly");
  });

  it("키 출처가 건강 앱이고 넣은 기초대사량이 없음(계산 예 가, 175.0): 키·기초대사량·칼로리가 AI에 없고 줄에만 2,140", async () => {
    await agreeBoth();
    await insertBodyProfileRow(test.db, test.userId, {
      heightSource: "health",
    });
    await insertWeightRows(test.db, test.userId, [
      { date: TODAY, weightKg: 75, source: "manual" },
    ]);
    replies([recalc], [answer("하루 2,140 kcal로 바꿀게요")]);
    const {
      lines,
      notes,
      answer: shown,
    } = proposalOf(await first("기준 다시 계산해 줘"));
    expect(lines[0]?.preview.action).toEqual({
      type: "apply_daily_standard",
      kcal: 2140,
      proteinG: 150,
    });
    const all = sentToAi(sent);
    expect(all).not.toContain("175.0");
    expect(all).not.toContain("2140");
    expect(all).not.toContain("1673");
    expect(all).toContain("키: 건강 앱 값이라 보낼 수 없음");
    // AI가 그 숫자를 답에 쓰면 근거에 없어 답 검사가 거른다
    expect(shown).toBeNull();
    expect(notes.map((note) => note.reason)).toEqual(["answer_unverified"]);
  });

  it("같은 경우 키 출처가 직접이면 그 키와 계산한 숫자가 들어 있다 (검사가 헛돌지 않음)", async () => {
    await agreeBoth();
    await insertBodyProfileRow(test.db, test.userId);
    await insertWeightRows(test.db, test.userId, [
      { date: TODAY, weightKg: 75, source: "manual" },
    ]);
    replies([recalc], [answer("하루 2,140 kcal, 단백질 150 g으로 바꿀게요")]);
    const { answer: shown } = proposalOf(await first("기준 다시 계산해 줘"));
    const all = sentToAi(sent);
    expect(all).toContain("키: 175.0 cm");
    expect(all).toContain("2140");
    expect(shown).toBe("하루 2,140 kcal, 단백질 150 g으로 바꿀게요");
  });
});

// ── 6번 ─────────────────────────────────────────────────────────────────

describe("B3-44 6번: 나이 밖·저장 불가·몸무게 기록 없음 → 적용할 줄 없이 사유, 하루 기준 그대로", () => {
  async function recalcNotes() {
    replies([recalc], []);
    const result = proposalOf(await first("기준 다시 계산해 줘"));
    expect(result.lines).toEqual([]);
    expect(await standard()).toEqual(SEED_STANDARD);
    return result.notes;
  }

  it("계산 예 카 (2008년생, 18세) → age_out_of_range, 나이를 함께", async () => {
    await agreeBoth();
    await insertBodyProfileRow(test.db, test.userId, {
      birthYear: 2008,
      goalKind: "maintain",
      goalAmountKg: null,
      goalWeeks: null,
      goalTargetWeightKg: null,
      goalTargetDate: null,
    });
    await insertWeightRows(test.db, test.userId, [
      { date: TODAY, weightKg: 75, source: "manual" },
    ]);
    expect(await recalcNotes()).toMatchObject([
      {
        reason: "age_out_of_range",
        actionType: "recalculate_daily_standard",
        currentValues: [{ field: "age", value: 18 }],
      },
    ]);
  });

  it("계산 예 사 (감량 5 kg / 2주, 약 −190 kcal) → recommendation_out_of_range", async () => {
    await agreeBoth();
    await insertBodyProfileRow(test.db, test.userId, {
      goalWeeks: 2,
      goalTargetDate: "2026-12-21",
    });
    await insertWeightRows(test.db, test.userId, [
      { date: TODAY, weightKg: 75, source: "manual" },
    ]);
    expect(await recalcNotes()).toMatchObject([
      { reason: "recommendation_out_of_range" },
    ]);
  });

  it("몸무게 기록 없음 → no_current_weight, 몸 정보 없음 → no_body_profile", async () => {
    await agreeBoth();
    expect(await recalcNotes()).toMatchObject([{ reason: "no_body_profile" }]);
    await insertBodyProfileRow(test.db, test.userId);
    expect(await recalcNotes()).toMatchObject([
      { reason: "no_current_weight" },
    ]);
  });

  it("대화로 저장 불가 목표를 말하면 몸 정보 저장 줄은 오고 하루 기준은 사유다", async () => {
    await agreeBoth();
    replies(
      [
        saveProfile({
          birthYear: 1991,
          sex: "male",
          heightCm: 175,
          weightKg: 75,
          activity: "sedentary",
          strengthTraining: true,
          goalKind: "lose",
          goalAmountKg: 5,
          goalWeeks: 2,
        }),
      ],
      [],
    );
    const { lines, notes } = proposalOf(await first("2주에 5킬로 빼고 싶어"));
    expect(lines.map((line) => line.preview.action.type)).toEqual([
      "save_body_profile",
    ]);
    expect(notes).toMatchObject([
      {
        reason: "recommendation_out_of_range",
        actionType: "recalculate_daily_standard",
      },
    ]);
  });
});

// ── 7번 ─────────────────────────────────────────────────────────────────

describe("B3-44 7번: AI 답에 서버 값과 다른 숫자가 있으면 B2-30 답 검사가 거른다", () => {
  it("2,140인데 2,200이라고 답하면 answer_unverified, 줄은 그대로", async () => {
    await agreeBoth();
    await insertBodyProfileRow(test.db, test.userId);
    await insertWeightRows(test.db, test.userId, [
      { date: TODAY, weightKg: 75, source: "manual" },
    ]);
    replies([recalc], [answer("하루 2,200 kcal로 바꿀게요")]);
    const {
      lines,
      notes,
      answer: shown,
    } = proposalOf(await first("기준 다시 계산해 줘"));
    expect(lines[0]?.preview.action).toMatchObject({ kcal: 2140 });
    expect(shown).toBeNull();
    expect(notes.map((note) => note.reason)).toEqual(["answer_unverified"]);
  });
});

// ── 8번 ─────────────────────────────────────────────────────────────────

describe("B3-44 8번: AI 꺼짐·AI 동의 전이면 지금처럼 403이고 AI는 불리지 않는다", () => {
  it("AI 동의 거둠 → 403 ai_consent_required, AI 꺼짐 → 403 ai_disabled", async () => {
    await agreeBoth();
    replies([recordWeight(72.4)], []);
    const withdrawn = await aiConsentRoute.DELETE(
      apiRequest("DELETE", "/api/me/ai-consent"),
    );
    expect(withdrawn.status).toBe(200);
    const noConsent = await first("오늘 72.4킬로");
    expect(noConsent).toEqual({
      status: 403,
      body: { ok: false, reason: "ai_consent_required" },
    });
    await test.enableAi();
    await test.db.execute(
      `update "user" set ai_enabled = false where id = '${test.userId}'`,
    );
    const off = await first("오늘 72.4킬로");
    expect(off).toEqual({
      status: 403,
      body: { ok: false, reason: "ai_disabled" },
    });
    expect(askModel).not.toHaveBeenCalled();
    expect(await countBodyRows(test.db, test.userId)).toEqual({
      profiles: 0,
      weights: 0,
    });
  });
});

// ── 9번 + 옛 빌드 ────────────────────────────────────────────────────────

describe("B3-44 9번·api-v3 8.7: 몸 정보 도구는 body_info를 알린 요청에만, 목록 맨 뒤에", () => {
  it("body_info가 없으면 도구 목록에 몸 정보 도구가 없고, 있으면 되묻기 도구 뒤에 셋이 붙는다", async () => {
    await agreeBoth();
    replies([], [], []);
    await first("안녕", []);
    await first("안녕", [CONVERSATION_FEATURE]);
    await first("안녕", FEATURES);
    const names = sent.map((request) => request.tools.map((tool) => tool.name));
    const [none, conversation, body] = names as [string[], string[], string[]];
    expect(
      none.some((name) => name.includes("body") || name.includes("weight")),
    ).toBe(false);
    // 묶음 바 B3-69: 되묻기 도구 뒤에 새 메뉴 추천 도구가 붙는다 (conversation만 알린 목록이 늘 앞부분, api-v3 8.7·14.4)
    expect(conversation.slice(-2)).toEqual([
      "ask_clarification",
      "propose_new_menus",
    ]);
    expect(body.slice(0, conversation.length)).toEqual(conversation);
    // 묶음 바 B3-63: 몸무게 변화 답 도구가 맨 뒤에 붙는다 (api-v3 18장)
    expect(body.slice(conversation.length)).toEqual([
      "propose_save_body_profile",
      "propose_record_weight",
      "propose_recalculate_daily_standard",
      "answer_weight_change",
    ]);
  });

  it("body_info 없이 몸 정보 도구를 부르면 unknown_tool이고 줄이 없다 (옛 앱은 몸 정보 줄을 받지 않는다)", async () => {
    await agreeBoth();
    replies([recordWeight(72.4)], []);
    const result = await first("오늘 72.4킬로", []);
    expect(JSON.parse(toolResultsIn(1)[0]?.content ?? "{}")).toEqual({
      ok: false,
      reason: "unknown_tool",
    });
    expect(proposalOf(result).lines).toEqual([]);
  });
});

describe("B3-44 두 사용자: Y의 대화 몸 정보 일은 Y의 것만 바꾼다", () => {
  it("X에 몸 정보가 있어도 Y(① 없음)의 문맥에 X의 값이 없고 사유만, X·Y 줄 수 그대로", async () => {
    await agreeBoth();
    await insertBodyInfo(test.db, test.userId);
    const y = await test.signUpApprovedUser("b3-44-y@example.com");
    // Y: AI 켜짐·동의, ① 없음 → 사유만, X의 값이 AI에 가지 않음
    await test.enableAi(y.userId);
    const ySettings = await settingsRoute.PUT(
      jsonRequest(
        "PUT",
        "/api/settings",
        {
          dailyKcal: 1800,
          dailyProteinG: 165,
          cheatWeekday: "sun",
          cheatSlot: "lunch",
        },
        { cookie: y.cookie },
      ),
    );
    expect(await ySettings.json()).toMatchObject({ ok: true });
    replies([recalc], []);
    const asY = await send(
      proposeRoute(
        jsonRequest(
          "POST",
          "/api/assistant/proposals",
          {
            text: "기준 다시 계산해 줘",
            viewedWeek: TODAY,
            selectedDay: null,
            features: FEATURES,
          },
          { ...headers, cookie: y.cookie },
        ),
      ),
    );
    expect(proposalOf(asY).notes).toMatchObject([
      { reason: "body_consent_required" },
    ]);
    expect(sentToAi(sent)).not.toContain("175.3");
    expect(await countBodyRows(test.db, test.userId)).toEqual({
      profiles: 1,
      weights: 2,
    });
    expect(await countBodyRows(test.db, y.userId)).toEqual({
      profiles: 0,
      weights: 0,
    });
  });
});

describe("B3-44 가짜 AI 대본 (e2e/ai-scripts/b3-44.json, F3-31 Maestro용, 오늘 2026-12-07)", () => {
  type ScriptEntry = { text: string; turns: Call[][] };

  async function script(): Promise<ScriptEntry[]> {
    const { readFile } = await import("node:fs/promises");
    const path = new URL("../../../e2e/ai-scripts/b3-44.json", import.meta.url);
    return (
      JSON.parse(await readFile(path, "utf8")) as { proposals: ScriptEntry[] }
    ).proposals;
  }

  function play(entry: ScriptEntry) {
    replies(...entry.turns);
  }

  it("대본대로 말하면 되묻기 → 몸 정보 저장 + 2,140·150, 오늘 72.4 기록, 다시 계산 줄", async () => {
    await agreeBoth();
    const [first1, second, weight, recalcEntry] = (await script()) as [
      ScriptEntry,
      ScriptEntry,
      ScriptEntry,
      ScriptEntry,
    ];
    play(first1);
    const started = await first(first1.text);
    expect(started.body.clarification).toBeDefined();
    const { id } = started.body.conversation as { id: number };
    play(second);
    const { lines } = proposalOf(await say(id, second.text));
    expect(lines.map((line) => line.preview.action)).toEqual([
      expect.objectContaining({ type: "save_body_profile" }),
      { type: "apply_daily_standard", kcal: 2140, proteinG: 150 },
    ]);
    expect((await apply(lines, id)).body).toEqual({ ok: true, applied: 2 });

    play(weight);
    const weighed = proposalOf(await first(weight.text));
    expect(weighed.lines[0]?.preview.action).toEqual({
      type: "record_weight",
      date: TODAY,
      weightKg: 72.4,
      skeletalMuscleKg: null,
    });
    expect((await apply(weighed.lines)).body).toEqual({ ok: true, applied: 1 });

    play(recalcEntry);
    const official = await recommendation();
    const recalculated = proposalOf(await first(recalcEntry.text));
    expect(recalculated.lines[0]?.preview.action).toEqual({
      type: "apply_daily_standard",
      kcal: official.view.kcal,
      proteinG: official.view.proteinG,
    });
  });
});

// ── 적용 거절의 칸 오류 (F3-31에서 찾음) ─────────────────────────────────

describe("적용 거절: 몸 정보 줄의 invalid_input에 저장 주소와 같은 칸별 errors가 온다 (화면 명세 50.3)", () => {
  const SPOKEN = {
    birthYear: 1991,
    sex: "male",
    heightCm: 175,
    weightKg: 75,
    goalKind: "maintain",
    activity: "sedentary",
    strengthTraining: true,
  };

  /** 미리 본 줄의 본문만 바꾼다(그사이 범위 밖이 된 줄). basis는 그대로라 changed_since_proposal 전에 저장 함수가 거절한다. */
  function withAction(line: Line, changes: Record<string, unknown>): Line {
    return {
      preview: {
        ...line.preview,
        action: { ...line.preview.action, ...changes },
      },
    };
  }

  it("save_body_profile: 범위 밖·소수 둘째 자리 → rejected[].errors가 PUT /api/body-profile의 errors와 같고, 아무것도 저장하지 않는다", async () => {
    await agreeBoth();
    replies([saveProfile(SPOKEN)], []);
    const { lines } = proposalOf(await first("1991년생 남자 175에 75킬로"));
    const [saveLine] = lines.filter(
      (line) => line.preview.action.type === "save_body_profile",
    ) as [Line];
    const input = {
      ...(saveLine.preview.action.input as Record<string, unknown>),
      heightCm: 300,
      weightKg: 75.25,
    };
    const applied = await apply([withAction(saveLine, { input })]);
    expect(applied.body).toEqual({
      ok: false,
      reason: "rejected",
      rejected: [
        {
          index: 0,
          reason: "invalid_input",
          errors: [
            { field: "weightKg", code: "too_precise" },
            { field: "heightCm", code: "out_of_range" },
          ],
        },
      ],
    });
    const put = await send(
      profileRoute.PUT(jsonRequest("PUT", "/api/body-profile", input, headers)),
    );
    expect(put.body).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: (applied.body.rejected as { errors: unknown }[])[0]?.errors,
    });
    expect((await bodyProfile()).profile).toBeNull();
    expect(await weights()).toEqual([]);
  });

  it("record_weight: 범위 밖 몸무게 → errors(weightKg out_of_range), 같은 목록의 다른 줄에는 errors가 없다", async () => {
    await agreeBoth();
    await insertBodyInfo(test.db, test.userId); // 오늘 직접 74.8
    replies([recordWeight(72.4, "2026-12-06"), recordWeight(72.1)], []);
    const { lines } = proposalOf(await first("어제 72.4, 오늘 72.1"));
    const [yesterday, today] = lines as [Line, Line];
    const applied = await apply([
      withAction(yesterday, { weightKg: 500 }),
      withAction(today, { weightKg: 72.0 }), // 미리 본 결과(after)와 달라 changed_since_proposal
    ]);
    expect(applied.body).toEqual({
      ok: false,
      reason: "rejected",
      rejected: [
        {
          index: 0,
          reason: "invalid_input",
          errors: [{ field: "weightKg", code: "out_of_range" }],
        },
        { index: 1, reason: "changed_since_proposal" },
      ],
    });
    expect((await weights())[0]).toMatchObject({ date: TODAY, weightKg: 74.8 });
  });
});
