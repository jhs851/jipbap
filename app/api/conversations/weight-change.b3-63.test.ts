import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  insertBodyProfileRow,
  insertWeightRows,
} from "../../../data/testing/body-rows.ts";
import { setUpRouteTestDatabase } from "../../../data/testing/route-test-database.ts";
import { sentToAi } from "../../../data/testing/sent-to-ai.ts";
import { BODY_INFO_FEATURE } from "../../../domain/assistant-body-action.ts";
import { CONVERSATION_FEATURE } from "../../../domain/conversation.ts";
import { addDays } from "../../../domain/date.ts";
import { WEIGHT_CHANGE_SHOWN_TO_AI } from "../../../domain/weight-change.ts";
import { jsonRequest } from "../_shared/testing/route-request.ts";
import { type Call, createTalkKit } from "../_shared/testing/talk-kit.ts";

/*
 * 묶음 바 B3-63 몸무게 변화를 묻는 말에 답하기 (C-19). 서버, 가짜 AI. docs/api-v3.md 18장.
 * AI는 기간만 넘기고 서버가 답 글을 짓는다. 숫자(건강 앱 값, 직접 기록 최신 10줄보다 오래된 값 포함)는 AI에게 가지 않는다.
 * 오늘은 인수 조건 1번의 2026-12-31(목). 보는 주는 그 주 월요일 2026-12-28.
 */

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const askModel = vi.hoisted(() => vi.fn());
vi.mock("../../../data/ai/assistant-model.ts", () => ({
  askClaudeAssistant: askModel,
}));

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
const storageRoute = await import("../me/body-storage-consent/route.ts");
const bodyAiRoute = await import("../me/body-ai-consent/route.ts");

const TODAY = "2026-12-31";
const WEEK = "2026-12-28";
const FEATURES = [CONVERSATION_FEATURE, BODY_INFO_FEATURE];

const test = setUpRouteTestDatabase({ today: TODAY });
const kit = createTalkKit({
  askModel,
  routes: { propose: proposeRoute, message: messageRoute, apply: applyRoute },
  today: TODAY,
  features: FEATURES,
});
const { replies, toolResultsIn, send, proposalOf, clarificationOf, sent } = kit;

beforeEach(async () => {
  askModel.mockReset();
  await test.enableAi();
});

/** 첫 문장. 보는 주는 오늘이 든 주의 월요일 (talk-kit의 first는 오늘을 보는 주로 보낸다) */
function first(text: string, features: readonly string[] = FEATURES) {
  return send(
    proposeRoute(
      jsonRequest(
        "POST",
        "/api/assistant/proposals",
        { text, viewedWeek: WEEK, selectedDay: null, features },
        kit.headers,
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
        { text, viewedWeek: WEEK, selectedDay: null, features: FEATURES },
        kit.headers,
      ),
      { params: Promise.resolve({ conversationId: String(conversationId) }) },
    ),
  );
}

const change = (from: string, to: string = TODAY): Call => ({
  name: "answer_weight_change",
  input: { from, to },
});
const answer = (text: string): Call => ({
  name: "answer_question",
  input: { text },
});
const ask = (question: string): Call => ({
  name: "ask_clarification",
  input: { question },
});

async function agree(which: "storage" | "both") {
  const storage = await storageRoute.POST(
    jsonRequest("POST", "/api/me/body-storage-consent", { version: "v1" }),
  );
  expect(await storage.json()).toEqual({ ok: true });
  if (which === "storage") return;
  const ai = await bodyAiRoute.POST(
    jsonRequest("POST", "/api/me/body-ai-consent", { version: "v1" }),
  );
  expect(await ai.json()).toEqual({ ok: true });
}

/** 인수 조건 1번의 직접 기록: 12-01 75.0, 12-15 74.2, 12-31 73.4 */
async function insertDecemberManual() {
  await insertWeightRows(test.db, test.userId, [
    { date: "2026-12-01", weightKg: 75, source: "manual" },
    { date: "2026-12-15", weightKg: 74.2, source: "manual" },
    { date: TODAY, weightKg: 73.4, source: "manual" },
  ]);
}

