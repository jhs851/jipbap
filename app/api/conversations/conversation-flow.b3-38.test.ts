import { beforeEach, describe, expect, it, vi } from "vitest";
import { beginConversationTurn } from "../../../data/conversations.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../data/testing/route-test-database.ts";
import {
  CONVERSATION_FEATURE,
  CONVERSATION_PENDING_STALE_MS,
} from "../../../domain/conversation.ts";
import type { RecipeDraftModelOutput } from "../../../domain/recipe-draft.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../_shared/testing/route-request.ts";

/*
 * B3-38 되묻기와 이어지는 대화 (서버, 가짜 AI). docs/api-v3.md 8.4~8.7.
 * 실제 route.ts(첫 문장, 이어 말하기, 그만두기, 적용)를 부르고 DB만 메모리 DB로 바꾼다. 실제 Claude는 부르지 않는다.
 * 한 문장 일의 v2 동작은 app/api/assistant/proposals/regression.b3-36.test.ts(스냅숏)가 고정한다 — 이 파일은 바꾸지 않는다.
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

vi.mock("../../../data/assistant/actions.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  newRegenerateSeed: () => 4242,
}));

const { POST: proposeRoute } = await import("../assistant/proposals/route.ts");
const { POST: applyRoute } = await import(
  "../assistant/proposals/apply/route.ts"
);
const { POST: messageRoute } = await import(
  "./[conversationId]/messages/route.ts"
);
const { POST: endRoute } = await import("./[conversationId]/end/route.ts");
const { GET: readRoute } = await import("./[conversationId]/route.ts");

const TODAY = "2026-12-06"; // 일요일. 다음 주 2026-12-07
const NEXT_WEEK = "2026-12-07";
const BANANA_2 = "셰이크 2스쿱 + 바나나";
const STEW = "두부 김치찌개 + 밥";
const DAYS: WeekDays = {
  mon: ["소고기 안심 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
  tue: [STEW, "셰이크 2스쿱 + 사과", "연어 구이 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
  fri: [STEW, "셰이크 2스쿱 + 사과", "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
};
const FEATURES = [CONVERSATION_FEATURE];

const test = setUpRouteTestDatabase({ today: TODAY });

beforeEach(async () => {
  askModel.mockReset();
  sent.length = 0;
  await test.enableAi();
  await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
});

// ── 가짜 AI ─────────────────────────────────────────────────────────────

type Call = { name: string; input: Record<string, unknown> };

/**
 * AI 호출마다 차례로 돌려줄 도구들 (빈 배열이면 도구 없이 끝냄). 대화의 여러 턴에 걸쳐 이어진다.
 * 부를 때마다 받은 요청 기록(sent)을 비운다: sentRequest(n)은 이 replies 뒤 n번째 AI 호출이다.
 */
