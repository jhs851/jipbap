import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  insertAssistantLogConsent,
  readAppliedActions,
  readAssistantLogs,
} from "../../../../data/testing/assistant-log-rows.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../data/testing/route-test-database.ts";
import { APPLY_REQUEST_KEY_FEATURE } from "../../../../domain/assistant-log.ts";
import { CONVERSATION_FEATURE } from "../../../../domain/conversation.ts";
import type { RecipeDraftModelOutput } from "../../../../domain/recipe-draft.ts";
import {
  jsonRequest,
  routeParams,
} from "../../_shared/testing/route-request.ts";

/*
 * B3-77 말로 시키기 기록에 적용 결과 잇기 (서버, 가짜 AI). 설계 docs/api-v3.md 19.4.
 * 한 문장 목록은 적용 본문의 requestKey(+ features "apply_request_key"), 대화 안 목록은 conversationId로 잇는다.
 * 문장은 지어낸 것이다(★24). 기록 동의 문구 버전은 버전 모듈을 바꿔 끼워 "v1"을 받게 한다(B3-75·76 테스트와 같다).
 */

vi.mock(
  "../../../../db/client.ts",
  async () =>
    (await import("../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const askModel = vi.hoisted(() => vi.fn());
vi.mock("../../../../data/ai/assistant-model.ts", () => ({
  askClaudeAssistant: askModel,
}));

const askRecipeModel = vi.hoisted(() => vi.fn());
vi.mock(
  "../../../../data/ai/recipe-draft-model.ts",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    askClaudeRecipeDraft: askRecipeModel,
  }),
);

vi.mock("../../../../data/assistant/actions.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  newRegenerateSeed: () => 4242,
}));

vi.mock("../../../../domain/assistant-log-consent-versions.ts", () => ({
  ASSISTANT_LOG_CONSENT_VERSIONS: ["v1"],
  ASSISTANT_LOG_CONSENT_VERSION: "v1",
  ASSISTANT_LOG_CONSENT_E2E_VERSION: "e2e-test",
}));

const { POST: proposeRoute } = await import("./route.ts");
const { POST: applyRoute } = await import("./apply/route.ts");
const { POST: messageRoute } = await import(
  "../../conversations/[conversationId]/messages/route.ts"
);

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

const test = setUpRouteTestDatabase({ today: TODAY });

beforeEach(async () => {
  askModel.mockReset();
  askRecipeModel.mockReset();
  await test.enableAi();
  await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
  await insertAssistantLogConsent(test.db, test.userId, "v1");
});

type Call = { name: string; input: Record<string, unknown> };