describe("B3-63 1번: 답의 숫자는 서버가 기록으로 계산한 값 (시작·끝 날짜 포함)", () => {
  it("이번 달 → 12.1(화) 75.0 kg → 12.31(목) 73.4 kg, 1.6 kg 줄었습니다. AI는 한 번만 불린다", async () => {
    await agree("both");
    await insertBodyProfileRow(test.db, test.userId);
    await insertDecemberManual();
    replies([change("2026-12-01")]);
    const result = await first("이번 달 몸무게 얼마나 빠졌어?");
    expect(result.status).toBe(200);
    // 빌드 8이 그리는 지금 답 모양 그대로 (줄·사유 없음, 답 말풍선)
    expect(result.body).toEqual({
      ok: true,
      proposal: {
        lines: [],
        notes: [],
        answer:
          "몸무게 변화: 12.1(화) 75.0 kg → 12.31(목) 73.4 kg, 1.6 kg 줄었습니다.",
      },
    });
    expect(sent).toHaveLength(1);
  });

  it("AI에게 돌려주는 도구 결과에는 숫자·날짜가 없다 (다른 도구와 함께 불러 결과가 돌아가는 경우)", async () => {
    await agree("both");
    await insertDecemberManual();
    replies([change("2026-12-01"), { name: "read_settings", input: {} }], []);
    const { answer: text } = proposalOf(await first("이번 달 얼마나 빠졌어?"));
    expect(text).toContain("1.6 kg 줄었습니다");
    const results = toolResultsIn(1);
    expect(results[0]).toEqual({
      ok: true,
      shownToUserOnly: true,
      note: "서버가 계산한 답을 사용자에게 보였다. answer_question을 부르지 않고 끝낸다",
    });
    expect(JSON.stringify(results[0])).not.toMatch(/\d/);
  });

  it("AI가 그 뒤에 answer_question으로 자기 숫자를 내도 서버 답이 남는다", async () => {
    await agree("both");
    await insertDecemberManual();
    replies(
      [change("2026-12-01"), { name: "read_settings", input: {} }],
      [answer("1.5 kg 빠졌어요")],
    );
    const proposal = proposalOf(await first("이번 달 얼마나 빠졌어?"));
    expect(proposal.answer).toBe(
      "몸무게 변화: 12.1(화) 75.0 kg → 12.31(목) 73.4 kg, 1.6 kg 줄었습니다.",
    );
    expect(proposal.notes).toEqual([]);
  });

  it("AI가 도구 없이 문맥의 기록으로 직접 계산한 숫자는 지금처럼 답 검사에서 막힌다 (answer_unverified)", async () => {
    await agree("both");
    await insertDecemberManual();
    replies([answer("이번 달 1.6 kg 빠졌어요")]);
    const proposal = proposalOf(await first("이번 달 얼마나 빠졌어?"));
    expect(proposal.answer).toBeNull();
    expect(proposal.notes).toMatchObject([{ reason: "answer_unverified" }]);
  });

  it("기간이 틀리면(from이 to 뒤) AI에게 invalid_input을 돌려주고 끝내지 않는다 → 고친 기간으로 답", async () => {
    await agree("both");
    await insertDecemberManual();
    replies([change("2026-12-31", "2026-12-01")], [change("2026-12-01")]);
    const proposal = proposalOf(await first("이번 달 얼마나 빠졌어?"));
    expect(toolResultsIn(1)).toEqual([
      {
        ok: false,
        reason: "invalid_input",
        errors: [{ field: "from", code: "after_to" }],
      },
    ]);
    expect(proposal.answer).toContain("1.6 kg 줄었습니다");
  });

  it("to가 오늘보다 뒤면(이번 달 마지막 날 등) 오늘까지로 본다", async () => {
    await agree("both");
    await insertWeightRows(test.db, test.userId, [
      { date: "2026-12-01", weightKg: 75, source: "manual" },
      { date: "2026-12-10", weightKg: 74.4, source: "manual" },
    ]);
    replies([change("2026-12-01", "2027-01-31")]);
    const { answer: text } = proposalOf(await first("이번 달 얼마나 빠졌어?"));
    expect(text).toBe(
      "몸무게 변화: 12.1(화) 75.0 kg → 12.10(목) 74.4 kg, 0.6 kg 줄었습니다.",
    );
  });
});

