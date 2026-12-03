import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { TestDatabase } from "../../db/testing/test-database.ts";
import { TEST_OWNER } from "../../db/testing/test-owner.ts";
import type { RecipeDraftModelOutput } from "../../domain/recipe-draft.ts";
import {
  type AskRecipeDraftModel,
  RECIPE_DRAFT_SYSTEM,
} from "../ai/recipe-draft-model.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "../testing/seeded-database.ts";
import { ASSISTANT_SYSTEM } from "./prompt.ts";
import {
  type AskAssistantModel,
  createAssistantProposal,
  listsIngredientAmounts,
  type ModelReply,
} from "./proposal.ts";

// BUG-GA-1 (qa-report-v3 QA3-02 7·10절, 2026-12-03 실제 호출): "… 레시피 추가해 줘. 참기름 1작은술, 식초 2큰술 넣어."에
// 대화 AI가 source menu(메뉴 이름만)를 골라 초안 AI가 적힌 재료를 보지 못했다 → 참기름·된장이 빠지고 재료를 새로 골랐다.
// 고침: 분량이 적힌 문장은 문장 전체를 자료로 넘기고(서버 검사 + 대화 지시문), 초안 지시문은 적힌 재료만·적힌 분량 그대로·이름 그대로.

const NAENGCHAE =
  "닭가슴살 냉채 레시피 추가해 줘. 오이무침 말고 닭가슴살 냉채로, 참기름 1작은술, 식초 2큰술 넣어.";
const JJIGAE = "찌개 레시피 추가해 줘. 고추장 1큰술, 된장 1/2큰술 넣어.";
const SHAKE = "바나나 셰이크 레시피 추가해 줘. 우유 200ml 넣어.";

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});

beforeEach(async () => {
  await restoreSeededState(test);
});

afterAll(async () => {
  await test.close();
});

/** 레시피 추가 도구 하나만 부르는 가짜 대화 AI. */
function assistantChoosing(input: Record<string, unknown>): AskAssistantModel {
  return async () => {
    const toolUses = [{ id: "t1", name: "propose_recipe_draft", input }];
    const reply: ModelReply = {
      stopReason: "tool_use",
      content: toolUses.map((use) => ({ type: "tool_use" as const, ...use })),
      toolUses,
    };
    return reply;
  };
}

/** 원칙대로 옮긴 초안: 적힌 재료만, 액체는 ml(1작은술 5, 1큰술 15), 장은 g, 이름은 원문 그대로. */
const NAENGCHAE_DRAFT: RecipeDraftModelOutput = {
  isRecipe: true,
  slot: "dinner",
  name: "닭가슴살 냉채 + 밥",
  mainProtein: "chicken",
  servings: null,
  ingredients: [
    {
      name: "닭가슴살",
      amount: null,
      unit: "g",
      category: "protein",
      coupangQuery: "닭가슴살",
      nutrition: null,
    },
    {
      name: "참기름",
      amount: 5,
      unit: "ml",
      category: "veg_seasoning",
      coupangQuery: "참기름",
      nutrition: { kcal: 828, proteinG: 0, carbG: 0, fatG: 92 },
    },
    {
      name: "식초",
      amount: 30,
      unit: "ml",
      category: "veg_seasoning",
      coupangQuery: "식초",
      nutrition: { kcal: 20, proteinG: 0, carbG: 1, fatG: 0 },
    },
  ],
  excludedIngredients: [],
  steps: null,
  otherRequests: false,
};

async function draftThroughChat(
  text: string,
  toolInput: Record<string, unknown>,
  output: RecipeDraftModelOutput = NAENGCHAE_DRAFT,
) {
  const prompts: string[] = [];
  const askRecipeModel: AskRecipeDraftModel = async (request) => {
    prompts.push(request.prompt);
    return output;
  };
  const result = await createAssistantProposal(
    { text, viewedWeek: "2026-11-30", selectedDay: null },
    {
      userId: TEST_OWNER,
      db: test.db,
      today: "2026-12-02",
      askModel: assistantChoosing(toolInput),
      askRecipeModel,
    },
  );
  return { result, prompts };
}

describe("BUG-GA-1: 분량이 적힌 문장을 알아본다", () => {
  it("qa 문장 셋(냉채·찌개·셰이크)과 붙여 넣은 글 모양은 분량이 적힌 문장이다", () => {
    expect(listsIngredientAmounts(NAENGCHAE)).toBe(true);
    expect(listsIngredientAmounts(JJIGAE)).toBe(true);
    expect(listsIngredientAmounts(SHAKE)).toBe(true);
    expect(listsIngredientAmounts("닭갈비 2인분\n닭가슴살 400g")).toBe(true);
    expect(listsIngredientAmounts("간장 반 큰술 넣은 계란밥 추가해 줘")).toBe(
      true,
    );
    expect(listsIngredientAmounts("두부 1모, 올리고당 1.5T")).toBe(true);
  });

  it("메뉴 이름만인 문장은 분량이 적힌 문장이 아니다 (메뉴 이름 길은 그대로)", () => {
    expect(listsIngredientAmounts("닭갈비 추가해 줘")).toBe(false);
    expect(listsIngredientAmounts("찌개 레시피 추가해 줘")).toBe(false);
    expect(listsIngredientAmounts("3분 카레 추가해 줘")).toBe(false);
    expect(
      listsIngredientAmounts("수요일 저녁 외식하고 닭갈비 추가해 줘"),
    ).toBe(false);
    expect(listsIngredientAmounts("2인분 닭갈비 추가해 줘")).toBe(false);
  });
});

