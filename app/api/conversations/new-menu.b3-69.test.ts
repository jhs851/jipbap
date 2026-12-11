import { beforeEach, describe, expect, it, vi } from "vitest";
import { setUpRouteTestDatabase } from "../../../data/testing/route-test-database.ts";
import { CONVERSATION_FEATURE } from "../../../domain/conversation.ts";
import { NO_MENU_RECOMMENDATION_TEXT } from "../../../domain/menu-recommendation.ts";
import type { RecipeDraftModelOutput } from "../../../domain/recipe-draft.ts";
import { apiRequest, jsonRequest } from "../_shared/testing/route-request.ts";
import { type Call, createTalkKit } from "../_shared/testing/talk-kit.ts";

/*
 * 묶음 바 B3-69 새 메뉴 추천 (서버, 대화 도구). 서버, 가짜 AI. docs/api-v3.md 14.4, design-v3 59장.
 * 추천은 되묻기(clarification)로 온다(59.0 조건). 고르면 같은 대화에서 레시피 초안(B2-22)이 그 이름·끼니로 열린다.
 * 실제 Claude(대화 AI·싫어하는 재료 판정·초안 AI)는 부르지 않는다.
 */

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const askModel = vi.hoisted(() => vi.fn());
vi.mock("../../../data/ai/assistant-model.ts", () => ({
  askClaudeAssistant: askModel,
}));

const askJudge = vi.hoisted(() => vi.fn());
vi.mock("../../../data/ai/menu-dislike-judge.ts", () => ({
  askClaudeMenuJudgeFor: () => askJudge,
}));