describe("B3-63 2번: 기간 안 기록이 하나뿐이거나 없으면 숫자 없이 비교할 수 없다는 답", () => {
  it("하나뿐", async () => {
    await agree("both");
    await insertDecemberManual();
    replies([change(addDays(TODAY, -6))]);
    const { answer: text } = proposalOf(await first("지난주보다 빠졌어?"));
    expect(text).toBe(
      "몸무게 변화: 12.25(금) ~ 12.31(목)에는 몸무게 기록이 12.31(목) 하루뿐이라 비교할 수 없습니다.",
    );
    expect(text).not.toMatch(/kg/);
  });

  it("없음", async () => {
    await agree("both");
    await insertDecemberManual();
    replies([change("2026-11-01", "2026-11-30")]);
    const { answer: text } = proposalOf(await first("지난달 얼마나 빠졌어?"));
    expect(text).toBe(
      "몸무게 변화: 11.1(일) ~ 11.30(월)에는 몸무게 기록이 없어 비교할 수 없습니다.",
    );
  });
});

describe("B3-63 3번: 건강 앱 값과 그것으로 계산한 숫자는 AI로 가지 않는다 (사용자에게만 보임)", () => {
  it("기간의 기록이 건강 앱 값뿐: 답에는 숫자와 건강 앱 표시, AI 요청 어디에도 그 값·변화가 없다", async () => {
    await agree("both");
    await insertWeightRows(test.db, test.userId, [
      {
        date: "2026-12-01",
        weightKg: 76.3,
        bodyFatPct: 24.6,
        source: "health",
      },
      { date: TODAY, weightKg: 74.9, bodyFatPct: 24.1, source: "health" },
    ]);
    replies([change("2026-12-01"), { name: "read_settings", input: {} }], []);
    const { answer: text } = proposalOf(await first("이번 달 얼마나 빠졌어?"));
    expect(text).toBe(
      "몸무게 변화: 12.1(화) 76.3 kg → 12.31(목) 74.9 kg, 1.4 kg 줄었습니다. 두 값 모두 건강 앱에서 가져왔습니다.",
    );
    const all = sentToAi(sent);
    for (const value of ["76.3", "74.9", "1.4", "24.6", "24.1"]) {
      expect(all).not.toContain(value);
    }
  });

  it("섞임 (시작 직접, 끝 건강 앱): 직접 값은 문맥에 있어도 건강 앱 값·변화는 AI에 없다", async () => {
    await agree("both");
    await insertWeightRows(test.db, test.userId, [
      { date: "2026-12-01", weightKg: 75, source: "manual" },
      { date: TODAY, weightKg: 73.7, source: "health" },
    ]);
    replies([change("2026-12-01"), { name: "read_settings", input: {} }], []);
    const { answer: text } = proposalOf(await first("이번 달 얼마나 빠졌어?"));
    expect(text).toBe(
      "몸무게 변화: 12.1(화) 75.0 kg → 12.31(목) 73.7 kg, 1.3 kg 줄었습니다. 12.31(목) 값은 건강 앱에서 가져왔습니다.",
    );
    const all = sentToAi(sent);
    // 검사가 헛돌지 않음: 직접 값은 지금처럼 문맥에 있다
    expect(all).toContain("75.0 kg");
    for (const value of ["73.7", "1.3"]) {
      expect(all).not.toContain(value);
    }
  });

  it("문맥의 직접 기록 최신 10줄보다 오래된 기록으로 계산해도 그 값은 AI에 가지 않는다 (② 문구 '최근 몸무게 기록' 그대로)", async () => {
    await agree("both");
    // 12-01 75.0(가장 오래됨) + 12-20~12-31 매일 12줄(73.0~74.1) → 문맥에는 12-22~12-31만
    await insertWeightRows(test.db, test.userId, [
      { date: "2026-12-01", weightKg: 75.0, source: "manual" },
      ...Array.from({ length: 12 }, (_, index) => ({
        date: addDays("2026-12-20", index),
        weightKg: 74.1 - index / 10,
        source: "manual" as const,
      })),
    ]);
    replies([change("2026-12-01"), { name: "read_settings", input: {} }], []);
    const { answer: text } = proposalOf(
      await first("12월 1일부터 얼마나 빠졌어?"),
    );
    expect(text).toBe(
      "몸무게 변화: 12.1(화) 75.0 kg → 12.31(목) 73.0 kg, 2.0 kg 줄었습니다.",
    );
    const all = sentToAi(sent);
    expect(all).toContain("2026-12-31: 73.0 kg");
    expect(all).toContain("2026-12-22: 73.9 kg");
    expect(all).not.toContain("2026-12-21: 74.0 kg");
    expect(all).not.toContain("2026-12-01: 75.0 kg");
    expect(all).not.toContain("75.0");
    expect(all).not.toContain("2.0 kg");
  });

  it("대화의 다음 턴에는 앞 턴의 몸무게 변화 답 대신 숫자 없는 글이 AI로 간다", async () => {
    await agree("both");
    await insertWeightRows(test.db, test.userId, [
      { date: "2026-12-01", weightKg: 76.3, source: "health" },
      { date: TODAY, weightKg: 74.9, source: "health" },
    ]);
    replies(
      [ask("언제부터 비교할까요?")],
      [change("2026-12-01")],
      [answer("좋아요.")],
    );
    const { conversationId } = clarificationOf(
      await first("몸무게 얼마나 빠졌어?"),
    );
    const second = proposalOf(await say(conversationId, "이번 달"));
    expect(second.answer).toContain("76.3 kg");
    proposalOf(await say(conversationId, "고마워"));
    const last = sentToAi(sent.slice(2));
    expect(last).toContain(WEIGHT_CHANGE_SHOWN_TO_AI);
    for (const value of ["76.3", "74.9", "1.4"]) {
      expect(sentToAi(sent)).not.toContain(value);
    }
  });
});