describe("BUG-GA-1: 대화에서 초안으로 넘기는 자료", () => {
  it("대화 AI가 source menu를 골라도 분량이 적힌 문장이면 문장 전체를 <자료>로 넘긴다 (메뉴 이름만 넘기지 않는다)", async () => {
    const { result, prompts } = await draftThroughChat(NAENGCHAE, {
      source: "menu",
      menu: "닭가슴살 냉채",
      otherRequests: false,
    });

    expect(result).toMatchObject({ ok: true });
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain(`<자료>\n${NAENGCHAE}\n</자료>`);
    expect(prompts[0]).not.toContain("메뉴: 닭가슴살 냉채");
  });

  it("찌개 문장도 같다: 고추장·된장이 적힌 문장 전체가 자료로 간다", async () => {
    const { prompts } = await draftThroughChat(JJIGAE, {
      source: "menu",
      menu: "찌개",
      otherRequests: false,
    });

    expect(prompts[0]).toContain("고추장 1큰술, 된장 1/2큰술");
    expect(prompts[0]).not.toContain("메뉴: 찌개");
  });

  it("메뉴 이름만이면 지금처럼 메뉴 이름으로 넘기고 초안 AI가 재료를 고른다", async () => {
    const { prompts } = await draftThroughChat("닭갈비 추가해 줘", {
      source: "menu",
      menu: "닭갈비",
      otherRequests: false,
    });

    expect(prompts[0]).toContain("메뉴: 닭갈비");
    expect(prompts[0]).not.toContain("<자료>");
  });

  it("원칙대로 온 초안(참기름 5 ml, 식초 30 ml)은 서버가 빼거나 바꾸지 않고 현미밥만 더한다", async () => {
    const { result } = await draftThroughChat(NAENGCHAE, {
      source: "pasted_text",
      menu: null,
      otherRequests: false,
    });
    if (result.ok !== true || !("recipeDraft" in result)) {
      throw new Error("초안이 오지 않았다");
    }
    const draft = result.recipeDraft;
    if (draft === undefined) throw new Error("초안이 오지 않았다");

    expect(draft.input.name).toBe("닭가슴살 냉채 + 밥");
    const newLines = draft.input.ingredients.flatMap((line) =>
      line.kind === "new" ? [[line.name, line.amount, line.unit]] : [],
    );
    expect(newLines).toEqual(
      expect.arrayContaining([
        ["참기름", 5, "ml"],
        ["식초", 30, "ml"],
      ]),
    );
    expect(draft.input.ingredients).toHaveLength(4); // 닭가슴살·참기름·식초 + 서버의 현미밥
  });
});

describe("BUG-GA-1: 지시문에 고정한 문장", () => {
  it("초안 지시문: 적힌 재료만·빠뜨리지 않기, 적힌 분량 숫자 그대로, 이름 그대로, 메뉴 이름만이면 AI가 고름", () => {
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "적힌 재료는 양념 하나까지 빠뜨리지 않고 모두 넣고, 적히지 않은 재료는 더하지 않는다",
    );
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "'○○ 말고'로 뺀 메뉴의 재료도 넣지 않는다",
    );
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "단위만 바꾸고 숫자를 고치지 않는다(식초 2큰술 → 30 ml, 참기름 1작은술 → 5 ml)",
    );
    expect(RECIPE_DRAFT_SYSTEM).toContain("메뉴 이름에 든 재료는 넣는다");
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "그 밖에 적히지 않은 재료(단백질 파우더 등)는 더하지 않는다",
    );
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "이름은 원문이 말한 메뉴 이름을 그대로 쓴다",
    );
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "'찌개'를 '돼지고기 김치찌개'로 바꾸지 않는다",
    );
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "메뉴 이름만 받았으면(재료 목록 없음) 재료와 분량은 네가 고른다",
    );
  });

  it("대화 지시문: 재료나 분량이 하나라도 적힌 문장은 길이와 상관없이 pasted_text", () => {
    expect(ASSISTANT_SYSTEM).toContain(
      "문장에 재료나 분량이 하나라도 적혀 있으면",
    );
    expect(ASSISTANT_SYSTEM).toContain("길이와 상관없이 source pasted_text다");
    expect(ASSISTANT_SYSTEM).toContain("메뉴 이름만 말했을 때만 source menu다");
  });
});
