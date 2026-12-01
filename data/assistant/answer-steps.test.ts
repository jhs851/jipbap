import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { recipes } from "../../db/schema.ts";
import type { TestDatabase } from "../../db/testing/test-database.ts";
import { TEST_OWNER } from "../../db/testing/test-owner.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "../testing/seeded-database.ts";
import {
  type AskAssistantModel,
  createAssistantProposal,
  type ModelReply,
} from "./proposal.ts";

// B-5 "만드는 법" 질문 (B2-30 5번이 바뀜): 레시피에 적어 둔 만드는 법 그대로 답, 없으면 no_recipe_steps. AI는 가짜.

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});
beforeEach(async () => {
  await restoreSeededState(test);
  await test.db.update(recipes).set({ steps: null });
});
afterAll(async () => {
  await test.close();
});

function scripted(recipeName: string) {
  let calls = 0;
  const askModel: AskAssistantModel = async () => {
    calls += 1;
    const toolUses =
      calls === 1
        ? [{ id: "t1", name: "answer_recipe_steps", input: { recipeName } }]
        : [];
    const reply: ModelReply = {
      stopReason: toolUses.length === 0 ? "end_turn" : "tool_use",
      content: toolUses.map((use) => ({ type: "tool_use" as const, ...use })),
      toolUses,
    };
    return reply;
  };
  return { askModel, calls: () => calls };
}

async function ask(recipeName: string) {
  const model = scripted(recipeName);
  const result = await createAssistantProposal(
    {
      text: `${recipeName} 어떻게 만들어?`,
      viewedWeek: "2026-11-30",
      selectedDay: null,
    },
    {
      userId: TEST_OWNER,
      db: test.db,
      today: "2026-12-02",
      askModel: model.askModel,
    },
  );
  if (!result.ok || !("proposal" in result)) throw new Error("목록이 아니다");
  return { proposal: result.proposal, calls: model.calls() };
}

const STEPS =
  "1. 돼지고기를 양념에 재운다.\n2. 센불에 5분 볶는다.\n\n메모: 고추장 2큰술";

describe("만드는 법 답 (answer_recipe_steps)", () => {
  it("적어 둔 만드는 법을 서버가 줄 바꿈 그대로 답으로 준다. 숫자가 있어도 답 검사를 통과하고, AI 호출은 1번이다", async () => {
    await test.db
      .update(recipes)
      .set({ steps: STEPS })
      .where(eq(recipes.name, "제육볶음 + 밥"));

    const { proposal, calls } = await ask("제육볶음");
    expect(proposal).toEqual({
      lines: [],
      notes: [],
      answer: `제육볶음 + 밥 만드는 법\n${STEPS}`,
    });
    expect(calls).toBe(1);
  });

  it("만드는 법이 비어 있으면 답 대신 no_recipe_steps 사유(레시피 이름, 화면 recipes)", async () => {
    const { proposal } = await ask("제육볶음");
    expect(proposal.answer).toBeNull();
    expect(proposal.notes).toEqual([
      expect.objectContaining({
        reason: "no_recipe_steps",
        quote: "제육볶음 + 밥",
        screen: "recipes",
      }),
    ]);
  });

  it("없는 레시피는 recipe_not_found, 점심·저녁에 같은 이름이 있으면 recipe_ambiguous와 후보", async () => {
    expect((await ask("마라탕")).proposal.notes).toEqual([
      expect.objectContaining({ reason: "recipe_not_found", quote: "마라탕" }),
    ]);
    expect((await ask("돼지 목살 구이")).proposal.notes).toEqual([
      expect.objectContaining({
        reason: "recipe_ambiguous",
        candidates: [
          { name: "돼지 목살 구이 + 밥", slot: "lunch" },
          { name: "돼지 목살 구이 + 밥", slot: "dinner" },
        ],
      }),
    ]);
  });
});
