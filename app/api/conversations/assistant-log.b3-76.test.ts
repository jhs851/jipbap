import http from "node:http";
import type { AddressInfo } from "node:net";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { recordAiUsage } from "../../../data/ai-usage.ts";
import { AssistantModelError } from "../../../data/assistant/proposal.ts";
import {
  countAssistantLogs,
  insertAssistantLogConsent,
  readAiUsageIds,
  readAssistantLogs,
  readTurnNumbers,
} from "../../../data/testing/assistant-log-rows.ts";
import {
  type RouteTestUser,
  setUpRouteTestDatabase,
} from "../../../data/testing/route-test-database.ts";
import type { UserId } from "../../../domain/account.ts";
import { BODY_INFO_FEATURE } from "../../../domain/assistant-body-action.ts";
import { MASKED } from "../../../domain/assistant-log.ts";
import { CONVERSATION_FEATURE } from "../../../domain/conversation.ts";
import type { RecipeDraftModelOutput } from "../../../domain/recipe-draft.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../_shared/testing/route-request.ts";

/*
 * B3-76 말로 시키기 기록 남기기 (서버, 가짜 AI). 설계 docs/api-v3.md 19.1~19.3.
 * 실제 route.ts를 부르고 기록 표(assistant_logs)를 읽어 본다. 실제 Claude는 부르지 않는다.
 * 문장은 모두 지어낸 것이다(★24). 기록 동의 문구 버전은 D3-38 전이라 버전 모듈을 바꿔 끼워 "v1"을 받게 한다(B3-75 테스트와 같다).
 */

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const askModel = vi.hoisted(() => vi.fn());
vi.mock("../../../data/ai/assistant-model.ts", () => ({
  askClaudeAssistant: askModel,
}));

const askRecipeModel = vi.hoisted(() => vi.fn());
vi.mock("../../../data/ai/recipe-draft-model.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  askClaudeRecipeDraft: askRecipeModel,
}));

const askJudge = vi.hoisted(() => vi.fn());
vi.mock("../../../data/ai/menu-dislike-judge.ts", () => ({
  askClaudeMenuJudgeFor: () => askJudge,
}));

// 사진 판독·싫어하는 재료 검사(11번)는 Claude 클라이언트를 바꿔 끼운다
const claude = vi.hoisted(() => ({ parse: vi.fn() }));
vi.mock("../../../data/ai/claude.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  hasAiKey: () => true,
  getClaudeClient: () => ({ messages: { parse: claude.parse } }),
}));

vi.mock("../../../domain/assistant-log-consent-versions.ts", () => ({
  ASSISTANT_LOG_CONSENT_VERSIONS: ["v1"],
  ASSISTANT_LOG_CONSENT_VERSION: "v1",
  ASSISTANT_LOG_CONSENT_E2E_VERSION: "e2e-test",
}));

vi.mock("../../../domain/body-consent-versions.ts", () => ({
  BODY_STORAGE_CONSENT_VERSIONS: ["v1"],
  BODY_AI_CONSENT_VERSIONS: ["v1"],
  BODY_CONSENT_E2E_VERSION: "e2e-test",
  BODY_STORAGE_CONSENT_VERSION: "v1",
  BODY_AI_CONSENT_VERSION: "v1",
}));

const { POST: proposeRoute } = await import("../assistant/proposals/route.ts");
const { POST: messageRoute } = await import(
  "./[conversationId]/messages/route.ts"
);
const logConsentRoute = await import("../me/assistant-log-consent/route.ts");
const storageRoute = await import("../me/body-storage-consent/route.ts");
const bodyAiRoute = await import("../me/body-ai-consent/route.ts");
const weightRoute = await import("../weight-records/[date]/route.ts");
const photoRoute = await import("../ingredients/nutrition-photo/route.ts");
const aiConsentRoute = await import("../me/ai-consent/route.ts");
const dislikedCheckRoute = await import("../recipes/disliked-check/route.ts");
const { proposeFirstSentence } = await import(
  "../../../data/assistant/conversation-turn.ts"
);
const { createSundayDraft } = await import("../../../data/sunday-draft.ts");

const TODAY = "2027-01-04"; // 월요일
const FEATURES = [CONVERSATION_FEATURE, BODY_INFO_FEATURE];

const test = setUpRouteTestDatabase({ today: TODAY });