function replies(...calls: readonly (readonly Call[])[]) {
  let count = 0;
  askModel.mockImplementation(async () => {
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

/** 외식 두 끼 → 줄 셋(외식 둘 + 나머지 새로 짜기). */
const TWO_OUTS: Call[] = [
  {
    name: "propose_mark_meal_out",
    input: { date: "2026-12-09", slot: "dinner", kind: "eat_out" },
  },
  {
    name: "propose_mark_meal_out",
    input: { date: "2026-12-12", slot: "lunch", kind: "eat_out" },
  },
];

type Sent = { status: number; body: Record<string, unknown> };
type Line = { preview: { action: Record<string, unknown>; basis: unknown } };

async function send(response: Promise<Response>): Promise<Sent> {
  const done = await response;
  return { status: done.status, body: await done.json() };
}

const TODAY_HEADER = { "X-E2E-Today": TODAY };

function first(text: string, features: string[], key?: string) {
  return send(
    proposeRoute(
      jsonRequest(
        "POST",
        "/api/assistant/proposals",
        { text, viewedWeek: NEXT_WEEK, selectedDay: null, features },
        key === undefined
          ? TODAY_HEADER
          : { ...TODAY_HEADER, "Idempotency-Key": key },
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
        {
          text,
          viewedWeek: NEXT_WEEK,
          selectedDay: null,
          features: [CONVERSATION_FEATURE],
        },
        TODAY_HEADER,
      ),
      routeParams({ conversationId: String(conversationId) }),
    ),
  );
}

function linesOf(sent: Sent): Line[] {
  const proposal = sent.body.proposal as { lines: Line[] } | undefined;
  if (proposal === undefined) {
    throw new Error(`목록이 아니다: ${JSON.stringify(sent.body)}`);
  }
  return proposal.lines;
}

function apply(lines: readonly Line[], extra: Record<string, unknown> = {}) {
  return send(
    applyRoute(
      jsonRequest(
        "POST",
        "/api/assistant/proposals/apply",
        {
          lines: lines.map(({ preview }) => ({
            action: preview.action,
            basis: preview.basis,
          })),
          ...extra,
        },
        TODAY_HEADER,
      ),
    ),
  );
}

async function onlyLog() {
  const rows = await readAssistantLogs(test.db, test.userId);
  expect(rows).toHaveLength(1);
  const [row] = rows;
  if (row === undefined) throw new Error("기록 줄이 없다");
  return row;
}

const SENTENCE_FEATURES = [APPLY_REQUEST_KEY_FEATURE];

describe("B3-77 1번: 한 문장 목록 3줄 가운데 2줄 적용", () => {
  it("requestKey로 그 문장의 기록 줄을 찾아 적용한 2줄과 적용한 때를 남긴다", async () => {
    replies(TWO_OUTS);
    const proposed = await first(
      "수요일 저녁, 토요일 점심 외식",
      SENTENCE_FEATURES,
      "sentence-key-1",
    );
    const lines = linesOf(proposed);
    expect(lines).toHaveLength(3);
    expect((await onlyLog()).applyState).toBe("not_applied");

    const chosen = lines.slice(0, 2);
    const applied = await apply(chosen, { requestKey: "sentence-key-1" });
    expect(applied.body).toEqual({ ok: true, applied: 2 });

    const row = await onlyLog();
    expect(row.applyState).toBe("applied");
    expect(row.appliedAt).toBeInstanceOf(Date);
    expect(row.applyResult).toEqual({
      lines: chosen.map(({ preview }) => preview.action),
      rejected: null,
      reason: null,
    });
  });

  it.each([
    ["맞는 줄이 없는 키", "other-key-9"],
    ["모양이 틀린 키", "x"],
    ["글자가 아닌 값", 12345],
  ])("requestKey가 %s면 무시하고 적용은 그대로다", async (_, requestKey) => {
    replies(TWO_OUTS);
    const lines = linesOf(
      await first(
        "수요일 저녁, 토요일 점심 외식",
        SENTENCE_FEATURES,
        "match-key-1",
      ),
    );
    expect((await apply(lines, { requestKey })).body).toEqual({
      ok: true,
      applied: 3,
    });
    expect((await onlyLog()).applyState).toBe("not_applied");
  });
});

describe("B3-77 2번: 목록을 받고 적용하지 않고 닫음", () => {
  it("기록 줄의 적용 결과는 적용 안 함(not_applied)이다", async () => {
    replies(TWO_OUTS);
    await first(
      "수요일 저녁, 토요일 점심 외식",
      SENTENCE_FEATURES,
      "close-key-1",
    );
    expect(await onlyLog()).toMatchObject({
      applyState: "not_applied",
      applyResult: null,
      appliedAt: null,
    });
  });
});

describe("B3-77 3번: 서버 규칙으로 거절", () => {
  it("그사이 그 주 식단이 확정되면 거절 사유가 남는다", async () => {
    replies(TWO_OUTS);
    const lines = linesOf(
      await first(
        "수요일 저녁, 토요일 점심 외식",
        SENTENCE_FEATURES,
        "rej-key-1",
      ),
    );
    await test.db.execute(
      `update weekly_plans set status = 'confirmed' where week_start = '${NEXT_WEEK}' and user_id = '${test.userId}'`,
    );
    const result = await apply(lines, { requestKey: "rej-key-1" });
    expect(result.body).toMatchObject({ ok: false, reason: "rejected" });
    const rejected = (result.body as { rejected: unknown[] }).rejected;

    const row = await onlyLog();
    expect(row.applyState).toBe("rejected");
    expect(row.appliedAt).toBeNull();
    expect(row.applyResult).toEqual({
      lines: lines.map(({ preview }) => preview.action),
      rejected,
      reason: "rejected",
    });
  });
});

describe("B3-77 4번: 이어지는 대화에서 적용", () => {
  it("conversationId로 그 턴의 기록 줄에 남고, 대화 기록 applied_lines와 같은 줄이다", async () => {
    replies(
      [
        {
          name: "ask_clarification",
          input: { question: "어느 끼니에 외식할까요?" },
        },
      ],
      TWO_OUTS,
    );
    const started = await first("외식 두 번 넣어 줘", [CONVERSATION_FEATURE]);
    const id = (started.body.conversation as { id: number }).id;
    const said = await say(id, "수요일 저녁이랑 토요일 점심");
    const lines = linesOf(said);
    expect(
      (await apply(lines.slice(0, 2), { conversationId: id })).body,
    ).toEqual({ ok: true, applied: 2 });

    const rows = await readAssistantLogs(test.db, test.userId);
    expect(rows.map((row) => [row.turnNo, row.applyState])).toEqual([
      [1, null],
      [2, "applied"],
    ]);
    const appliedActions = await readAppliedActions(test.db, id, 2);
    expect(appliedActions).toHaveLength(2);
    expect(rows[1]?.applyResult).toMatchObject({ lines: appliedActions });
  });

  it("끝난 대화에 다시 적용하면 conversation_ended가 마지막 시도로 남고 적용함은 그대로다", async () => {
    replies(
      [{ name: "ask_clarification", input: { question: "언제요?" } }],
      TWO_OUTS,
    );
    const id = (
      (await first("외식 두 번 넣어 줘", [CONVERSATION_FEATURE])).body
        .conversation as { id: number }
    ).id;
    const lines = linesOf(await say(id, "수요일 저녁이랑 토요일 점심"));
    await apply(lines.slice(0, 1), { conversationId: id });
    expect(
      (await apply(lines.slice(1, 2), { conversationId: id })).body,
    ).toEqual({ ok: false, reason: "conversation_ended" });
    const [, turn] = await readAssistantLogs(test.db, test.userId);
    // 이미 적용한 목록이라 적용함은 그대로, 마지막 시도(거절)만 적는다
    expect(turn).toMatchObject({
      applyState: "applied",
      applyResult: { reason: "conversation_ended", rejected: null },
    });
    // 앞서 적용한 때는 그대로다
    expect(turn?.appliedAt).toBeInstanceOf(Date);
  });
});

describe("B3-77 5번: 레시피 초안은 저장했는지 남기지 않는다", () => {
  it("초안 줄은 적용 상태가 없다(null)", async () => {
    replies([
      {
        name: "propose_recipe_draft",
        input: { source: "menu", menu: "닭갈비", otherRequests: false },
      },
    ]);
    const output: RecipeDraftModelOutput = {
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
          coupangQuery: "닭다리살",
          nutrition: { kcal: 160, proteinG: 18, carbG: 0, fatG: 9.5 },
        },
      ],
      excludedIngredients: [],
      steps: null,
      otherRequests: false,
    };
    askRecipeModel.mockResolvedValue(output);
    await first("닭갈비 추가해 줘", SENTENCE_FEATURES, "draft-key-1");
    expect(await onlyLog()).toMatchObject({
      path: "recipe_draft",
      applyState: null,
    });
  });
});

describe("B3-77 6번: 적용 요청이 기록과 이을 값을 싣지 않음 (빌드 8)", () => {
  it("apply_request_key를 알리지 않은 목록은 적용 모름(unknown)이고, 적용은 지금처럼 된다", async () => {
    replies(TWO_OUTS);
    const lines = linesOf(await first("수요일 저녁, 토요일 점심 외식", []));
    expect((await onlyLog()).applyState).toBe("unknown");
    expect((await apply(lines)).body).toEqual({ ok: true, applied: 3 });
    expect(await onlyLog()).toMatchObject({
      applyState: "unknown",
      applyResult: null,
    });
  });

  it("기록 쓰기가 실패해도 적용 응답은 같다 (로그 한 줄, 사용자 id 없음)", async () => {
    replies(TWO_OUTS);
    const lines = linesOf(
      await first(
        "수요일 저녁, 토요일 점심 외식",
        SENTENCE_FEATURES,
        "fail-key-1",
      ),
    );
    await test.db.execute(
      "alter table assistant_logs add constraint b377_break check (apply_state <> 'applied') not valid",
    );
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect((await apply(lines, { requestKey: "fail-key-1" })).body).toEqual({
        ok: true,
        applied: 3,
      });
    } finally {
      await test.db.execute(
        "alter table assistant_logs drop constraint b377_break",
      );
    }
    const logged = errors.mock.calls.map((args) => args.map(String).join(" "));
    expect(logged).toEqual([
      expect.stringMatching(/^\[말로 시키기 기록\] 남기지 못했습니다 \(.+\)$/),
    ]);
    expect(logged[0]).not.toContain(test.userId);
    expect((await onlyLog()).applyState).toBe("not_applied");
  });
});