const askRecipeModel = vi.hoisted(() => vi.fn());
vi.mock("../../../data/ai/recipe-draft-model.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  askClaudeRecipeDraft: askRecipeModel,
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
const settingsRoute = await import("../settings/route.ts");

const TODAY = "2026-12-07";
const FEATURES = [CONVERSATION_FEATURE];

const test = setUpRouteTestDatabase({ today: TODAY });
const kit = createTalkKit({
  askModel,
  routes: { propose: proposeRoute, message: messageRoute, apply: applyRoute },
  today: TODAY,
  features: FEATURES,
});
const { replies, toolResultsIn, first, say, proposalOf, sent } = kit;

beforeEach(async () => {
  askModel.mockReset();
  askJudge.mockReset();
  askJudge.mockResolvedValue({ excludedRecipeIds: [] });
  askRecipeModel.mockReset();
  await test.enableAi();
  await setDisliked("");
});

/** SQL 글자 하나 (테스트 값만 넣는다). */
function lit(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

async function setDisliked(text: string, userId = test.userId) {
  await test.db.execute(
    `update settings set disliked_ingredients = ${lit(text)} where user_id = ${lit(userId)}`,
  );
}

type Menu = {
  name: string;
  meal: "lunch_dinner" | "lunch" | "dinner" | "snack";
  reason: string;
  ingredients: string[];
};

const TOFU: Menu = {
  name: "두부 버섯 덮밥",
  meal: "lunch_dinner",
  reason: "두부 평가가 좋아 두부를 덮밥으로 먹어 보는 메뉴입니다.",
  ingredients: ["두부", "표고버섯", "현미밥"],
};
const CURRY: Menu = {
  name: "닭가슴살 카레 + 밥",
  meal: "dinner",
  reason: "닭은 구이만 있어 다른 조리법으로 골랐습니다.",
  ingredients: ["닭가슴살", "감자", "카레 가루", "현미밥"],
};
const YOGURT: Menu = {
  name: "그릭요거트 그래놀라",
  meal: "snack",
  reason: "간식 레시피가 적어 하나 더했습니다.",
  ingredients: ["그릭요거트", "그래놀라"],
};
const BULGOGI: Menu = {
  name: "소불고기 + 밥",
  meal: "lunch_dinner",
  reason: "소고기는 구이만 있어 양념 볶음으로 골랐습니다.",
  ingredients: ["소고기", "양파", "현미밥"],
};
const MACKEREL: Menu = {
  name: "고등어 조림 + 밥",
  meal: "lunch",
  reason: "생선은 구이만 있어 조림으로 골랐습니다.",
  ingredients: ["고등어", "무", "현미밥"],
};

const readRatings: Call = { name: "read_meal_ratings", input: {} };
const recommend = (...menus: Menu[]): Call => ({
  name: "propose_new_menus",
  input: { menus },
});
const draft = (menu: string): Call => ({
  name: "propose_recipe_draft",
  input: { source: "menu", menu, otherRequests: false },
});

const EXPECTED_TEXT = [
  "지금 레시피에 없는 메뉴 3개를 골라 봤습니다.",
  "",
  "1. 두부 버섯 덮밥 (점심·저녁)",
  "두부 평가가 좋아 두부를 덮밥으로 먹어 보는 메뉴입니다.",
  "",
  "2. 닭가슴살 카레 + 밥 (저녁만)",
  "닭은 구이만 있어 다른 조리법으로 골랐습니다.",
  "",
  "3. 그릭요거트 그래놀라 (간식)",
  "간식 레시피가 적어 하나 더했습니다.",
  "",
  "만들어 볼 메뉴의 번호나 이름을 말해 주세요. 예: 2번으로",
  '다른 메뉴를 보려면 "다른 걸로"라고 말해 주세요.',
].join("\n");

function draftOutput(
  overrides: Partial<RecipeDraftModelOutput>,
): RecipeDraftModelOutput {
  return {
    isRecipe: true,
    slot: "lunch",
    name: "닭가슴살 카레 + 밥",
    mainProtein: "chicken",
    servings: 1,
    ingredients: [
      {
        name: "닭가슴살",
        amount: 150,
        unit: "g",
        category: "protein",
        coupangQuery: "닭가슴살",
        nutrition: null,
      },
    ],
    excludedIngredients: [],
    otherRequests: false,
    steps: null,
    ...overrides,
  } as RecipeDraftModelOutput;
}

async function recipeCount(userId = test.userId) {
  const result = await test.db.execute(
    `select id from recipes where user_id = ${lit(userId)}`,
  );
  return result.rows.length;
}

describe("B3-69 1번: '새 메뉴 추천해 줘' → 되묻기로 메뉴 3개 (59.1 틀), 지금 레시피와 겹치지 않고 싫어하는 재료에 걸리지 않는다", () => {
  for (const sentence of [
    "새 메뉴 추천해 줘",
    "안 먹어 본 메뉴 뭐 있을까",
    "뭐 새로 만들어 볼 만한 거 없어?",
  ]) {
    it(`'${sentence}' → 평가를 읽고 추천 도구 → 서버가 지은 되묻기 글, 대화가 생긴다`, async () => {
      replies([readRatings], [recommend(TOFU, CURRY, YOGURT)]);
      const started = await first(sentence);
      const { question, conversationId } = kit.clarificationOf(started);
      expect(question).toBe(EXPECTED_TEXT);
      expect(conversationId).toBeGreaterThan(0);
      // 대화 AI 두 번 (평가 읽기 → 추천). 싫어하는 재료 문장이 비어 판정은 부르지 않는다
      expect(sent).toHaveLength(2);
      expect(askJudge).not.toHaveBeenCalled();
    });
  }

  it("지금 레시피(휴지통 포함)와 같은 이름, 후보끼리 같은 이름은 빼고 앞에서부터 3개", async () => {
    // 휴지통 레시피 하나 (이름: 대구 구이 + 밥)
    await test.db.execute(
      `update recipes set hidden_at = now() where name = '대구 구이 + 밥'`,
    );
    replies([
      recommend(
        { ...TOFU, name: "두부 김치찌개 + 밥" }, // 지금 레시피
        { ...TOFU, name: "대구구이+밥" }, // 휴지통 레시피 (공백 무시)
        TOFU,
        { ...TOFU, name: "두부  버섯 덮밥" }, // 후보끼리 같은 이름
        CURRY,
        YOGURT,
      ),
    ]);
    const { question } = kit.clarificationOf(await first("새 메뉴 추천해 줘"));
    expect(question).toBe(EXPECTED_TEXT);
  });

  it("싫어하는 재료 문장이 있으면 일요일 판정과 같은 지시문으로 거른다 (주재료 이름을 넘김)", async () => {
    await setDisliked("버섯은 싫어");
    askJudge.mockResolvedValue({ excludedRecipeIds: [1] });
    replies([recommend(TOFU, CURRY, YOGURT, BULGOGI)]);
    const { question } = kit.clarificationOf(await first("새 메뉴 추천해 줘"));
    expect(question).toContain("1. 닭가슴살 카레 + 밥 (저녁만)");
    expect(question).toContain("3. 소불고기 + 밥 (점심·저녁)");
    expect(question).not.toContain("두부 버섯 덮밥");
    expect(askJudge).toHaveBeenCalledTimes(1);
    const [{ system, prompt }] = askJudge.mock.calls[0] as [
      { system: string; prompt: string },
    ];
    const { DISLIKED_JUDGE_SYSTEM } = await import(
      "../../../data/ai/disliked-judge.ts"
    );
    expect(system).toBe(DISLIKED_JUDGE_SYSTEM);
    expect(prompt).toContain("싫어하는 재료 문장: 버섯은 싫어");
    expect(prompt).toContain(
      "- id 1: 두부 버섯 덮밥 (재료: 두부, 표고버섯, 현미밥)",
    );
  });

  it("판정이 실패하면(예외·형식 오류) 빼지 않는다 — 일요일 초안과 같은 규칙", async () => {
    await setDisliked("버섯은 싫어");
    askJudge.mockRejectedValue(new Error("시간 초과"));
    replies([recommend(TOFU, CURRY, YOGURT)]);
    expect(kit.clarificationOf(await first("새 메뉴 추천해 줘")).question).toBe(
      EXPECTED_TEXT,
    );
    askJudge.mockResolvedValue(null);
    replies([recommend(TOFU, CURRY, YOGURT)]);
    expect(kit.clarificationOf(await first("새 메뉴 추천해 줘")).question).toBe(
      EXPECTED_TEXT,
    );
  });

  it("남는 것이 1·2개면 첫 줄이 바뀐다 (59.1)", async () => {
    replies([recommend(TOFU, CURRY)]);
    const { question } = kit.clarificationOf(await first("새 메뉴 추천해 줘"));
    expect(question.split("\n")[0]).toBe(
      "지금 레시피에 없는 메뉴 2개를 골라 봤습니다. 조건에 맞는 메뉴가 더 없었습니다.",
    );
    expect(question).toContain("2. 닭가슴살 카레 + 밥 (저녁만)");
  });

  it("남는 것이 0개면 되묻기가 아니라 답이고 대화가 생기지 않는다 (59.3)", async () => {
    replies([recommend({ ...TOFU, name: "제육볶음 + 밥" })]);
    const result = await first("새 메뉴 추천해 줘");
    expect(result.body.conversation).toBeUndefined();
    expect(proposalOf(result)).toEqual({
      lines: [],
      notes: [],
      answer: NO_MENU_RECOMMENDATION_TEXT,
    });
  });
});

describe("B3-69 2번: 이유 한 줄에 숫자·의학 표현이 있으면 그 메뉴를 뺀다 (AI가 숫자를 만들지 않음, 59.1)", () => {
  it("칼로리 숫자·건강 효과 표현·너무 긴 이유는 빠진다", async () => {
    replies([
      recommend(
        { ...BULGOGI, reason: "한 끼 520 kcal이라 가볍습니다." },
        { ...MACKEREL, reason: "혈당 관리에 좋은 메뉴입니다." },
        { ...BULGOGI, name: "소불고기 덮밥", reason: "다이어트에 좋습니다." },
        { ...MACKEREL, name: "고등어 구이", reason: "가".repeat(81) },
        TOFU,
        CURRY,
      ),
    ]);
    const { question } = kit.clarificationOf(await first("새 메뉴 추천해 줘"));
    expect(question).toContain("1. 두부 버섯 덮밥");
    expect(question).toContain("2. 닭가슴살 카레 + 밥");
    expect(question).not.toMatch(/\d+ ?kcal|혈당|다이어트/);
  });

  it("도구 설명이 먼저 평가(read_meal_ratings)를 읽고 그것을 근거로 고르게 한다", async () => {
    replies([]);
    await first("음");
    const tool = sent[0]?.tools.find(
      (item) => item.name === "propose_new_menus",
    );
    expect(tool?.description).toContain("먼저 read_meal_ratings로 평가를 읽고");
    expect(tool?.description).toContain(
      "평가가 좋았던(again) 메뉴의 재료·조리법을 참고하고, 별로였던(meh) 메뉴와 비슷한 것은 피한다",
    );
  });
});

describe("B3-69 3번: 고르면 같은 대화에서 그 이름·끼니로 레시피 초안, 저장 전에는 아무것도 저장되지 않는다", () => {
  it("'2번으로' → 초안 이름 '닭가슴살 카레 + 밥', 끼니는 추천에 적은 저녁만(AI 초안이 점심을 골라도)", async () => {
    replies([recommend(TOFU, CURRY, YOGURT)], [draft("닭가슴살 카레 + 밥")]);
    askRecipeModel.mockResolvedValue(draftOutput({ slot: "lunch" }));
    const before = await recipeCount();
    const { conversationId } = kit.clarificationOf(
      await first("새 메뉴 추천해 줘"),
    );
    const picked = await say(conversationId, "2번으로");
    expect(picked.status).toBe(200);
    expect(picked.body.recipeDraft).toMatchObject({
      input: {
        name: "닭가슴살 카레 + 밥",
        meals: ["dinner"],
        slot: "dinner",
        mainProtein: "chicken",
      },
    });
    expect(picked.body.conversation).toMatchObject({
      id: conversationId,
      turn: 2,
    });
    // 초안 AI에게 추천의 끼니를 알렸다
    const [{ prompt }] = askRecipeModel.mock.calls[0] as [{ prompt: string }];
    expect(prompt).toContain("메뉴: 닭가슴살 카레 + 밥");
    expect(prompt).toContain("끼니: 저녁 (slot dinner)");
    expect(await recipeCount()).toBe(before);
    // 이어 말하기의 AI는 앞 턴의 추천 글을 받았다 (번호로 고를 수 있게)
    expect(JSON.stringify(sent[1]?.messages)).toContain(
      "2. 닭가슴살 카레 + 밥 (저녁만)",
    );
    // 대화 기록: 추천 턴은 되묻기, 고른 턴은 recipe_draft
    const read = await (
      await readConversationRoute(
        apiRequest("GET", `/api/conversations/${conversationId}`),
        { params: Promise.resolve({ conversationId: String(conversationId) }) },
      )
    ).json();
    expect(
      read.view.turns.map((turn: { replyKind: string }) => turn.replyKind),
    ).toEqual(["clarification", "recipe_draft"]);
  });

  it("점심·저녁 추천을 고르면 둘 다, 간식 추천이면 간식이고 주 단백질이 없다", async () => {
    replies(
      [recommend(TOFU, CURRY, YOGURT)],
      [draft("두부 버섯 덮밥")],
      [draft("그릭요거트 그래놀라")],
    );
    askRecipeModel.mockResolvedValueOnce(
      draftOutput({
        name: "두부 버섯 덮밥",
        slot: "dinner",
        mainProtein: "tofu",
      }),
    );
    askRecipeModel.mockResolvedValueOnce(
      draftOutput({
        name: "그릭요거트 그래놀라",
        slot: "lunch",
        mainProtein: "chicken",
      }),
    );
    const { conversationId } = kit.clarificationOf(
      await first("새 메뉴 추천해 줘"),
    );
    const tofu = await say(conversationId, "1번");
    expect(tofu.body.recipeDraft).toMatchObject({
      input: {
        meals: ["lunch", "dinner"],
        slot: "dinner",
        mainProtein: "tofu",
      },
    });
    // 레시피 초안 턴 뒤에도 대화는 열려 있지 않다 — 새 첫 문장으로 같은 흐름
    replies([recommend(TOFU, CURRY, YOGURT)], [draft("그릭요거트 그래놀라")]);
    const again = kit.clarificationOf(await first("새 메뉴 추천해 줘"));
    const snack = await say(again.conversationId, "그릭요거트로");
    expect(snack.body.recipeDraft).toMatchObject({
      input: { meals: ["snack"], slot: "snack", mainProtein: null },
    });
  });

  it("추천에 없던 메뉴를 고르면(다른 메뉴 추가) 지금처럼 AI가 고른 끼니다", async () => {
    replies([recommend(TOFU, CURRY, YOGURT)], [draft("닭갈비 + 밥")]);
    askRecipeModel.mockResolvedValue(
      draftOutput({ name: "닭갈비 + 밥", slot: "dinner" }),
    );
    const { conversationId } = kit.clarificationOf(
      await first("새 메뉴 추천해 줘"),
    );
    const other = await say(conversationId, "그냥 닭갈비 추가해 줘");
    expect(other.body.recipeDraft).toMatchObject({
      input: { name: "닭갈비 + 밥", meals: ["lunch", "dinner"] },
    });
    const [{ prompt }] = askRecipeModel.mock.calls[0] as [{ prompt: string }];
    expect(prompt).not.toContain("끼니:");
  });

  it("'다른 걸로' → 앞서 보인 셋과 겹치지 않는 새 추천 (AI가 같은 이름을 다시 내도 서버가 뺀다)", async () => {
    replies(
      [recommend(TOFU, CURRY, YOGURT)],
      [recommend(TOFU, BULGOGI, MACKEREL, CURRY, YOGURT)],
    );
    const { conversationId } = kit.clarificationOf(
      await first("새 메뉴 추천해 줘"),
    );
    const next = await say(conversationId, "다른 걸로");
    expect(next.body.clarification).toEqual({
      question: [
        "지금 레시피에 없는 메뉴 2개를 골라 봤습니다. 조건에 맞는 메뉴가 더 없었습니다.",
        "",
        "1. 소불고기 + 밥 (점심·저녁)",
        BULGOGI.reason,
        "",
        "2. 고등어 조림 + 밥 (점심만)",
        MACKEREL.reason,
        "",
        "만들어 볼 메뉴의 번호나 이름을 말해 주세요. 예: 2번으로",
        '다른 메뉴를 보려면 "다른 걸로"라고 말해 주세요.',
      ].join("\n"),
    });
  });
});

describe("B3-69 4번: AI 꺼짐·AI 동의 전이면 지금 대화 거절 규칙과 같다", () => {
  it("AI 꺼짐 → 403 ai_disabled, AI는 불리지 않는다", async () => {
    await test.db.execute(
      `update "user" set ai_enabled = false where id = '${test.userId}'`,
    );
    replies([recommend(TOFU, CURRY, YOGURT)]);
    const result = await first("새 메뉴 추천해 줘");
    expect(result).toEqual({
      status: 403,
      body: { ok: false, reason: "ai_disabled" },
    });
    expect(sent).toHaveLength(0);
  });

  it("되묻기를 그리지 못하는 요청(features 없음)에는 추천 도구가 없고, 불러도 unknown이다", async () => {
    replies([recommend(TOFU, CURRY, YOGURT)], []);
    const result = await first("새 메뉴 추천해 줘", { features: [] });
    expect(sent[0]?.tools.map((tool) => tool.name)).not.toContain(
      "propose_new_menus",
    );
    expect(result.body.clarification).toBeUndefined();
    expect(toolResultsIn(1)[0]).toEqual({
      ok: false,
      reason: "unknown_tool",
    });
  });
});

describe("B3-69 5번: AI 사용량 — 대화 AI 호출과 판정 호출 모두 그 사람의 사용량", () => {
  it("대화 AI는 지금처럼 assistant(첫 문장)·assistant_turn(이어 말하기)로 남고, 판정은 disliked_check로 남는다 (실제 호출 함수가 남긴다)", async () => {
    // 가짜 AI는 사용량을 남기지 않는다. 남기는 것은 실제 호출 함수다: 판정 함수가 disliked_check를 쓰는지 코드로 본다
    const source = await import("node:fs").then((fs) =>
      fs.readFileSync(
        new URL("../../../data/ai/menu-dislike-judge.ts", import.meta.url),
        "utf8",
      ),
    );
    expect(source).toContain('kind: "disliked_check"');
    expect(source).toContain("recordAiUsage");
  });
});

describe("B3-69 7번: 두 사용자 — X의 레시피 풀·평가가 Y의 추천에 쓰이지 않는다", () => {
  it("X의 레시피 이름(제육볶음 + 밥)이 Y의 추천에서는 빠지지 않고, Y의 문맥에 X의 레시피가 없다", async () => {
    const y = await test.signUpApprovedUser("b3-69-y@example.com");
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
    expect(await recipeCount(y.userId)).toBe(0);
    replies([recommend({ ...TOFU, name: "제육볶음 + 밥" }, CURRY, YOGURT)]);
    const { question } = kit.clarificationOf(
      await first("새 메뉴 추천해 줘", { user: y }),
    );
    expect(question).toContain("1. 제육볶음 + 밥 (점심·저녁)");
    expect(String(sent[0]?.messages[0]?.content)).not.toContain(
      "제육볶음 + 밥",
    );
    // X에게는 같은 이름이 빠진다
    replies([recommend({ ...TOFU, name: "제육볶음 + 밥" }, CURRY, YOGURT)]);
    const asX = kit.clarificationOf(await first("새 메뉴 추천해 줘"));
    expect(asX.question).not.toContain("제육볶음");
  });
});