beforeEach(async () => {
  askModel.mockReset();
  askRecipeModel.mockReset();
  askJudge.mockReset();
  askJudge.mockResolvedValue({ excludedRecipeIds: [] });
  claude.parse.mockReset();
  await test.enableAi();
});

// ── 가짜 AI ─────────────────────────────────────────────────────────────

type Call = { name: string; input: Record<string, unknown> };

/**
 * AI 호출마다 차례로 돌려줄 도구들 (빈 배열이면 도구 없이 끝냄). 여러 요청에 걸쳐 이어진다.
 * 실제 askClaudeAssistant처럼 호출마다 요청 주인의 ai_usage를 한 줄 남긴다(10번).
 */
function replies(...calls: readonly (readonly Call[])[]) {
  let count = 0;
  askModel.mockImplementation(
    async (request: { userId: UserId; usageKind?: "assistant_turn" }) => {
      await recordAiUsage({
        userId: request.userId,
        kind: request.usageKind ?? "assistant",
        model: "fake",
        usage: { input_tokens: 1, output_tokens: 1 },
      });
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
    },
  );
}

const ask = (question: string): Call => ({
  name: "ask_clarification",
  input: { question },
});
const answer = (text: string): Call => ({
  name: "answer_question",
  input: { text },
});

// ── 요청 ────────────────────────────────────────────────────────────────

type Sent = { status: number; body: Record<string, unknown> };

async function send(response: Promise<Response>): Promise<Sent> {
  const done = await response;
  return { status: done.status, body: await done.json() };
}

function headersOf(options: { key?: string; user?: RouteTestUser }) {
  return {
    "X-E2E-Today": TODAY,
    ...(options.key === undefined ? {} : { "Idempotency-Key": options.key }),
    ...(options.user === undefined ? {} : { cookie: options.user.cookie }),
  };
}

function first(
  text: string,
  options: { key?: string; user?: RouteTestUser; features?: string[] } = {},
) {
  return send(
    proposeRoute(
      jsonRequest(
        "POST",
        "/api/assistant/proposals",
        {
          text,
          viewedWeek: TODAY,
          selectedDay: null,
          features: options.features ?? FEATURES,
        },
        headersOf(options),
      ),
    ),
  );
}

function say(conversationId: number, text: string, key?: string) {
  return send(
    messageRoute(
      jsonRequest(
        "POST",
        `/api/conversations/${conversationId}/messages`,
        { text, viewedWeek: TODAY, selectedDay: null, features: FEATURES },
        headersOf({ key }),
      ),
      routeParams({ conversationId: String(conversationId) }),
    ),
  );
}

function conversationIdOf(sent: Sent): number {
  const conversation = sent.body.conversation as { id: number } | undefined;
  if (conversation === undefined) {
    throw new Error(`대화가 아니다: ${JSON.stringify(sent.body)}`);
  }
  return conversation.id;
}

/** X(테스트 주인)가 기록에 동의한다. */
async function agreeToLog(userId: string = test.userId) {
  await insertAssistantLogConsent(test.db, userId, "v1");
}

async function agreeBodyBoth() {
  for (const [route, path] of [
    [storageRoute, "/api/me/body-storage-consent"],
    [bodyAiRoute, "/api/me/body-ai-consent"],
  ] as const) {
    const response = await route.POST(
      jsonRequest("POST", path, { version: "v1" }),
    );
    expect(await response.json()).toEqual({ ok: true });
  }
}

const logsOf = (userId: string = test.userId) =>
  readAssistantLogs(test.db, userId);

async function onlyLog(userId: string = test.userId) {
  const rows = await logsOf(userId);
  expect(rows).toHaveLength(1);
  const [row] = rows;
  if (row === undefined) throw new Error("기록 줄이 없다");
  return row;
}

const POKE_CALLS = [
  [{ name: "read_recipes", input: {} }],
  [
    {
      name: "report_unhandled",
      input: { reason: "not_understood", quote: "포케", screen: null },
    },
  ],
];

// ── 1번 ─────────────────────────────────────────────────────────────────

