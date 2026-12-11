import { beforeEach, describe, expect, it, vi } from "vitest";
import { setUpRouteTestDatabase } from "../../../data/testing/route-test-database.ts";
import { BUNDLE_BA_CHAT_FEATURE } from "../../../domain/assistant-ingredient-action.ts";
import { CONVERSATION_FEATURE } from "../../../domain/conversation.ts";
import { apiRequest, jsonRequest } from "../_shared/testing/route-request.ts";
import {
  type Call,
  createTalkKit,
  type Line,
} from "../_shared/testing/talk-kit.ts";

/*
 * 묶음 바 B3-64 대화 도구: 새 재료 만들기 (C-10). 서버, 가짜 AI. docs/api-v3.md 14.3, design-v3 57장.
 * 실제 route.ts(첫 문장, 이어 말하기, 적용)를 부르고 DB만 메모리 DB로 바꾼다. 실제 Claude는 부르지 않는다.
 */

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const askModel = vi.hoisted(() => vi.fn());
vi.mock("../../../data/ai/assistant-model.ts", () => ({
  askClaudeAssistant: askModel,
}));

const { POST: proposeRoute } = await import("../assistant/proposals/route.ts");
const { POST: applyRoute } = await import(
  "../assistant/proposals/apply/route.ts"
);
const { POST: messageRoute } = await import(
  "./[conversationId]/messages/route.ts"
);
const staplesRoute = await import("../staples/route.ts");
const settingsRoute = await import("../settings/route.ts");

const TODAY = "2026-12-07";
const FEATURES = [CONVERSATION_FEATURE, BUNDLE_BA_CHAT_FEATURE];

const test = setUpRouteTestDatabase({ today: TODAY });
const kit = createTalkKit({
  askModel,
  routes: { propose: proposeRoute, message: messageRoute, apply: applyRoute },
  today: TODAY,
  features: FEATURES,
});
const { replies, toolResultsIn, first, say, proposalOf, apply, sent } = kit;

beforeEach(async () => {
  askModel.mockReset();
  await test.enableAi();
});

const create = (
  name: string,
  unit: string | null = null,
  category = "veg_seasoning",
): Call => ({
  name: "propose_create_ingredient",
  input: { name, category, unit },
});
const staple = (ingredientName: string, isStaple = true): Call => ({
  name: "propose_set_staple",
  input: { ingredientName, isStaple },
});
const query = (ingredientName: string, coupangQuery: string): Call => ({
  name: "propose_update_ingredient",
  input: { ingredientName, coupangQuery, changesNutrition: false },
});
const ask = (question: string): Call => ({
  name: "ask_clarification",
  input: { question },
});