function replies(...calls: readonly (readonly Call[])[]) {
  let count = 0;
  sent.length = 0;
  askModel.mockImplementation(async (request: unknown) => {
    // 루프가 보낸 뒤 메시지 배열에 더 쌓으므로, 받은 그 순간의 모양을 따로 남긴다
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
const eatOut = (date: string, slot: string): Call => ({
  name: "propose_mark_meal_out",
  input: { date, slot, kind: "eat_out" },
});

type SentRequest = {
  tools: { name: string }[];
  messages: { role: string; content: unknown }[];
  usageKind?: string;
};

/** 가짜 AI가 받은 요청들 (받은 순서). replies()로 만든 가짜만 남긴다. */
const sent: SentRequest[] = [];

function sentRequest(index: number): SentRequest {
  const request = sent[index];
  if (request === undefined) throw new Error(`AI 호출 ${index}이 없다`);
  return request;
}

const DAKGALBI = {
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
      nutrition: { kcal: 160, proteinG: 18, carbG: 0, fatG: 9 },
    },
  ],
  excludedIngredients: [],
  otherRequests: false,
  steps: null,
} as RecipeDraftModelOutput;

// ── 요청 ────────────────────────────────────────────────────────────────

type Sent = { status: number; body: Record<string, unknown> };

async function send(response: Promise<Response>): Promise<Sent> {
  const done = await response;
  return { status: done.status, body: await done.json() };
}

function bodyOf(text: string, features: string[] | undefined) {
  return {
    text,
    viewedWeek: NEXT_WEEK,
    selectedDay: null,
    ...(features === undefined ? {} : { features }),
  };
}

function headersOf(options: { key?: string; cookie?: string }) {
  return {
    "X-E2E-Today": TODAY,
    ...(options.key === undefined ? {} : { "Idempotency-Key": options.key }),
    ...(options.cookie === undefined ? {} : { cookie: options.cookie }),
  };
}

function first(
  text: string,
  options: { features?: string[]; key?: string; cookie?: string } = {},
) {
  return send(
    proposeRoute(
      jsonRequest(
        "POST",
        "/api/assistant/proposals",
        bodyOf(text, "features" in options ? options.features : FEATURES),
        headersOf(options),
      ),
    ),
  );
}

function say(
  conversationId: number | string,
  text: string,
  options: { key?: string; cookie?: string } = {},
) {
  return send(
    messageRoute(
      jsonRequest(
        "POST",
        `/api/conversations/${conversationId}/messages`,
        bodyOf(text, FEATURES),
        headersOf(options),
      ),
      routeParams({ conversationId: String(conversationId) }),
    ),
  );
}

function end(conversationId: number, cookie?: string) {
  return send(
    endRoute(
      jsonRequest(
        "POST",
        `/api/conversations/${conversationId}/end`,
        {},
        cookie === undefined ? {} : { cookie },
      ),
      routeParams({ conversationId: String(conversationId) }),
    ),
  );
}

type ProposalLine = { preview: { action: unknown; basis: unknown } };

function linesOf(sent: Sent) {
  const proposal = sent.body.proposal as { lines: ProposalLine[] };
  return proposal.lines.map(({ preview }) => ({
    action: preview.action,
    basis: preview.basis,
  }));
}

function apply(
  sent: Sent,
  conversationId?: number | null,
  options: { cookie?: string } = {},
) {
  return send(
    applyRoute(
      jsonRequest(
        "POST",
        "/api/assistant/proposals/apply",
        {
          lines: linesOf(sent),
          ...(conversationId === undefined ? {} : { conversationId }),
        },
        headersOf(options),
      ),
    ),
  );
}

function conversationIdOf(sent: Sent): number {
  const conversation = sent.body.conversation as { id: number } | undefined;
  if (conversation === undefined) throw new Error("대화가 없다");
  return conversation.id;
}

// ── DB ──────────────────────────────────────────────────────────────────

function lit(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

async function rows(query: string): Promise<Record<string, unknown>[]> {
  return (await test.db.execute(query)).rows as Record<string, unknown>[];
}

/** 대화 중간에 바뀌면 안 되는 표들 (식단·장보기·평가·기억·설정·레시피·재료) (B3-38 4번). 몸 정보 표는 B3-40·41이 더한다. */
async function userData(): Promise<string> {
  const user = lit(test.userId);
  return JSON.stringify({
    plans: await rows(`
      select wp.week_start::text, wp.status, pi.date::text, pi.slot, pi.kind, pi.recipe_id
      from weekly_plans wp join plan_items pi on pi.plan_id = wp.id where wp.user_id = ${user}
      order by 1, 3, 4`),
    checks: await rows(
      `select sc.* from shopping_checks sc join weekly_plans wp on wp.id = sc.plan_id where wp.user_id = ${user} order by 1, 2`,
    ),
    ratings: await rows(
      `select mr.* from meal_ratings mr join weekly_plans wp on wp.id = mr.plan_id where wp.user_id = ${user} order by 1, 2, 3`,
    ),
    remembered: await rows(
      `select * from remembered_meals where user_id = ${user} order by date, slot`,
    ),
    settings: await rows(`select * from settings where user_id = ${user}`),
    recipes: await rows(
      `select * from recipes where user_id = ${user} order by id`,
    ),
    ingredients: await rows(
      `select * from ingredients where user_id = ${user} order by id`,
    ),
  });
}

async function conversationRow(id: number) {
  const [row] = await rows(
    `select state, turn_count, ended_at is not null as ended from conversations where id = ${id}`,
  );
  return row;
}

async function turnRows(id: number) {
  return rows(
    `select turn_no, user_text, reply_kind, reply_text, status, idempotency_key, applied_lines is not null as applied
     from conversation_turns where conversation_id = ${id} order by turn_no`,
  );
}

async function cellKind(date: string, slot: string): Promise<unknown> {
  const [row] = await rows(
    `select pi.kind from plan_items pi join weekly_plans wp on wp.id = pi.plan_id
     where wp.user_id = ${lit(test.userId)} and pi.date = ${lit(date)} and pi.slot = ${lit(slot)}`,
  );
  return row?.kind;
}

/** 되묻기로 대화를 하나 시작한다. */
async function startedConversation(text = "다음 주에 외식 하나 넣어 줘") {
  replies([ask("다음 주 무슨 요일 어느 끼니에 외식할까요?")]);
  const sent = await first(text);
  askModel.mockReset();
  return conversationIdOf(sent);
}

// ── 1번: 한 문장 일 ─────────────────────────────────────────────────────

describe("B3-38 1번: 처음 문장에 할 일 목록이나 답이면 v2와 같고 대화 기록이 없다", () => {
  it("기능을 알린 요청이어도 할 일 목록이면 응답 모양이 v2와 같다 (conversation 칸 없음), 적용도 v2와 같다", async () => {
    replies([eatOut("2026-12-09", "dinner")], []);
    const withFeature = await first("수요일 저녁 외식");
    replies([eatOut("2026-12-09", "dinner")], []);
    const plain = await first("수요일 저녁 외식", { features: [] });
    expect(withFeature).toEqual(plain);
    expect(Object.keys(withFeature.body).sort()).toEqual(["ok", "proposal"]);
    const applied = await apply(withFeature);
    expect(applied.body).toEqual({ ok: true, applied: 2 });
    const [{ n }] = (await rows(
      `select count(*)::int as n from conversations where user_id = ${lit(test.userId)}`,
    )) as { n: number }[];
    expect(n).toBe(0);
  });

  it("기능을 알린 요청은 되묻기 도구를 도구 목록 맨 뒤에 하나 더 받는다 (앞부분은 기능을 알리지 않은 요청과 같다)", async () => {
    replies([]);
    await first("음", { features: [] });
    const plain = sentRequest(0).tools.map((tool) => tool.name);
    askModel.mockReset();
    replies([]);
    await first("음");
    const withFeature = sentRequest(0).tools.map((tool) => tool.name);
    // 묶음 바 B3-69: 되묻기 도구 바로 뒤에 새 메뉴 추천 도구 (되묻기로 돌려주는 도구라 같은 기능에 붙는다, api-v3 14.4)
    expect(withFeature).toEqual([
      ...plain,
      "ask_clarification",
      "propose_new_menus",
    ]);
    expect(plain).not.toContain("ask_clarification");
  });
});

// ── 2·3번: 되묻기, 이어 말하기, 적용 ──────────────────────────────────

describe("B3-38 2·3번: 되묻기 → 이어 말하기 → 할 일 목록 → 확인 한 번으로 적용", () => {
  it("되묻기면 응답 종류가 되묻기이고 대화 번호와 턴 1이 온다. 대화 기록이 생긴다", async () => {
    replies([ask("다음 주 무슨 요일 어느 끼니에 외식할까요?")]);
    const sent = await first("다음 주에 외식 하나 넣어 줘", {
      key: "key-first-0001",
    });
    expect(sent.status).toBe(200);
    expect(sent.body).toEqual({
      ok: true,
      clarification: { question: "다음 주 무슨 요일 어느 끼니에 외식할까요?" },
      conversation: {
        id: expect.any(Number),
        turn: 1,
        maxTurns: 10,
        limitReached: false,
      },
    });
    const id = conversationIdOf(sent);
    expect(await conversationRow(id)).toEqual({
      state: "open",
      turn_count: 1,
      ended: false,
    });
    expect(await turnRows(id)).toEqual([
      {
        turn_no: 1,
        user_text: "다음 주에 외식 하나 넣어 줘",
        reply_kind: "clarification",
        reply_text: "다음 주 무슨 요일 어느 끼니에 외식할까요?",
        status: "done",
        idempotency_key: "key-first-0001",
        applied: false,
      },
    ]);
    // 첫 문장의 AI 호출은 v2처럼 assistant로 남는다 (usageKind 없음)
    expect(sentRequest(0).usageKind).toBeUndefined();
  });

  it("이어 말하면 AI는 앞 턴의 사용자 말과 되묻기 글만 다시 받고(도구 결과 없음, 요약 없음) 턴이 하나 는다. 마지막 목록을 conversationId와 함께 적용하면 식단이 바뀌고 대화가 applied로 끝난다", async () => {
    // 1턴: 설정을 읽은 뒤 되묻기 (읽기 결과는 다음 턴에 다시 가지 않아야 한다)
    replies(
      [{ name: "read_settings", input: {} }],
      [ask("무슨 요일이요?")],
      [eatOut("2026-12-10", "dinner")],
      [],
    );
    const started = await first("다음 주에 외식 하나 넣어 줘");
    const id = conversationIdOf(started);
    expect(started.body.clarification).toEqual({ question: "무슨 요일이요?" });

    const before = await userData();
    const second = await say(id, "목요일 저녁", { key: "key-turn-0002" });
    expect(second.status).toBe(200);
    expect(second.body.conversation).toEqual({
      id,
      turn: 2,
      maxTurns: 10,
      limitReached: false,
    });
    expect(linesOf(second).map((line) => line.action)).toEqual([
      {
        type: "mark_meal_out",
        date: "2026-12-10",
        slot: "dinner",
        kind: "eat_out",
      },
      expect.objectContaining({ type: "regenerate_week" }),
    ]);

    // 2턴의 첫 AI 호출: [user 문맥+문장1, assistant 되묻기1, user 문장2]. 도구 왕복·생각 블록 없이 글자만
    const turn2 = sentRequest(2);
    expect(turn2.usageKind).toBe("assistant_turn");
    expect(turn2.messages).toHaveLength(3);
    expect(turn2.messages[0]?.role).toBe("user");
    expect(String(turn2.messages[0]?.content)).toMatch(
      /\n\n문장: 다음 주에 외식 하나 넣어 줘$/,
    );
    expect(turn2.messages.slice(1)).toEqual([
      { role: "assistant", content: "무슨 요일이요?" },
      { role: "user", content: "문장: 목요일 저녁" },
    ]);
    expect(
      turn2.messages.every((message) => typeof message.content === "string"),
    ).toBe(true);
    // 1턴 첫 호출에는 usageKind가 없다 (첫 문장)
    expect(sentRequest(0).usageKind).toBeUndefined();

    // 대화 중에는 아무것도 저장되지 않는다
    expect(await userData()).toEqual(before);

    const applied = await apply(second, id);
    expect(applied.body).toEqual({ ok: true, applied: 2 });
    expect(await cellKind("2026-12-10", "dinner")).toBe("eat_out");
    expect(await conversationRow(id)).toEqual({
      state: "applied",
      turn_count: 2,
      ended: true,
    });
    const turns = await turnRows(id);
    expect(
      turns.map((turn) => [turn.turn_no, turn.reply_kind, turn.applied]),
    ).toEqual([
      [1, "clarification", false],
      [2, "proposal", true],
    ]);

    // 기록 읽기: 2턴의 할 일 목록 줄과 적용한 줄
    const read = await send(
      readRoute(
        apiRequest("GET", `/api/conversations/${id}`),
        routeParams({ conversationId: String(id) }),
      ),
    );
    const view = read.body.view as {
      state: string;
      turns: { replyKind: string; appliedLines: unknown[] | null }[];
    };
    expect(view.state).toBe("applied");
    expect(view.turns[1]?.appliedLines).toHaveLength(2);
  });

  it("3턴째의 AI는 앞 할 일 목록을 줄 요약(할 일·사유)으로 받는다", async () => {
    const id = await startedConversation();
    replies([eatOut("2026-12-10", "dinner")], [], [ask("저녁 말고 점심도요?")]);
    await say(id, "목요일 저녁");
    await say(id, "아니 바꿀래");
    const turn3 = sentRequest(2);
    expect(turn3.messages).toHaveLength(5);
    const shown = String(turn3.messages[3]?.content);
    expect(shown).toContain(
      "[할 일 목록을 보였다. 사용자는 아직 적용하지 않았다]",
    );
    expect(shown).toContain('"type":"mark_meal_out"');
    expect(shown).not.toContain("basis");
    expect(turn3.messages[4]).toEqual({
      role: "user",
      content: "문장: 아니 바꿀래",
    });
  });

  it("묻는 말의 답·레시피 초안도 대화의 한 턴이다 (답은 answer, 초안은 recipe_draft)", async () => {
    const id = await startedConversation("다음 주 칼로리가 궁금해");
    replies(
      [{ name: "read_settings", input: {} }],
      [{ name: "answer_question", input: { text: "하루 기준을 읽었어요" } }],
    );
    const answered = await say(id, "하루 기준");
    expect(answered.body).toMatchObject({
      ok: true,
      proposal: { lines: [], notes: [], answer: "하루 기준을 읽었어요" },
      conversation: { id, turn: 2 },
    });
    expect((await turnRows(id))[1]).toMatchObject({
      reply_kind: "answer",
      reply_text: "하루 기준을 읽었어요",
    });
  });
});

// ── 4번: 1~9턴에는 아무것도 바뀌지 않는다 ─────────────────────────────

describe("B3-38 4·5번: 턴마다 DB 그대로, 10턴 경계", () => {
  it("1~9턴 되묻기마다 식단·설정·레시피·재료가 바뀌지 않고, 9턴째에서 이어 말하면 10턴째가 된다. 10턴째 응답이 또 되묻기면 limitReached, 11번째 말은 conversation_turn_limit이고 AI는 불리지 않는다", async () => {
    const before = await userData();
    replies([ask("질문 1")]);
    const id = conversationIdOf(await first("다음 주에 외식 하나 넣어 줘"));
    expect(await userData()).toEqual(before);
    for (let turn = 2; turn <= 9; turn += 1) {
      replies([ask(`질문 ${turn}`)]);
      const sent = await say(id, `답 ${turn}`);
      expect(sent.body.conversation).toEqual({
        id,
        turn,
        maxTurns: 10,
        limitReached: false,
      });
      expect(await userData()).toEqual(before);
    }
    replies([ask("질문 10")]);
    const tenth = await say(id, "답 10");
    expect(tenth.body).toEqual({
      ok: true,
      clarification: { question: "질문 10" },
      conversation: { id, turn: 10, maxTurns: 10, limitReached: true },
    });
    expect(await conversationRow(id)).toEqual({
      state: "turn_limit",
      turn_count: 10,
      ended: true,
    });
    askModel.mockReset();
    const eleventh = await say(id, "답 11");
    expect(eleventh).toEqual({
      status: 200,
      body: { ok: false, reason: "conversation_turn_limit" },
    });
    expect(askModel).not.toHaveBeenCalled();
    expect(await userData()).toEqual(before);
  });

  it("10턴째 응답이 할 일 목록이면 대화를 열어 두고 적용은 된다. 그 대화에 더 보내면 conversation_turn_limit", async () => {
    replies([ask("질문 1")]);
    const id = conversationIdOf(await first("다음 주에 외식 하나 넣어 줘"));
    for (let turn = 2; turn <= 9; turn += 1) {
      replies([ask(`질문 ${turn}`)]);
      await say(id, `답 ${turn}`);
    }
    replies([eatOut("2026-12-10", "dinner")], []);
    const tenth = await say(id, "목요일 저녁");
    expect(tenth.body.conversation).toEqual({
      id,
      turn: 10,
      maxTurns: 10,
      limitReached: true,
    });
    expect((await conversationRow(id))?.state).toBe("open");
    askModel.mockReset();
    expect((await say(id, "하나 더")).body).toEqual({
      ok: false,
      reason: "conversation_turn_limit",
    });
    expect(askModel).not.toHaveBeenCalled();
    expect((await apply(tenth, id)).body).toEqual({ ok: true, applied: 2 });
    expect(await cellKind("2026-12-10", "dinner")).toBe("eat_out");
    expect((await conversationRow(id))?.state).toBe("applied");
  });
});

// ── 6번: 끝난 대화 ─────────────────────────────────────────────────────

describe("B3-38 6번: 그만둔·적용한·새 대화로 끝난 대화에 이어 말하면 거절이다", () => {
  it("그만둠 (시트를 닫음) → conversation_ended, AI 안 부름. 그만두기는 두 번 불러도 ok", async () => {
    const id = await startedConversation();
    expect((await end(id)).body).toEqual({ ok: true });
    expect((await end(id)).body).toEqual({ ok: true });
    expect(await conversationRow(id)).toEqual({
      state: "abandoned",
      turn_count: 1,
      ended: true,
    });
    expect((await say(id, "목요일")).body).toEqual({
      ok: false,
      reason: "conversation_ended",
    });
    expect(askModel).not.toHaveBeenCalled();
  });

  it("적용한 대화 → 이어 말하기·다시 적용 모두 conversation_ended이고 두 번째 적용은 아무것도 저장하지 않는다", async () => {
    const id = await startedConversation();
    replies([eatOut("2026-12-10", "dinner")], []);
    const second = await say(id, "목요일 저녁");
    expect((await apply(second, id)).body).toEqual({ ok: true, applied: 2 });
    const after = await userData();
    askModel.mockReset();
    expect((await say(id, "하나 더")).body).toEqual({
      ok: false,
      reason: "conversation_ended",
    });
    expect(askModel).not.toHaveBeenCalled();
    expect((await apply(second, id)).body).toEqual({
      ok: false,
      reason: "conversation_ended",
    });
    expect(await userData()).toEqual(after);
  });

  it("새 대화를 시작하면 옛 대화는 superseded이고 이어 말하면 conversation_ended. 한 문장 일은 열린 대화를 끝내지 않는다", async () => {
    const old = await startedConversation();
    replies([eatOut("2026-12-09", "dinner")], []);
    await first("수요일 저녁 외식");
    expect((await conversationRow(old))?.state).toBe("open");
    const fresh = await startedConversation("다음 주 하루 스킵");
    expect(fresh).not.toBe(old);
    expect((await conversationRow(old))?.state).toBe("superseded");
    expect((await say(old, "목요일")).body).toEqual({
      ok: false,
      reason: "conversation_ended",
    });
  });

  it("주소의 번호 모양이 틀리면 400 invalid_input", async () => {
    for (const bad of ["abc", "0", "1.5"]) {
      expect((await say(bad, "목요일")).status).toBe(400);
    }
    expect(askModel).not.toHaveBeenCalled();
  });
});

// ── 7·8번: 다시 보내기와 AI 실패 ───────────────────────────────────────

describe("B3-38 7·8번: 같은 말을 두 번 보냄, AI 실패", () => {
  it("같은 키로 두 번 보내면 AI는 한 번만 불리고 턴이 두 번 세지지 않으며 같은 응답이 온다", async () => {
    const id = await startedConversation();
    replies([ask("저녁이요, 점심이요?")]);
    const once = await say(id, "목요일", { key: "key-same-0001" });
    const twice = await say(id, "목요일", { key: "key-same-0001" });
    expect(twice).toEqual(once);
    expect(askModel).toHaveBeenCalledTimes(1);
    expect(await conversationRow(id)).toMatchObject({ turn_count: 2 });
    expect(await turnRows(id)).toHaveLength(2);
  });

  it("할 일 목록 턴도 같은 키로 다시 보내면 같은 목록이 오고 그 목록으로 적용된다", async () => {
    const id = await startedConversation();
    replies([eatOut("2026-12-10", "dinner")], []);
    const once = await say(id, "목요일 저녁", { key: "key-same-0002" });
    const twice = await say(id, "목요일 저녁", { key: "key-same-0002" });
    expect(twice).toEqual(once);
    expect(askModel).toHaveBeenCalledTimes(2);
    expect((await apply(twice, id)).body).toEqual({ ok: true, applied: 2 });
  });

  it("레시피 초안 턴도 같은 키로 다시 보내면 같은 초안이 온다 (초안 AI도 한 번만)", async () => {
    const id = await startedConversation("뭐 하나 추가해 줘");
    replies([
      {
        name: "propose_recipe_draft",
        input: { source: "menu", menu: "닭갈비", otherRequests: false },
      },
    ]);
    askRecipeModel.mockReset();
    askRecipeModel.mockResolvedValue(DAKGALBI);
    const once = await say(id, "닭갈비", { key: "key-draft-0001" });
    const twice = await say(id, "닭갈비", { key: "key-draft-0001" });
    expect(once.body).toMatchObject({
      ok: true,
      recipeDraft: { input: { name: "닭갈비 + 밥" } },
      conversation: { id, turn: 2 },
    });
    expect(twice).toEqual(once);
    expect(askRecipeModel).toHaveBeenCalledTimes(1);
    expect((await turnRows(id))[1]?.reply_kind).toBe("recipe_draft");
    // 기록 화면에는 초안을 내보내지 않는다
    const read = await send(
      readRoute(
        apiRequest("GET", `/api/conversations/${id}`),
        routeParams({ conversationId: String(id) }),
      ),
    );
    expect(JSON.stringify(read.body)).not.toContain("닭다리살");
  });

  it("앞 요청이 아직 도는 중(5분 안의 pending)이면 turn_in_progress이고 AI를 부르지 않는다. 6분 지난 pending은 죽은 요청으로 보고 새로 한다", async () => {
    const id = await startedConversation();
    const pending = await beginConversationTurn(test.userId, id, {
      userText: "목요일",
      idempotencyKey: "key-slow-0001",
    });
    expect(pending).toEqual({ ok: true, kind: "started", turnNo: 2 });
    expect((await say(id, "목요일", { key: "key-slow-0001" })).body).toEqual({
      ok: false,
      reason: "turn_in_progress",
    });
    expect((await say(id, "목요일", { key: "key-other-0001" })).body).toEqual({
      ok: false,
      reason: "turn_in_progress",
    });
    expect(askModel).not.toHaveBeenCalled();

    await test.db.execute(
      `update conversation_turns set created_at = now() - interval '${CONVERSATION_PENDING_STALE_MS / 1000 + 1} seconds' where conversation_id = ${id} and status = 'pending'`,
    );
    replies([ask("저녁이요?")]);
    const retried = await say(id, "목요일", { key: "key-slow-0001" });
    expect(retried.body).toMatchObject({
      ok: true,
      clarification: { question: "저녁이요?" },
      conversation: { turn: 2 },
    });
    expect(await turnRows(id)).toHaveLength(2);
  });

  it("첫 문장을 같은 키로 다시 보내면 AI를 부르지 않고 같은 되묻기와 같은 대화가 온다 (대화는 하나)", async () => {
    replies([ask("언제요?")]);
    const once = await first("다음 주에 외식 하나 넣어 줘", {
      key: "key-first-0002",
    });
    const twice = await first("다음 주에 외식 하나 넣어 줘", {
      key: "key-first-0002",
    });
    expect(twice).toEqual(once);
    expect(askModel).toHaveBeenCalledTimes(1);
    const [{ n }] = (await rows(
      `select count(*)::int as n from conversations where user_id = ${lit(test.userId)}`,
    )) as { n: number }[];
    expect(n).toBe(1);
  });

  it("AI 실패(시간 초과 등)는 턴으로 세지 않고, 같은 말을 같은 키로 다시 보낼 수 있다", async () => {
    const { AssistantModelError } = await import(
      "../../../data/assistant/proposal.ts"
    );
    const id = await startedConversation();
    askModel.mockRejectedValueOnce(new AssistantModelError("시간 초과"));
    const failed = await say(id, "목요일", { key: "key-fail-0001" });
    expect(failed).toEqual({
      status: 200,
      body: { ok: false, reason: "ai_failed" },
    });
    expect(await conversationRow(id)).toMatchObject({ turn_count: 1 });
    expect(await turnRows(id)).toHaveLength(1);

    replies([ask("저녁이요?")]);
    const retried = await say(id, "목요일", { key: "key-fail-0001" });
    expect(retried.body).toMatchObject({ ok: true, conversation: { turn: 2 } });
  });

  it("4번 안에 못 끝냄(too_many_steps)도 턴으로 세지 않는다", async () => {
    const id = await startedConversation();
    const read = { name: "read_settings", input: {} };
    replies([read], [read], [read], [read]);
    expect((await say(id, "설정 알려줘")).body).toEqual({
      ok: false,
      reason: "too_many_steps",
    });
    expect(await turnRows(id)).toHaveLength(1);
  });

  it("Idempotency-Key 모양이 틀리면 400 invalid_input이고 AI를 부르지 않는다", async () => {
    const id = await startedConversation();
    expect((await say(id, "목요일", { key: "short" })).status).toBe(400);
    expect((await first("다음 주 외식", { key: "a b" })).status).toBe(400);
    expect(askModel).not.toHaveBeenCalled();
  });
});

// ── 9번: 대화 중 AI 꺼짐·동의 거둠 ──────────────────────────────────

describe("B3-38 9번: 대화 중 AI 꺼짐·동의 거둠", () => {
  it("AI 꺼짐 → 403 ai_disabled, AI 안 부름, 그때까지의 대화 기록은 남는다. 그만두기는 된다", async () => {
    const id = await startedConversation();
    await test.db.execute(
      `update "user" set ai_enabled = false where id = ${lit(test.userId)}`,
    );
    const sent = await say(id, "목요일");
    expect(sent).toEqual({
      status: 403,
      body: { ok: false, reason: "ai_disabled" },
    });
    expect(askModel).not.toHaveBeenCalled();
    expect(await turnRows(id)).toHaveLength(1);
    expect((await end(id)).body).toEqual({ ok: true });
  });

  it("동의 거둠 → 403 ai_consent_required, AI 안 부름, 기록은 남는다", async () => {
    const id = await startedConversation();
    await test.db.execute(
      `update consent_records set withdrawn_at = now() where user_id = ${lit(test.userId)}`,
    );
    expect(await say(id, "목요일")).toEqual({
      status: 403,
      body: { ok: false, reason: "ai_consent_required" },
    });
    expect(askModel).not.toHaveBeenCalled();
    expect(await conversationRow(id)).toEqual({
      state: "open",
      turn_count: 1,
      ended: false,
    });
  });
});

// ── 10번: 다른 사람의 대화 ─────────────────────────────────────────────

describe("B3-38 10번: Y의 세션으로 X의 대화 번호", () => {
  it("이어 말하기는 not_found(AI 안 부름), 그만두기는 ok지만 X의 대화는 그대로, 적용은 not_found이고 Y의 식단에도 아무것도 저장되지 않는다", async () => {
    const id = await startedConversation();
    const y = await test.signUpApprovedUser("y@example.com");
    await test.enableAi(y.userId);
    const xBefore = await userData();
    expect((await say(id, "목요일", { cookie: y.cookie })).body).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(askModel).not.toHaveBeenCalled();
    expect((await end(id, y.cookie)).body).toEqual({ ok: true });
    expect(await conversationRow(id)).toEqual({
      state: "open",
      turn_count: 1,
      ended: false,
    });

    replies([eatOut("2026-12-10", "dinner")], []);
    const xProposal = await say(id, "목요일 저녁");
    const yApply = await apply(xProposal, id, { cookie: y.cookie });
    expect(yApply.body).toEqual({ ok: false, reason: "not_found" });
    expect(await userData()).toEqual(xBefore);
    expect((await conversationRow(id))?.state).toBe("open");
  });
});

// ── 11번: 옛 TestFlight 빌드 ────────────────────────────────────────────

describe("B3-38 11번: 옛 빌드(features 없음)가 되묻기가 나올 문장을 보냄", () => {
  it("되묻기 도구를 받지 않고, AI가 not_understood를 보고하면 v2 그대로의 사유 응답이며 대화 기록이 없다", async () => {
    replies([
      {
        name: "report_unhandled",
        input: {
          reason: "not_understood",
          quote: "다음 주에 외식 하나",
          screen: null,
        },
      },
    ]);
    const sent = await first("다음 주에 외식 하나 넣어 줘", {
      features: undefined,
    });
    expect(sent.status).toBe(200);
    expect(Object.keys(sent.body).sort()).toEqual(["ok", "proposal"]);
    expect(sentRequest(0).tools.map((tool) => tool.name)).not.toContain(
      "ask_clarification",
    );
    const [{ n }] = (await rows(
      `select count(*)::int as n from conversations where user_id = ${lit(test.userId)}`,
    )) as { n: number }[];
    expect(n).toBe(0);
  });

  it("기능을 알리지 않은 요청에 AI가 되묻기 도구를 불러도(받지 않은 도구) 되묻기 응답이 오지 않는다", async () => {
    replies([ask("언제요?")], []);
    const sent = await first("다음 주에 외식 하나 넣어 줘", {
      features: undefined,
    });
    expect(sent.body).toMatchObject({
      ok: true,
      proposal: { lines: [], notes: [{ reason: "not_understood" }] },
    });
    expect("clarification" in sent.body).toBe(false);
  });
});

// ── 적용 요청의 conversationId 모양 ───────────────────────────────────

describe("B3-38 적용의 conversationId", () => {
  it("양의 정수가 아니면 400 invalid_input, null이면 대화가 아닌 적용", async () => {
    replies([eatOut("2026-12-09", "dinner")], []);
    const sent = await first("수요일 저녁 외식");
    for (const bad of [0, -1, 1.5, "3"]) {
      expect((await apply(sent, bad as number)).status).toBe(400);
    }
    expect((await apply(sent, null)).body).toEqual({ ok: true, applied: 2 });
  });

  it("없는 대화 번호면 not_found이고 아무것도 저장하지 않는다", async () => {
    replies([eatOut("2026-12-09", "dinner")], []);
    const sent = await first("수요일 저녁 외식");
    const before = await userData();
    expect((await apply(sent, 999_999)).body).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(await userData()).toEqual(before);
  });

  it("줄이 거절되면 대화의 적용 기록도 함께 취소되고 대화는 열린 채다", async () => {
    const id = await startedConversation();
    replies([eatOut("2026-12-10", "dinner")], []);
    const second = await say(id, "목요일 저녁");
    // 목록을 만든 뒤 그 칸이 바뀜
    await test.db.execute(
      `update plan_items set kind = 'skip', recipe_id = null where date = '2026-12-10' and slot = 'dinner'
       and plan_id in (select id from weekly_plans where user_id = ${lit(test.userId)})`,
    );
    const applied = await apply(second, id);
    expect(applied.body).toMatchObject({ ok: false, reason: "rejected" });
    expect(await conversationRow(id)).toEqual({
      state: "open",
      turn_count: 2,
      ended: false,
    });
    expect((await turnRows(id))[1]?.applied).toBe(false);
  });
});