describe("B3-76 1번: 한 문장 일 하나 → 기록 한 줄", () => {
  it("내 문장, 도구 이름·입력·순서, 서버 결과, 마지막 응답이 한 줄에 남고 앱 응답은 기록이 없을 때와 같다", async () => {
    replies(...POKE_CALLS);
    const withoutLog = await first("목요일 점심 포케 추가");
    expect(await countAssistantLogs(test.db, test.userId)).toBe(0);

    await agreeToLog();
    replies(...POKE_CALLS);
    const withLog = await first("목요일 점심 포케 추가");
    expect(withLog).toEqual(withoutLog);

    const row = await onlyLog();
    expect(row).toMatchObject({
      path: "sentence",
      entry: "first",
      conversationId: null,
      turnNo: null,
      idempotencyKey: null,
      userText: "목요일 점심 포케 추가",
      context: {
        today: TODAY,
        viewedWeek: TODAY,
        selectedDay: null,
        features: FEATURES,
        bodyInfoIncluded: false,
        previousTurns: 0,
      },
      failure: null,
      failureDetail: null,
      // 알림만 부른 응답은 끝내는 도구가 아니라 결과를 돌려주고 한 번 더 부른다(도구 없이 끝남)
      aiCalls: 3,
      applyState: null,
    });
    expect(row.steps).toEqual([
      {
        call: 1,
        tools: [
          {
            name: "read_recipes",
            input: {},
            result: { ok: true, chars: expect.any(Number) },
          },
        ],
      },
      {
        call: 2,
        tools: [
          {
            name: "report_unhandled",
            input: { reason: "not_understood", quote: "포케", screen: null },
            result: { ok: true },
          },
        ],
      },
      { call: 3, tools: [] },
    ]);
    expect(row.reply).toMatchObject({
      kind: "proposal",
      text: null,
      lines: [],
      notes: [{ reason: "not_understood", quote: "포케" }],
    });
    // 읽은 값(레시피 목록)은 남기지 않는다
    expect(JSON.stringify(row.steps)).not.toContain("kcal");
    expect(row.promptRef).toEqual({
      commit: null,
      assistantPromptHash: expect.stringMatching(/^[0-9a-f]{12}$/),
      draftPromptHash: null,
    });
    expect(row.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("빌드 8처럼 features 없는 요청(v2 길)도 한 줄 남는다", async () => {
    await agreeToLog();
    replies(...POKE_CALLS);
    await first("목요일 점심 포케 추가", { features: [] });
    expect(await onlyLog()).toMatchObject({
      path: "sentence",
      context: { features: [] },
      aiCalls: 3,
    });
  });
});

// ── 2번 ─────────────────────────────────────────────────────────────────

describe("B3-76 2번: 되묻기로 이어지는 3턴 대화", () => {
  it("턴마다 한 줄씩 3줄, 대화 번호·턴 번호로 이어지고 앞 턴 원문은 없다", async () => {
    await agreeToLog();
    replies(
      [ask("언제 외식할까요?")],
      [ask("점심인가요 저녁인가요?")],
      [answer("알겠어요. 다음에 다시 말해 주세요.")],
    );
    const started = await first("다음 주에 외식 한 번 넣어 줘", {
      key: "key-turn-1",
    });
    const id = conversationIdOf(started);
    await say(id, "수요일이요", "key-turn-2");
    await say(id, "저녁이요", "key-turn-3");

    const rows = await logsOf();
    expect(
      rows.map((row) => [
        row.path,
        row.entry,
        row.conversationId,
        row.turnNo,
        row.idempotencyKey,
        row.userText,
        (row.context as { previousTurns: number }).previousTurns,
        (row.reply as { kind: string }).kind,
      ]),
    ).toEqual([
      [
        "conversation",
        "first",
        id,
        1,
        "key-turn-1",
        "다음 주에 외식 한 번 넣어 줘",
        0,
        "clarification",
      ],
      [
        "conversation",
        "continue",
        id,
        2,
        "key-turn-2",
        "수요일이요",
        1,
        "clarification",
      ],
      [
        "conversation",
        "continue",
        id,
        3,
        "key-turn-3",
        "저녁이요",
        2,
        "answer",
      ],
    ]);
    // 앞 턴의 문장·되묻기 글은 뒤 줄에 없다 (B3-74 2번)
    const third = JSON.stringify(rows[2]);
    expect(third).not.toContain("다음 주에 외식");
    expect(third).not.toContain("수요일이요");
    expect(third).not.toContain("언제 외식할까요");
    expect(await readTurnNumbers(test.db, id)).toEqual([1, 2, 3]);
  });
});

// ── 3번 ─────────────────────────────────────────────────────────────────

const DRAFT_OUTPUT: RecipeDraftModelOutput = {
  isRecipe: true,
  slot: "dinner",
  name: "닭갈비 + 밥",
  mainProtein: "chicken",
  servings: 1,
  ingredients: [
    {
      name: "닭다리살",
      amount: 200,
      unit: "g",
      category: "protein",
      coupangQuery: "닭다리살 정육",
      nutrition: { kcal: 160, proteinG: 18, carbG: 0, fatG: 9.5 },
    },
    {
      name: "고추장",
      amount: null,
      unit: null,
      category: "veg_seasoning",
      coupangQuery: "고추장",
      nutrition: null,
    },
  ],
  excludedIngredients: [],
  steps: "1. 닭을 굽는다.\n2. 양념을 넣는다.",
  otherRequests: false,
};

describe("B3-76 3번: 레시피 초안", () => {
  it("글 초안: 초안 이름·재료 줄·notes가 남고 만드는 법은 글자 수만 남는다", async () => {
    await agreeToLog();
    replies([
      {
        name: "propose_recipe_draft",
        input: { source: "pasted_text", menu: null, otherRequests: false },
      },
    ]);
    askRecipeModel.mockResolvedValue(structuredClone(DRAFT_OUTPUT));
    const text = "닭갈비 레시피: 닭다리살 200g, 고추장 조금";
    const result = await first(text);
    expect(result.body).toMatchObject({ ok: true, recipeDraft: {} });

    const row = await onlyLog();
    expect(row).toMatchObject({
      path: "recipe_draft",
      conversationId: null,
      userText: text,
      aiCalls: 2,
      reply: { kind: "recipe_draft", text: null },
      failure: null,
    });
    expect(row.draft).toMatchObject({
      source: "text",
      menu: null,
      link: null,
      result: {
        ok: true,
        name: "닭갈비 + 밥",
        slot: "dinner",
        notes: { newIngredientNames: ["닭다리살"] },
        stepsChars: [..."1. 닭을 굽는다.\n2. 양념을 넣는다."].length,
      },
    });
    // 새 재료는 이름·분량·단위, 기존 재료(시드의 고추장 등)는 재료 번호·분량
    const lines = (row.draft as { result: { lines: unknown[] } }).result.lines;
    expect(lines[0]).toEqual({
      name: "닭다리살",
      amount: 200,
      unit: "g",
      ingredientId: null,
    });
    expect(lines[1]).toEqual({
      name: null,
      amount: null,
      unit: null,
      ingredientId: expect.any(Number),
    });
    expect(JSON.stringify(row.draft)).not.toContain("양념을 넣는다");
    expect(row.steps).toEqual([
      {
        call: 1,
        tools: [
          {
            name: "propose_recipe_draft",
            input: { source: "pasted_text", menu: null, otherRequests: false },
            result: { ok: true },
          },
        ],
      },
    ]);
    expect(row.promptRef).toMatchObject({
      draftPromptHash: expect.stringMatching(/^[0-9a-f]{12}$/),
    });
  });

  describe("링크 초안 (시험 서버)", () => {
    let server: http.Server;
    let port = 0;
    const PAGE_BODY = "닭갈비 본문 비밀 문장";

    beforeAll(async () => {
      server = http.createServer((_request, response) => {
        response.setHeader("Content-Type", "text/html; charset=utf-8");
        response.end(`<p>${PAGE_BODY}</p><p>닭다리살 200g</p>`);
      });
      await new Promise<void>((resolve) =>
        server.listen(0, "127.0.0.1", resolve),
      );
      port = (server.address() as AddressInfo).port;
    });

    afterAll(async () => {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    });

    const fetchOptions = () => ({
      resolve: async () => [{ address: "127.0.0.1", family: 4 as const }],
      allowForTest: (address: string, target: number) =>
        address === "127.0.0.1" && target === port,
    });

    it("주소와 읽기 결과·글자 수만 남고 본문은 없다", async () => {
      await agreeToLog();
      const url = `http://recipes.test:${port}/dakgalbi`;
      await proposeFirstSentence(
        {
          text: `이거 추가 ${url}`,
          viewedWeek: TODAY,
          selectedDay: null,
          features: FEATURES,
        },
        {
          userId: test.userId,
          today: TODAY,
          idempotencyKey: null,
          db: test.db,
          askModel,
          askRecipeModel: async () => structuredClone(DRAFT_OUTPUT),
          fetchOptions: fetchOptions(),
        },
      );
      const row = await onlyLog();
      expect(row).toMatchObject({ path: "recipe_draft", aiCalls: 1 });
      expect(row.draft).toMatchObject({
        source: "link",
        link: { url, ok: true, reason: null, chars: expect.any(Number) },
        result: { ok: true, name: "닭갈비 + 밥" },
      });
      expect(JSON.stringify(row)).not.toContain(PAGE_BODY);
      expect(askModel).not.toHaveBeenCalled();
    });

    it("막힌 주소면 읽기 실패 사유가 남는다", async () => {
      await agreeToLog();
      const url = `http://recipes.example.com:${port}/`;
      await proposeFirstSentence(
        { text: url, viewedWeek: TODAY, selectedDay: null, features: FEATURES },
        {
          userId: test.userId,
          today: TODAY,
          idempotencyKey: null,
          db: test.db,
          askModel,
          fetchOptions: {
            resolve: async () => [{ address: "127.0.0.1", family: 4 }],
          },
        },
      );
      const row = await onlyLog();
      expect(row.draft).toEqual({
        source: "link",
        menu: null,
        link: { url, ok: false, reason: "blocked_address", chars: null },
        result: { ok: false, reason: "blocked_address" },
      });
      expect(row.aiCalls).toBe(0);
    });
  });
});

// ── 새 메뉴 추천 ──────────────────────────────────────────────────────────

describe("B3-76 (19.1): 대화 안의 새 메뉴 추천", () => {
  it("추천은 menu_recommendation 줄, 도구 결과에 보인 것·뺀 것·판정이 남고 판정 호출도 센다", async () => {
    await agreeToLog();
    await test.db.execute(
      `update settings set disliked_ingredients = '오이' where user_id = '${test.userId}'`,
    );
    const tofu = {
      name: "두부 버섯 덮밥",
      meal: "lunch_dinner",
      reason: "두부 평가가 좋아 두부를 덮밥으로 먹어 보는 메뉴입니다.",
      ingredients: ["두부", "표고버섯", "현미밥"],
    };
    const cucumber = {
      name: "오이 냉국 + 밥",
      meal: "lunch",
      reason: "여름 메뉴가 적어 골랐습니다.",
      ingredients: ["오이", "현미밥"],
    };
    askJudge.mockResolvedValue({ excludedRecipeIds: [2] });
    replies([
      { name: "propose_new_menus", input: { menus: [tofu, cucumber] } },
    ]);
    const result = await first("새로운 메뉴 추천해 줘");
    expect(result.body).toMatchObject({ ok: true, clarification: {} });

    const row = await onlyLog();
    expect(row).toMatchObject({
      path: "conversation",
      turnNo: 1,
      reply: { kind: "menu_recommendation" },
    });
    expect(row.steps).toEqual([
      {
        call: 1,
        tools: [
          {
            name: "propose_new_menus",
            input: { menus: [tofu, cucumber] },
            result: {
              shown: ["두부 버섯 덮밥"],
              dropped: ["오이 냉국 + 밥"],
              judged: "ok",
            },
          },
        ],
      },
    ]);
    expect(row.aiCalls).toBe(2);
  });
});

// ── 4번 ─────────────────────────────────────────────────────────────────

describe("B3-76 4번: AI 실패도 한 줄", () => {
  it("가짜 AI 시간 초과: ai_failed와 sdk_timeout, 걸린 시간이 남는다", async () => {
    await agreeToLog();
    askModel.mockRejectedValue(
      new AssistantModelError("시간 초과", "sdk_timeout"),
    );
    const result = await first("목요일 점심 포케 추가");
    expect(result.body).toEqual({ ok: false, reason: "ai_failed" });
    const row = await onlyLog();
    expect(row).toMatchObject({
      path: "sentence",
      failure: "ai_failed",
      failureDetail: "sdk_timeout",
      aiCalls: 1,
      reply: null,
      steps: [],
    });
    expect(row.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("too_many_steps: 네 번 모두 도구를 부르면 실패 줄, 네 호출의 도구가 남는다", async () => {
    await agreeToLog();
    const read: Call = { name: "read_recipes", input: {} };
    replies([read], [read], [read], [read]);
    const result = await first("목요일 점심 포케 추가");
    expect(result.body).toEqual({ ok: false, reason: "too_many_steps" });
    const row = await onlyLog();
    expect(row).toMatchObject({
      failure: "too_many_steps",
      failureDetail: null,
      aiCalls: 4,
    });
    expect((row.steps as unknown[]).length).toBe(4);
  });

  it("이어 말하기의 실패: 시도한 턴 번호로 남고 대화 턴은 지금처럼 남지 않는다", async () => {
    await agreeToLog();
    replies([ask("언제요?")]);
    const id = conversationIdOf(await first("외식 넣어 줘"));
    askModel.mockReset();
    askModel.mockRejectedValue(new AssistantModelError("연결", "connection"));
    const result = await say(id, "수요일이요");
    expect(result.body).toEqual({ ok: false, reason: "ai_failed" });

    const rows = await logsOf();
    expect(
      rows.map((row) => [row.turnNo, row.failure, row.failureDetail]),
    ).toEqual([
      [1, null, null],
      [2, "ai_failed", "connection"],
    ]);
    expect(await readTurnNumbers(test.db, id)).toEqual([1]);
  });

  it("서버 예외: server_error 줄을 남기고 응답은 지금처럼 500이다", async () => {
    await agreeToLog();
    askModel.mockRejectedValue(new Error("예상 못 한 오류"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await first("목요일 점심 포케 추가");
    expect(result.status).toBe(500);
    expect(await onlyLog()).toMatchObject({
      failure: "server_error",
      failureDetail: "exception",
    });
  });
});

// ── 5번 ─────────────────────────────────────────────────────────────────

describe("B3-76 5번: 같은 Idempotency-Key로 다시 보냄", () => {
  it("첫 문장의 되묻기와 이어 말하기 턴을 같은 키로 다시 받으면 기록이 늘지 않는다", async () => {
    await agreeToLog();
    replies([ask("언제요?")], [ask("점심인가요?")]);
    const started = await first("외식 넣어 줘", { key: "replay-key-1" });
    const id = conversationIdOf(started);
    expect(await first("외식 넣어 줘", { key: "replay-key-1" })).toEqual(
      started,
    );
    const said = await say(id, "수요일이요", "replay-key-2");
    expect(await say(id, "수요일이요", "replay-key-2")).toEqual(said);

    expect(await countAssistantLogs(test.db, test.userId)).toBe(2);
    expect(askModel).toHaveBeenCalledTimes(2);
  });
});

// ── 6번 ─────────────────────────────────────────────────────────────────

describe("B3-76 6번: 몸 정보 값 가림", () => {
  it('②에 동의한 X의 "73킬로로 기록해 줘": 도구 입력·미리 보기 줄·AI 답에 73이 없고 가림 표시, 내 문장은 그대로', async () => {
    await agreeBodyBoth();
    await agreeToLog();
    replies(
      [
        {
          name: "propose_record_weight",
          input: { date: TODAY, weightKg: 73, skeletalMuscleKg: null },
        },
      ],
      [answer("오늘 몸무게 73 kg 기록 줄을 만들었어요.")],
    );
    const result = await first("73킬로로 기록해 줘");
    expect(JSON.stringify(result.body)).toContain("73");

    const row = await onlyLog();
    expect(row.userText).toBe("73킬로로 기록해 줘");
    // 저장된 몸 정보·몸무게 기록이 아직 없어 문맥에 몸 정보 줄이 없다
    expect(row.context).toMatchObject({ bodyInfoIncluded: false });
    const [record] =
      (row.steps as { tools: { input: unknown; result: unknown }[] }[])[0]
        ?.tools ?? [];
    expect(record?.input).toEqual({
      date: TODAY,
      weightKg: MASKED,
      skeletalMuscleKg: null,
    });
    expect(record?.result).toMatchObject({
      ok: true,
      action: { type: "record_weight", date: TODAY, weightKg: MASKED },
    });
    const reply = row.reply as {
      text: string;
      lines: { action: Record<string, unknown> }[];
    };
    expect(reply.lines[0]?.action).toMatchObject({
      type: "record_weight",
      weightKg: MASKED,
    });
    expect(reply.text).toBe(`오늘 몸무게 ${MASKED} kg 기록 줄을 만들었어요.`);
    const answerStep = (
      row.steps as { tools: { name: string; input: { text?: string } }[] }[]
    )[1]?.tools[0];
    expect(answerStep?.input.text).toBe(
      `오늘 몸무게 ${MASKED} kg 기록 줄을 만들었어요.`,
    );
    expect(
      JSON.stringify([row.steps, row.reply, row.answerCheck, row.draft]),
    ).not.toMatch(/(^|[^0-9])73([^0-9]|$)/);
  });
});

describe("B3-76 6번 (19.2): 문맥에 넣은 몸 정보의 숫자", () => {
  it("저장된 몸무게를 AI가 답 글에 쓰면 그 숫자가 가려지고, 문맥에 몸 정보를 넣었다는 것만 남는다", async () => {
    await agreeBodyBoth();
    const saved = await weightRoute.PUT(
      jsonRequest("PUT", "/api/weight-records/2027-01-03", { weightKg: 71.4 }),
      routeParams({ date: "2027-01-03" }),
    );
    expect(await saved.json()).toEqual({ ok: true });
    await agreeToLog();
    replies([answer("어제 기록은 71.4 kg이에요.")]);
    const result = await first("어제 몸무게 얼마였지?");
    expect(result.body).toMatchObject({
      proposal: { answer: "어제 기록은 71.4 kg이에요." },
    });
    const row = await onlyLog();
    expect(row.context).toMatchObject({ bodyInfoIncluded: true });
    expect(row.reply).toMatchObject({
      kind: "answer",
      text: `어제 기록은 ${MASKED} kg이에요.`,
    });
    expect(JSON.stringify(row)).not.toContain("71.4");
  });
});

// ── 7번 ─────────────────────────────────────────────────────────────────

describe("B3-76 7번: 답 검사가 거른 것", () => {
  it("읽은 값에 없는 숫자로 답을 거르면 사유·숫자·거른 답이 남는다", async () => {
    await agreeToLog();
    replies([answer("이번 주 단백질은 999 g이에요.")]);
    const result = await first("이번 주 단백질 얼마야?");
    expect(result.body).toMatchObject({
      ok: true,
      proposal: { answer: null, notes: [{ reason: "answer_unverified" }] },
    });
    expect((await onlyLog()).answerCheck).toEqual({
      reason: "unverified_numbers",
      numbers: [999],
      text: "이번 주 단백질은 999 g이에요.",
    });
  });
});

// ── 8번 ─────────────────────────────────────────────────────────────────

describe("B3-76 8번: 동의가 없거나 끈 사람은 0줄", () => {
  it("동의 없는 Y와 동의를 끈 X는 같은 요청에도 기록이 0줄이다", async () => {
    const y = await test.signUpApprovedUser("log-y@example.com");
    await test.copyRecipesTo(y.userId, " (Y)");
    await test.enableAi(y.userId);
    replies(...POKE_CALLS, [], ...POKE_CALLS);
    await first("목요일 점심 포케 추가", { user: y });
    expect(await countAssistantLogs(test.db, y.userId)).toBe(0);

    await agreeToLog();
    const off = await logConsentRoute.DELETE(
      apiRequest("DELETE", "/api/me/assistant-log-consent"),
    );
    expect(await off.json()).toEqual({ ok: true });
    await first("목요일 점심 포케 추가");
    expect(await countAssistantLogs(test.db, test.userId)).toBe(0);
    expect(askModel).toHaveBeenCalledTimes(6);
  });
});

// ── 9번 ─────────────────────────────────────────────────────────────────

describe("B3-76 9번: 기록 저장이 실패해도 응답은 그대로", () => {
  it("DB 오류면 응답은 같고, 서버 로그에는 사용자 id·내용 없이 한 줄만", async () => {
    replies(...POKE_CALLS);
    const expected = await first("목요일 점심 포케 추가");

    await agreeToLog();
    // DB 오류 흉내: 기록 표에 넣기를 막는 검사 (기존 줄은 보지 않는다)
    await test.db.execute(
      "alter table assistant_logs add constraint b376_break check (false) not valid",
    );
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      replies(...POKE_CALLS);
      expect(await first("목요일 점심 포케 추가")).toEqual(expected);
    } finally {
      await test.db.execute(
        "alter table assistant_logs drop constraint b376_break",
      );
    }
    expect(await countAssistantLogs(test.db, test.userId)).toBe(0);
    const lines = errors.mock.calls.map((args) => args.map(String).join(" "));
    expect(lines).toEqual([
      expect.stringMatching(/^\[말로 시키기 기록\] 남기지 못했습니다 \(.+\)$/),
    ]);
    expect(lines[0]).not.toContain(test.userId);
    expect(lines[0]).not.toContain("포케");
  });
});

// ── 10번 ────────────────────────────────────────────────────────────────

describe("B3-76 10번: 같은 요청의 ai_usage 줄", () => {
  it("도구 왕복 호출과 초안 호출의 ai_usage 줄 번호가 기록 줄에 있다", async () => {
    await agreeToLog();
    const before = await readAiUsageIds(test.db, test.userId);
    replies(...POKE_CALLS);
    await first("목요일 점심 포케 추가");
    const after = await readAiUsageIds(test.db, test.userId);
    const made = after.filter((id) => !before.includes(id));
    expect(made).toHaveLength(3);
    expect((await onlyLog()).aiUsageIds).toEqual(made);
  });

  it("다른 요청의 사용량 줄은 들지 않는다 (기록이 없는 Y의 요청)", async () => {
    const y = await test.signUpApprovedUser("log-usage-y@example.com");
    await test.copyRecipesTo(y.userId, " (Y)");
    await test.enableAi(y.userId);
    await agreeToLog();
    const before = await readAiUsageIds(test.db, test.userId);
    // 두 요청이 같은 때 돈다 (가짜 AI의 답 순서는 섞일 수 있어 줄 수는 보지 않는다)
    replies(...POKE_CALLS, [], ...POKE_CALLS);
    await Promise.all([
      first("목요일 점심 포케 추가"),
      first("목요일 점심 포케 추가", { user: y }),
    ]);
    const mine = (await readAiUsageIds(test.db, test.userId)).filter(
      (id) => !before.includes(id),
    );
    expect(mine.length).toBeGreaterThan(0);
    expect((await readAiUsageIds(test.db, y.userId)).length).toBeGreaterThan(0);
    expect((await onlyLog()).aiUsageIds.toSorted()).toEqual(mine.toSorted());
  });
});

// ── 11번 ────────────────────────────────────────────────────────────────

describe("B3-76 11번: 사진 판독·일요일 판정·싫어하는 재료 검사는 기록이 없다", () => {
  it("기록에 동의한 X가 세 가지를 해도 기록이 0줄이다 (AI 사용량은 남는다)", async () => {
    await agreeToLog();
    // 사진 판독은 사진이 든 AI 동의 문구(2026-12-11)가 있어야 한다 (B3-70)
    const consent = await aiConsentRoute.POST(
      jsonRequest("POST", "/api/me/ai-consent", { version: "2026-12-11" }),
    );
    expect(await consent.json()).toEqual({ ok: true });
    const usageBefore = (await readAiUsageIds(test.db, test.userId)).length;
    claude.parse.mockResolvedValueOnce({
      stop_reason: "end_turn",
      parsed_output: {
        isNutritionLabel: true,
        kcal: 120,
        carbG: 3,
        proteinG: 24,
        fatG: 1.5,
        basisText: "1회 제공량(1스쿱 30 g)",
        basisWeightAmount: 30,
        basisWeightUnit: "g",
        basisCountAmount: 1,
        basisCountUnit: "스쿱",
      },
      usage: { input_tokens: 1, output_tokens: 1 },
    });
    const photo = await photoRoute.POST(
      jsonRequest(
        "POST",
        "/api/ingredients/nutrition-photo",
        {
          unit: "스쿱",
          photo: {
            mediaType: "image/jpeg",
            base64: Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64"),
          },
        },
        headersOf({}),
      ),
    );
    const photoBody = await photo.json();
    expect(photoBody, JSON.stringify(photoBody)).toMatchObject({ ok: true });

    claude.parse.mockResolvedValueOnce({
      stop_reason: "end_turn",
      parsed_output: { dislikedIngredients: [] },
      usage: { input_tokens: 1, output_tokens: 1 },
    });
    const check = await dislikedCheckRoute.POST(
      jsonRequest("POST", "/api/recipes/disliked-check", {
        ingredients: [
          {
            kind: "new",
            name: "파프리카",
            category: "veg_seasoning",
            unit: "g",
            coupangQuery: null,
            amount: 50,
          },
        ],
      }),
    );
    const checkBody = await check.json();
    expect(checkBody, JSON.stringify(checkBody)).toMatchObject({ ok: true });

    const judge = vi.fn(async () => ({
      ok: true as const,
      excludedRecipeIds: [],
    }));
    await createSundayDraft(test.userId, { judgeDisliked: judge }, test.db, {
      today: "2027-01-10",
    });
    expect(judge).toHaveBeenCalledTimes(1);

    expect(claude.parse).toHaveBeenCalledTimes(2);
    expect((await readAiUsageIds(test.db, test.userId)).length).toBe(
      usageBefore + 2,
    );
    expect(await countAssistantLogs(test.db, test.userId)).toBe(0);
  });
});