/** SQL 글자 하나 (테스트 값만 넣는다). */
function lit(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

async function ingredientRow(name: string, userId = test.userId) {
  const result = await test.db.execute(
    `select name, category, unit, is_staple as "isStaple", is_fixed_staple as "isFixedStaple",
       coupang_query as "coupangQuery", pack_size as "packSize", nutrition_kcal as "nutritionKcal", nutrition_protein_g as "nutritionProteinG"
     from ingredients where user_id = ${lit(userId)} and name = ${lit(name)}`,
  );
  return result.rows[0];
}

async function ingredientCount(userId = test.userId) {
  const result = await test.db.execute(
    `select id from ingredients where user_id = ${lit(userId)}`,
  );
  return result.rows.length;
}

/** 같은 사람에게 재료를 바로 넣는다 (다른 곳에서 생긴 재료). */
async function insertIngredient(name: string, unit: string | null) {
  await test.db.execute(
    `insert into ingredients (user_id, name, category, unit, coupang_query)
     values (${lit(test.userId)}, ${lit(name)}, 'veg_seasoning', ${unit === null ? "null" : lit(unit)}, ${lit(name)})`,
  );
}

/** 설정 화면의 상시 재고 이름들 (GET /api/staples). */
async function stapleNames(): Promise<string[]> {
  const { view } = await (
    await staplesRoute.GET(apiRequest("GET", "/api/staples"))
  ).json();
  return view.staples.map((item: { name: string }) => item.name);
}

function types(lines: readonly Line[]) {
  return lines.map((line) => line.preview.action.type);
}

describe("B3-64 1번: '간장 상시 재고에 넣어 줘'(간장 없음) → 새 재료 줄 + 상시 재고 줄, 적용 전에는 저장 없음", () => {
  it("두 줄이 새 재료 → 상시 재고 순서이고, 상시 재고 줄이 새 재료 줄을 가리킨다. 적용하면 분량 없는 재료가 생겨 상시 재고에 든다", async () => {
    const before = await ingredientCount();
    replies([create("간장"), staple("간장")], []);
    const { lines, notes } = proposalOf(
      await first("간장 상시 재고에 넣어 줘"),
    );
    expect(notes).toEqual([]);
    expect(lines.map((line) => line.preview.action)).toEqual([
      {
        type: "create_ingredient",
        name: "간장",
        category: "veg_seasoning",
        unit: null,
      },
      {
        type: "set_new_ingredient_staple",
        ingredientName: "간장",
        isStaple: true,
      },
    ]);
    const [newLine, stapleLine] = lines as [Line, Line];
    expect(newLine.dependsOnLineId).toBeUndefined();
    expect(stapleLine.dependsOnLineId).toBe(newLine.id);
    expect(newLine.preview.outcome).toEqual({
      ok: true,
      ingredient: { name: "간장", category: "veg_seasoning", unit: null },
    });
    expect(newLine.preview.fields).toEqual([
      { field: "name", before: null, after: "간장" },
      { field: "category", before: null, after: "veg_seasoning" },
    ]);
    expect(stapleLine.preview.fields).toEqual([
      { field: "isStaple", before: false, after: true },
    ]);
    // AI가 받은 도구 결과: 새 재료가 먼저 돌았다
    expect(toolResultsIn(1)).toMatchObject([
      { ok: true, action: { type: "create_ingredient" } },
      { ok: true, action: { type: "set_new_ingredient_staple" } },
    ]);

    // 적용 전: 아무것도 저장되지 않았다
    expect(await ingredientCount()).toBe(before);
    expect(await ingredientRow("간장")).toBeUndefined();

    expect((await apply(lines)).body).toEqual({ ok: true, applied: 2 });
    expect(await ingredientRow("간장")).toMatchObject({
      name: "간장",
      category: "veg_seasoning",
      unit: null,
      isStaple: true,
      isFixedStaple: false,
      coupangQuery: "간장",
      packSize: null,
      nutritionKcal: null,
    });
    expect(await stapleNames()).toContain("간장");
  });

  it("단위를 말하면(간장 ml로) 그 단위로 만들고 영양 값은 없다", async () => {
    replies([create("간장", "ml"), staple("간장")], []);
    const { lines } = proposalOf(await first("간장 ml로 상시 재고에 넣어 줘"));
    expect(lines[0]?.preview.action).toMatchObject({ unit: "ml" });
    expect((await apply(lines)).body).toEqual({ ok: true, applied: 2 });
    expect(await ingredientRow("간장")).toMatchObject({
      unit: "ml",
      isStaple: true,
      nutritionKcal: null,
      nutritionProteinG: null,
    });
  });

  it("상시 재고 줄을 빼고 새 재료 줄만 적용하면 상시 재고가 아닌 재료로 생긴다", async () => {
    replies([create("간장"), staple("간장")], []);
    const { lines } = proposalOf(await first("간장 상시 재고에 넣어 줘"));
    expect((await apply(lines.slice(0, 1))).body).toEqual({
      ok: true,
      applied: 1,
    });
    expect(await ingredientRow("간장")).toMatchObject({ isStaple: false });
    expect(await stapleNames()).not.toContain("간장");
  });

  it("새 재료 줄을 빼고 기대는 줄만 적용하면 new_ingredient_missing으로 거절되고 아무것도 생기지 않는다 (design-v3 57.5-5)", async () => {
    replies([create("간장"), staple("간장")], []);
    const { lines } = proposalOf(await first("간장 상시 재고에 넣어 줘"));
    expect((await apply(lines.slice(1))).body).toEqual({
      ok: false,
      reason: "rejected",
      rejected: [{ index: 0, reason: "new_ingredient_missing" }],
    });
    expect(await ingredientRow("간장")).toBeUndefined();
  });

  it("미리 본 뒤 다른 곳에서 같은 이름 재료가 생기면 changed_since_proposal이고 반쯤 만들어진 것이 없다", async () => {
    replies([create("간장"), staple("간장")], []);
    const { lines } = proposalOf(await first("간장 상시 재고에 넣어 줘"));
    await insertIngredient("간장", "ml");
    const applied = await apply(lines);
    expect(applied.body).toMatchObject({
      ok: false,
      reason: "rejected",
      rejected: [{ index: 0, reason: "changed_since_proposal" }],
    });
    expect(await ingredientRow("간장")).toMatchObject({
      unit: "ml",
      isStaple: false,
    });
  });

  it("재료가 둘이면(맛술이랑 식초도) 새 재료 → 상시 재고 → 새 재료 → 상시 재고 순서다. AI가 섞어 불러도 서버가 맞춘다", async () => {
    replies(
      [create("맛술"), create("식초"), staple("맛술"), staple("식초")],
      [],
    );
    const { lines } = proposalOf(
      await first("맛술이랑 식초도 상시 재고에 넣어 줘"),
    );
    expect(
      lines.map((line) => [
        line.id,
        line.preview.action.type,
        line.preview.action.name ?? line.preview.action.ingredientName,
        line.dependsOnLineId ?? null,
      ]),
    ).toEqual([
      ["line-1", "create_ingredient", "맛술", null],
      ["line-2", "set_new_ingredient_staple", "맛술", "line-1"],
      ["line-3", "create_ingredient", "식초", null],
      ["line-4", "set_new_ingredient_staple", "식초", "line-3"],
    ]);
    // 맛술 쪽만 빼고(새 재료 줄과 함께 빠지는 줄) 적용
    expect((await apply(lines.slice(2))).body).toEqual({
      ok: true,
      applied: 2,
    });
    expect(await ingredientRow("맛술")).toBeUndefined();
    expect(await ingredientRow("식초")).toMatchObject({ isStaple: true });
  });

  it("상시 재고 도구를 먼저 부르고 새 재료 도구를 뒤에 불러도 같은 응답이면 새 재료가 먼저 돈다", async () => {
    replies([staple("간장"), create("간장")], []);
    const { lines, notes } = proposalOf(
      await first("간장 상시 재고에 넣어 줘"),
    );
    expect(notes).toEqual([]);
    expect(types(lines)).toEqual([
      "create_ingredient",
      "set_new_ingredient_staple",
    ]);
  });

  it("검색어도 새 재료에 기대는 줄로 온다 (맛술, 검색어 '미림')", async () => {
    replies([create("맛술", "ml"), query("맛술", "미림")], []);
    const { lines } = proposalOf(
      await first("맛술 ml로 만들고 검색어는 미림으로 해 줘"),
    );
    expect(lines.map((line) => line.preview.action)).toEqual([
      {
        type: "create_ingredient",
        name: "맛술",
        category: "veg_seasoning",
        unit: "ml",
      },
      {
        type: "set_new_ingredient_query",
        ingredientName: "맛술",
        coupangQuery: "미림",
      },
    ]);
    expect(lines[1]?.dependsOnLineId).toBe("line-1");
    expect((await apply(lines)).body).toEqual({ ok: true, applied: 2 });
    expect(await ingredientRow("맛술")).toMatchObject({
      coupangQuery: "미림",
      isStaple: false,
    });
  });

  it("새 재료와 상관없는 줄은 제자리, 새 재료 묶음은 그 묶음 첫 자리에 온다", async () => {
    replies([staple("양파"), create("간장"), staple("간장")], []);
    const { lines } = proposalOf(
      await first("양파랑 간장 상시 재고에 넣어 줘"),
    );
    expect(types(lines)).toEqual([
      "set_staple",
      "create_ingredient",
      "set_new_ingredient_staple",
    ]);
    expect(lines[0]?.dependsOnLineId).toBeUndefined();
    expect(lines[2]?.dependsOnLineId).toBe("line-2");
  });
});

describe("B3-64 2번: 같은 이름 재료가 있으면 새 재료를 만들지 않고 기존 재료를 쓴다 (C-5와 같은 비교: 앞뒤 공백만 뗀다)", () => {
  it("간장이 있음: 새 재료 도구는 ingredient_exists를 AI에게 돌려주고, 목록에는 기존 재료의 상시 재고 줄만 온다", async () => {
    await insertIngredient("간장", null);
    const before = await ingredientCount();
    replies([create(" 간장 "), staple("간장")], []);
    const { lines, notes } = proposalOf(
      await first("간장 상시 재고에 넣어 줘"),
    );
    expect(toolResultsIn(1)[0]).toEqual({
      ok: false,
      reason: "ingredient_exists",
    });
    expect(notes).toEqual([]);
    expect(types(lines)).toEqual(["set_staple"]);
    expect(lines[0]?.dependsOnLineId).toBeUndefined();
    expect((await apply(lines)).body).toEqual({ ok: true, applied: 1 });
    expect(await ingredientCount()).toBe(before);
    expect(await ingredientRow("간장")).toMatchObject({ isStaple: true });
  });

  it("새 재료 도구만 부르고 다른 줄이 없으면 사유 ingredient_exists(quote 이름)가 남는다", async () => {
    replies([create("양파")], []);
    const { lines, notes } = proposalOf(await first("양파 재료 만들어 줘"));
    expect(lines).toEqual([]);
    expect(notes).toMatchObject([
      {
        reason: "ingredient_exists",
        quote: "양파",
        actionType: "new_ingredient",
      },
    ]);
  });
});

describe("B3-64 3번: 단위가 목록 밖이면 줄을 만들지 않는다 — AI에게 unsupported_unit을 돌려줘 되묻게 한다", () => {
  it("'간장 큰술로' → unsupported_unit → AI가 되묻고, 'ml'이라고 답하면 두 줄", async () => {
    replies(
      [create("간장", "큰술"), staple("간장")],
      [ask("간장의 단위를 g·ml·개·모·봉·스쿱·쪽 가운데 무엇으로 할까요?")],
      [create("간장", "ml"), staple("간장")],
      [],
    );
    const started = await first("간장 큰술로 상시 재고에 넣어 줘");
    const { conversationId } = kit.clarificationOf(started);
    expect(toolResultsIn(1)[0]).toEqual({
      ok: false,
      reason: "unsupported_unit",
    });
    const reply = await say(conversationId, "ml");
    const { lines, notes } = proposalOf(reply);
    expect(notes).toEqual([]);
    expect(lines[0]?.preview.action).toMatchObject({ unit: "ml" });
    expect((await apply(lines, conversationId)).body).toEqual({
      ok: true,
      applied: 2,
    });
  });

  it("되묻지 않고 두면 사유 unsupported_unit(quote 재료 이름, currentValues 말한 단위)이고 줄이 없다", async () => {
    replies([create("간장", "큰술")], []);
    const { lines, notes } = proposalOf(
      await first("간장 큰술로 상시 재고에 넣어 줘"),
    );
    expect(lines).toEqual([]);
    expect(notes).toMatchObject([
      {
        reason: "unsupported_unit",
        quote: "간장",
        currentValues: [{ field: "unit", value: "큰술" }],
        actionType: "new_ingredient",
      },
    ]);
  });

  it("'분량 없음'·'none'·빈 글자는 분량 없음, 'ML'은 ml로 본다", async () => {
    for (const [unit, expected] of [
      ["분량 없음", null],
      ["none", null],
      ["", null],
      ["ML", "ml"],
    ] as const) {
      replies([create("간장", unit)], []);
      const { lines } = proposalOf(await first("간장 재료 만들어 줘"));
      expect(lines[0]?.preview.action, unit).toMatchObject({ unit: expected });
    }
  });

  it("이름이 비었거나 40자를 넘으면 invalid_input(fieldErrors name)", async () => {
    replies([create("  ")], []);
    expect(proposalOf(await first("재료 만들어 줘")).notes).toMatchObject([
      {
        reason: "invalid_input",
        fieldErrors: [{ field: "name", code: "required" }],
      },
    ]);
    replies([create("가".repeat(41))], []);
    expect(proposalOf(await first("재료 만들어 줘")).notes).toMatchObject([
      {
        reason: "invalid_input",
        fieldErrors: [{ field: "name", code: "too_long" }],
      },
    ]);
  });
});

describe("B3-64 4번: AI 꺼진 사람은 지금처럼 대화 꺼짐", () => {
  it("AI 꺼짐 → 403 ai_disabled, AI는 불리지 않는다", async () => {
    await test.db.execute(
      `update "user" set ai_enabled = false where id = '${test.userId}'`,
    );
    replies([create("간장")]);
    const result = await first("간장 상시 재고에 넣어 줘");
    expect(result.status).toBe(403);
    expect(result.body).toMatchObject({ ok: false, reason: "ai_disabled" });
    expect(sent).toHaveLength(0);
  });
});

describe("B3-64 5번: 새 재료 도구는 bundle_ba_chat을 알린 요청(1월 빌드)에만, 목록 맨 뒤에 — 빌드 8은 새 줄을 받지 않는다", () => {
  it("빌드 8의 features(conversation·body_info)에는 도구가 없고, 불러도 unknown_tool이며 줄이 없다", async () => {
    replies([create("간장"), staple("간장")], []);
    const result = await first("간장 상시 재고에 넣어 줘", {
      features: [CONVERSATION_FEATURE, "body_info", "bundle_ga_chat"],
    });
    expect(sent[0]?.tools.map((tool) => tool.name)).not.toContain(
      "propose_create_ingredient",
    );
    expect(toolResultsIn(1)[0]).toEqual({
      ok: false,
      reason: "unknown_tool",
    });
    const { lines, notes } = proposalOf(result);
    expect(lines).toEqual([]);
    expect(notes).toMatchObject([{ reason: "ingredient_not_found" }]);
  });

  it("bundle_ba_chat을 알리면 도구 목록 맨 뒤에 붙는다", async () => {
    replies([]);
    await first("음");
    expect(sent[0]?.tools.at(-1)?.name).toBe("propose_create_ingredient");
  });
});

describe("B3-64 7번: 두 사용자 — X가 대화로 만든 재료가 Y에게 없다", () => {
  it("X가 간장을 만들어 적용해도 Y의 재료·상시 재고에 없고, Y는 같은 이름을 따로 만들 수 있다", async () => {
    replies([create("간장"), staple("간장")], []);
    const asX = proposalOf(await first("간장 상시 재고에 넣어 줘"));
    expect((await apply(asX.lines)).body).toEqual({ ok: true, applied: 2 });

    const y = await test.signUpApprovedUser("b3-64-y@example.com");
    await test.enableAi(y.userId);
    // Y의 설정 (가입 때 기본값과 같다. 문맥을 만들 때 읽는다)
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
    expect(await ingredientRow("간장", y.userId)).toBeUndefined();
    replies([create("간장"), staple("간장")], []);
    const asY = proposalOf(
      await first("간장 상시 재고에 넣어 줘", { user: y }),
    );
    // Y의 문맥에 X의 간장이 없어 새 재료 줄이 온다
    expect(types(asY.lines)).toEqual([
      "create_ingredient",
      "set_new_ingredient_staple",
    ]);
    // Y의 문맥의 재료 줄에 X의 간장이 없다
    const context = String(sent[0]?.messages[0]?.content ?? "");
    const stapleLine = context
      .split("\n")
      .filter(
        (line) =>
          line.startsWith("상시 재고:") || line.startsWith("그 밖의 재료:"),
      );
    expect(stapleLine).toHaveLength(2);
    expect(stapleLine.join("\n")).not.toContain("간장");
    expect(await ingredientRow("간장", y.userId)).toBeUndefined();
    expect(await ingredientRow("간장")).toMatchObject({ isStaple: true });
  });
});
