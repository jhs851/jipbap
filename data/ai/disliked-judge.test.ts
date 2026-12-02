import { describe, expect, it, vi } from "vitest";
import {
  type AskJudgeModel,
  buildDislikedJudgePrompt,
  createDislikedRecipeJudge,
  DISLIKED_JUDGE_SYSTEM,
} from "./disliked-judge.ts";

// B2-15 6번 (v2 Q32): 일요일 초안의 싫어하는 재료 판정. AI 호출(askModel)을 가짜로 바꿔 끼워
// 넘기는 프롬프트와 결과 검사를 본다. 실제 Claude API 호출은 심바가 키를 넣은 뒤 확인한다.

const RECIPES = [
  {
    id: 3,
    name: "차돌박이 숙주볶음 + 밥",
    meal: "lunch" as const,
    ingredientNames: ["차돌박이", "숙주", "현미밥", "김치"],
  },
  {
    id: 9,
    name: "테스트 양배추볶음 + 밥",
    meal: "dinner" as const,
    ingredientNames: ["양배추", "현미밥"],
  },
];
const TEXT =
  "김치·양파·마늘·김을 제외한 대부분의 채소. (숙주는 기존 플랜에서 차돌박이 볶음용으로 써 왔으므로 예외)";

describe("싫어하는 재료 판정기", () => {
  it("문장과 레시피(id, 이름, 재료)를 프롬프트로 넘기고, 모델이 고른 id를 돌려준다", async () => {
    const askModel = vi.fn<AskJudgeModel>(async () => ({
      excludedRecipeIds: [9],
    }));
    const judge = createDislikedRecipeJudge(askModel);

    const result = await judge({ dislikedText: TEXT, recipes: RECIPES });

    expect(result).toEqual({ ok: true, excludedRecipeIds: [9] });
    expect(askModel).toHaveBeenCalledWith({
      system: DISLIKED_JUDGE_SYSTEM,
      prompt: buildDislikedJudgePrompt({
        dislikedText: TEXT,
        recipes: RECIPES,
      }),
    });
    const prompt = askModel.mock.calls[0]?.[0].prompt ?? "";
    expect(prompt).toContain(TEXT);
    expect(prompt).toContain(
      "- id 9: 테스트 양배추볶음 + 밥 (재료: 양배추, 현미밥)",
    );
  });

  it("넘기지 않은 id와 중복 id는 버린다", async () => {
    const judge = createDislikedRecipeJudge(async () => ({
      excludedRecipeIds: [9, 9, 404],
    }));

    expect(await judge({ dislikedText: TEXT, recipes: RECIPES })).toEqual({
      ok: true,
      excludedRecipeIds: [9],
    });
  });

  it("모델이 거절하거나 형식이 맞지 않으면(null) 판정 실패다", async () => {
    const judge = createDislikedRecipeJudge(async () => null);

    expect(await judge({ dislikedText: TEXT, recipes: RECIPES })).toEqual({
      ok: false,
    });
  });

  it("호출이 실패하면 예외가 그대로 나간다 (createSundayDraft가 판정 실패로 다룬다)", async () => {
    const judge = createDislikedRecipeJudge(async () => {
      throw new Error("AI 서비스에 닿지 못했다");
    });

    await expect(
      judge({ dislikedText: TEXT, recipes: RECIPES }),
    ).rejects.toThrow();
  });

  it("지시에 예외 재료와 애매하면 빼지 않는다는 규칙이 있다", () => {
    expect(DISLIKED_JUDGE_SYSTEM).toContain("예외");
    expect(DISLIKED_JUDGE_SYSTEM).toContain("애매하면 빼지 않는다");
  });
});
