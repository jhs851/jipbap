import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  insertBodyInfo,
  insertBodyProfileRow,
  insertWeightRows,
} from "../../../data/testing/body-rows.ts";
import { setUpRouteTestDatabase } from "../../../data/testing/route-test-database.ts";
import { sentToAi } from "../../../data/testing/sent-to-ai.ts";
import { BODY_INFO_FEATURE } from "../../../domain/assistant-body-action.ts";
import { CONVERSATION_FEATURE } from "../../../domain/conversation.ts";
import { apiRequest, jsonRequest } from "../_shared/testing/route-request.ts";
import { type Call, createTalkKit } from "../_shared/testing/talk-kit.ts";

/*
 * 묶음 바 B3-66 (대화 하루 기준 줄의 기초대사량 숫자)과 B3-62 (몸무게 기록이 없을 때도 지금 몸무게를 되묻기). 서버, 가짜 AI.
 * docs/api-v3.md 14.1·14.2, design-v3 56장. 숫자는 묶음 나 머리의 "계산 예"(오늘 2026-12-07)와 같다: 계산 예 가의 기초대사량 1,673.75.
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
const recommendationRoute = await import(
  "../body-profile/recommendation/route.ts"
);
const settingsRoute = await import("../settings/route.ts");

const TODAY = "2026-12-07";
const FEATURES = [CONVERSATION_FEATURE, BODY_INFO_FEATURE];

const test = setUpRouteTestDatabase({ today: TODAY });
const kit = createTalkKit({
  askModel,
  routes: {
    propose: proposeRoute,
    message: messageRoute,
    apply: applyRoute,
  },
  today: TODAY,
  features: FEATURES,
});
const { replies, toolResultsIn, first, say, proposalOf, apply, sent } = kit;

beforeEach(async () => {
  askModel.mockReset();
  await test.enableAi();
});

const recalc: Call = { name: "propose_recalculate_daily_standard", input: {} };
const ask = (question: string): Call => ({
  name: "ask_clarification",
  input: { question },
});
const recordWeight = (weightKg: number): Call => ({
  name: "propose_record_weight",
  input: { date: TODAY, weightKg, skeletalMuscleKg: null },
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

async function recommendation() {
  return (
    await recommendationRoute.GET(
      apiRequest("GET", "/api/body-profile/recommendation", kit.headers),
    )
  ).json();
}

async function standard() {
  const { view } = await (
    await settingsRoute.GET(apiRequest("GET", "/api/settings"))
  ).json();
  return { kcal: view.dailyKcal, proteinG: view.dailyProteinG };
}

// ── B3-66 ───────────────────────────────────────────────────────────────

describe("B3-66 1번: 하루 기준 줄에 기초대사량 숫자(bmrKcal)와 출처, 몸 정보 화면 추천과 같은 계산", () => {
  it("계산값: 계산 예 가(175 cm·75 kg·1991년생 남자) → bmrKcal 1,673.75, bmrSource calculated. GET 추천의 bmr과 같다", async () => {
    await agree("both");
    await insertBodyProfileRow(test.db, test.userId);
    await insertWeightRows(test.db, test.userId, [
      { date: TODAY, weightKg: 75, source: "manual" },
    ]);
    replies([recalc], []);
    const { lines } = proposalOf(await first("기준 다시 계산해 줘"));
    const official = await recommendation();
    expect(official.view.bmr).toEqual({
      kcal: 1673.75,
      source: "calculated",
    });
    expect(lines[0]?.preview.outcome).toMatchObject({
      ok: true,
      standard: { bmrSource: "calculated", bmrKcal: 1673.75 },
    });
    // below_bmr 경고가 없는 경우 (2,140 > 1,673.75)
    expect(lines[0]?.preview.action).toEqual({
      type: "apply_daily_standard",
      kcal: 2140,
      proteinG: 150,
    });
  });

  it("넣은 값: 넣은 기초대사량 1,450 → bmrKcal 1,450, bmrSource entered", async () => {
    await agree("both");
    await insertBodyProfileRow(test.db, test.userId, {
      bmrKcal: 1450,
      bmrMeasuredOn: "2026-12-01",
      bmrWeightKg: 75,
    });
    await insertWeightRows(test.db, test.userId, [
      { date: TODAY, weightKg: 75, source: "manual" },
    ]);
    replies([recalc], []);
    const { lines } = proposalOf(await first("기준 다시 계산해 줘"));
    expect(lines[0]?.preview.outcome).toMatchObject({
      ok: true,
      standard: { bmrSource: "entered", bmrKcal: 1450 },
    });
    expect((await recommendation()).view.bmr).toEqual({
      kcal: 1450,
      source: "entered",
    });
  });

  it("below_bmr 경고가 있는 줄(계산 예 라, 감량 5 kg / 5주 → 1,460)에도 같은 숫자가 함께 온다", async () => {
    await agree("both");
    await insertBodyProfileRow(test.db, test.userId, {
      goalWeeks: 5,
      goalTargetDate: "2027-01-11",
    });
    await insertWeightRows(test.db, test.userId, [
      { date: TODAY, weightKg: 75, source: "manual" },
    ]);
    replies([recalc], []);
    const { lines } = proposalOf(await first("기준 다시 계산해 줘"));
    expect(lines[0]?.preview.action).toMatchObject({ kcal: 1460 });
    expect(lines[0]?.preview.outcome).toMatchObject({
      standard: { bmrKcal: 1673.75, warnings: ["below_bmr"] },
    });
  });
});

describe("B3-66 2번: 기초대사량 숫자는 AI로 가지 않는다. 건강 앱 규칙(numbersShownToUserOnly)은 그대로", () => {
  it("직접 값으로 계산: AI가 받은 도구 결과·다음 턴에 기초대사량이 없다 (칼로리·단백질은 지금처럼 간다)", async () => {
    await agree("both");
    await insertBodyProfileRow(test.db, test.userId);
    await insertWeightRows(test.db, test.userId, [
      { date: TODAY, weightKg: 75, source: "manual" },
    ]);
    replies([ask("무엇을 할까요?")], [recalc], []);
    const started = await first("음");
    const { conversationId } = kit.clarificationOf(started);
    const reply = await say(conversationId, "기준 다시 계산해 줘");
    expect(proposalOf(reply).lines[0]?.preview.outcome).toMatchObject({
      standard: { bmrKcal: 1673.75 },
    });
    expect(toolResultsIn(2)).toEqual([
      {
        ok: true,
        action: {
          type: "apply_daily_standard",
          kcal: 2140,
          proteinG: 150,
          warnings: [],
          goalReached: false,
        },
      },
    ]);
    // 다음 턴에 다시 보내는 앞 턴의 줄에도 없다
    replies([], []);
    await say(conversationId, "고마워");
    const all = sentToAi(sent);
    expect(all).toContain("2140");
    expect(all).not.toContain("1673");
    // 도구 정의(몸 정보 저장의 입력 칸 bmrKcal)를 빼고 주고받은 글만 본다
    expect(sentToAi(sent.map((request) => request.messages))).not.toContain(
      "bmrKcal",
    );
  });

  it("지금 몸무게가 건강 앱이면 줄에는 bmrKcal이 있고 numbersShownToUserOnly가 참, AI에게는 숫자가 없다", async () => {
    await agree("both");
    await insertBodyInfo(test.db, test.userId, { latest: "health" });
    replies([recalc], []);
    const { lines } = proposalOf(await first("기준 다시 계산해 줘"));
    const outcome = lines[0]?.preview.outcome as {
      standard: { bmrKcal: number; numbersShownToUserOnly: boolean };
    };
    expect(outcome.standard.numbersShownToUserOnly).toBe(true);
    expect(outcome.standard.bmrKcal).toBe(
      (await recommendation()).view.bmr.kcal,
    );
    expect(toolResultsIn(1)).toEqual([
      {
        ok: true,
        action: { type: "apply_daily_standard", numbersShownToUserOnly: true },
      },
    ]);
    expect(sentToAi(sent)).not.toContain(String(outcome.standard.bmrKcal));
  });

  it("새 칸이 와도 적용은 지금처럼 된다 (적용 본문에는 action·basis만 간다)", async () => {
    await agree("both");
    await insertBodyProfileRow(test.db, test.userId);
    await insertWeightRows(test.db, test.userId, [
      { date: TODAY, weightKg: 75, source: "manual" },
    ]);
    replies([recalc], []);
    const { lines } = proposalOf(await first("기준 다시 계산해 줘"));
    expect((await apply(lines)).body).toEqual({ ok: true, applied: 1 });
    expect(await standard()).toEqual({ kcal: 2140, proteinG: 150 });
  });
});

// ── B3-62 ───────────────────────────────────────────────────────────────

describe("B3-62 1번: 몸무게 기록이 하나도 없으면 AI가 지금 몸무게를 되묻고, 답을 받으면 두 줄", () => {
  it("도구 설명이 no_current_weight를 stale_weight와 같이 되묻게 한다", async () => {
    await agree("both");
    replies([]);
    await first("음");
    const tool = sent[0]?.tools.find(
      (item) => item.name === "propose_recalculate_daily_standard",
    );
    expect(tool?.description).toContain(
      "stale_weight(지금 몸무게가 오래됨)와 no_current_weight(몸무게 기록이 하나도 없음)면 ask_clarification으로 지금 몸무게를 묻는다",
    );
    expect(tool?.description).not.toContain(
      "no_body_profile·no_current_weight",
    );
  });

  it("기록 없음 → no_current_weight를 AI가 받아 되묻고 → '73킬로' → 몸무게 기록 + 그 몸무게로 계산한 하루 기준", async () => {
    await agree("both");
    await insertBodyProfileRow(test.db, test.userId);
    replies(
      [recalc],
      [ask("지금 몸무게가 몇 kg인가요?")],
      [recordWeight(73), recalc],
      [],
    );
    const started = await first("기준 다시 계산해 줘");
    const { question, conversationId } = kit.clarificationOf(started);
    expect(question).toBe("지금 몸무게가 몇 kg인가요?");
    expect(toolResultsIn(1)).toEqual([
      { ok: false, reason: "no_current_weight" },
    ]);
    const reply = await say(conversationId, "73킬로");
    const { lines, notes } = proposalOf(reply);
    expect(notes).toEqual([]);
    expect(lines.map((line) => line.preview.action.type)).toEqual([
      "record_weight",
      "apply_daily_standard",
    ]);
    // 확인 전에는 아무것도 저장되지 않았다
    expect((await recommendation()).reason).toBe("no_current_weight");
    expect((await apply(lines, conversationId)).body).toEqual({
      ok: true,
      applied: 2,
    });
    const after = await recommendation();
    expect(after.view.currentWeight).toEqual({
      date: TODAY,
      weightKg: 73,
      source: "manual",
    });
    expect(lines[1]?.preview.action).toEqual({
      type: "apply_daily_standard",
      kcal: after.view.kcal,
      proteinG: after.view.proteinG,
    });
  });
});

describe("B3-62 2번: 되물음에 범위 밖 답이면 줄을 만들지 않는다. AI는 끝내지 않고 다시 묻는다 (실제 AI 확인 뒤 리더십 결정, 2026-12-11)", () => {
  it("도구 설명이 범위 밖 몸무게(invalid_input)에서 끝내지 말고 다시 묻게 한다", async () => {
    await agree("both");
    replies([]);
    await first("음");
    const weightTool = sent[0]?.tools.find(
      (item) => item.name === "propose_record_weight",
    );
    expect(weightTool?.description).toContain(
      "결과가 invalid_input(weightKg out_of_range 등, 받는 범위 30~300 kg 밖)이면 값을 짐작해 고치지 않고, 끝내지도 않는다: ask_clarification으로 지금 몸무게를 다시 묻는다(범위를 함께 알린다).",
    );
    const standardTool = sent[0]?.tools.find(
      (item) => item.name === "propose_recalculate_daily_standard",
    );
    expect(standardTool?.description).toContain(
      "물어서 받은 답이 몸무게가 아니거나 함께 부른 몸무게 기록이 invalid_input이면 끝내지 말고 다시 묻는다.",
    );
  });

  it("'25킬로' → AI가 invalid_input을 받고 다시 물음 → 줄 없이 되묻기, 아무것도 저장 안 됨 → '73킬로'로 두 줄", async () => {
    await agree("both");
    await insertBodyProfileRow(test.db, test.userId);
    replies(
      [recalc],
      [ask("지금 몸무게는요?")],
      [recordWeight(25), recalc],
      [ask("몸무게는 30~300 kg 사이로 알려 주세요. 지금 몇 kg인가요?")],
      [recordWeight(73), recalc],
      [],
    );
    const { conversationId } = kit.clarificationOf(
      await first("기준 다시 계산해 줘"),
    );
    const again = await say(conversationId, "25킬로");
    expect(toolResultsIn(3)).toMatchObject([
      { ok: false, reason: "invalid_input" },
      { ok: false, reason: "no_current_weight" },
    ]);
    expect(again.body.clarification).toEqual({
      question: "몸무게는 30~300 kg 사이로 알려 주세요. 지금 몇 kg인가요?",
    });
    expect((await recommendation()).reason, "아무것도 저장되지 않았다").toBe(
      "no_current_weight",
    );
    const { lines, notes } = proposalOf(await say(conversationId, "73킬로"));
    expect(notes).toEqual([]);
    expect(lines.map((line) => line.preview.action.type)).toEqual([
      "record_weight",
      "apply_daily_standard",
    ]);
  });

  it("그래도 AI가 다시 묻지 않고 끝내면 지금 거절 규칙과 같은 사유다: '25킬로'(30.0~300.0 밖) → record_weight의 invalid_input(weightKg out_of_range), 하루 기준은 no_current_weight. 줄 없음", async () => {
    await agree("both");
    await insertBodyProfileRow(test.db, test.userId);
    replies(
      [recalc],
      [ask("지금 몸무게는요?")],
      [recordWeight(25), recalc],
      [],
    );
    const { conversationId } = kit.clarificationOf(
      await first("기준 다시 계산해 줘"),
    );
    const { lines, notes } = proposalOf(await say(conversationId, "25킬로"));
    expect(lines).toEqual([]);
    expect(notes).toMatchObject([
      {
        reason: "invalid_input",
        actionType: "record_weight",
        fieldErrors: [{ field: "weightKg", code: "out_of_range" }],
      },
      { reason: "no_current_weight", actionType: "recalculate_daily_standard" },
    ]);
  });

  it("숫자가 아닌 답이면 AI는 몸무게 도구를 부를 수 없다(weightKg는 숫자). 다시 되물으면 줄 없이 되묻기다", async () => {
    await agree("both");
    await insertBodyProfileRow(test.db, test.userId);
    replies(
      [recalc],
      [ask("지금 몸무게는요?")],
      [ask("몸무게를 숫자로 알려 주세요. 예: 73킬로")],
    );
    const { conversationId } = kit.clarificationOf(
      await first("기준 다시 계산해 줘"),
    );
    const again = await say(conversationId, "몰라");
    expect(again.body.clarification).toEqual({
      question: "몸무게를 숫자로 알려 주세요. 예: 73킬로",
    });
    expect((await recommendation()).reason, "아무것도 저장되지 않았다").toBe(
      "no_current_weight",
    );
  });
});

describe("B3-62 3·4번: ② 동의가 없으면 지금과 같다 — 턴 전체가 body_ai_consent_required, no_current_weight 사유는 오지 않는다", () => {
  it("① 있음·② 없음·기록 없음: 200 body_ai_consent_required이고 되묻지 않는다. AI는 한 번만 불렸다", async () => {
    await agree("storage");
    await insertBodyProfileRow(test.db, test.userId);
    replies([recalc], [ask("지금 몸무게는요?")]);
    const result = await first("기준 다시 계산해 줘");
    expect(result.status).toBe(200);
    expect(result.body).toEqual({
      ok: false,
      reason: "body_ai_consent_required",
    });
    expect(sent).toHaveLength(1);
  });

  it("AI가 되묻지 않고 사유를 그대로 두면 no_current_weight가 남는 길로 온다 (B3-62 앞 서버와 같은 모양)", async () => {
    await agree("both");
    await insertBodyProfileRow(test.db, test.userId);
    replies([recalc], []);
    const { lines, notes } = proposalOf(await first("기준 다시 계산해 줘"));
    expect(lines).toEqual([]);
    expect(notes).toMatchObject([
      { reason: "no_current_weight", actionType: "recalculate_daily_standard" },
    ]);
  });
});