describe("B3-63 5번: 동의", () => {
  it("② 동의가 없으면 턴 전체가 body_ai_consent_required이고 몸무게 기록을 AI로 보내지 않는다", async () => {
    await agree("storage");
    await insertDecemberManual();
    replies([change("2026-12-01")], [answer("1.6 kg")]);
    const result = await first("이번 달 몸무게 얼마나 빠졌어?");
    expect(result.status).toBe(200);
    expect(result.body).toEqual({
      ok: false,
      reason: "body_ai_consent_required",
    });
    expect(sent).toHaveLength(1);
    const all = sentToAi(sent);
    for (const value of ["75.0", "74.2", "73.4"]) {
      expect(all).not.toContain(value);
    }
  });

  it("① 없음: 몸무게 기록 줄과 같은 body_consent_required 사유 (몸 정보 화면 안내), 답 없음", async () => {
    replies([change("2026-12-01")], []);
    const proposal = proposalOf(await first("이번 달 몸무게 얼마나 빠졌어?"));
    expect(proposal.answer).toBeNull();
    expect(proposal.notes).toMatchObject([
      {
        reason: "body_consent_required",
        screen: "settings",
        actionType: "record_weight",
      },
    ]);
  });
});

describe("기능을 알리지 않은 요청 (빌드 8 전 앱·몸 정보 기능 없음)", () => {
  it("body_info가 없으면 도구가 없고, 불러도 숫자 답이 생기지 않는다", async () => {
    await agree("both");
    await insertDecemberManual();
    replies([change("2026-12-01")], []);
    const proposal = proposalOf(
      await first("이번 달 얼마나 빠졌어?", [CONVERSATION_FEATURE]),
    );
    const tools = (sent[0] as unknown as { tools: { name: string }[] }).tools;
    expect(tools.map((tool) => tool.name)).not.toContain(
      "answer_weight_change",
    );
    expect(proposal.answer).toBeNull();
  });

  it("body_info가 있으면 도구 목록 맨 뒤에 있다 (앞 도구들의 캐시 앞부분 그대로)", async () => {
    await agree("both");
    replies([]);
    await first("안녕");
    const tools = (sent[0] as unknown as { tools: { name: string }[] }).tools;
    expect(tools.at(-1)?.name).toBe("answer_weight_change");
  });
});
