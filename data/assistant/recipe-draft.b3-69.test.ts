import { describe, expect, it } from "vitest";
import { RecipeDraftModelOutput } from "../../domain/recipe-draft.ts";
import { RECIPE_DRAFT_SYSTEM } from "../ai/recipe-draft-model.ts";

// B3-69 추천 메뉴로 만든 초안 이름 (리더십 결정 2026-12-11, designer D3-37 (나), api-v3 14.5·16.5).
// 실제 AI 확인에서 추천 "소고기 양파 덮밥"의 초안 이름이 "소고기 양파 덮밥 + 밥"이 됐다. 지시문 문장만 확인한다 (실제 AI 호출 없음).

describe("B3-69 이름에 밥이 든 메뉴는 ' + 밥'을 붙이지 않는다", () => {
  it("지시문이 밥 메뉴에는 ' + 밥'을 붙이지 않게 한다", () => {
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "다만 이름에 밥이 든 메뉴(덮밥·볶음밥·비빔밥·주먹밥·김밥·리조또 등)에는 ' + 밥'을 붙이지 않는다('소고기 양파 덮밥'은 그대로 '소고기 양파 덮밥')",
    );
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "점심·저녁은 '… + 밥' 꼴 이름(이름에 밥이 든 메뉴는 그 이름 그대로)이고 현미밥이 들어간다",
    );
  });

  it("밥 메뉴도 밥은 현미밥 1개만 넣는다", () => {
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "이름에 밥이 든 메뉴도 밥은 현미밥 1개만 넣는다: 그 메뉴의 밥을 현미밥 줄로 넣고, 쌀밥·흰밥 같은 밥 줄을 따로 더하거나 현미밥을 두 줄 넣지 않는다",
    );
  });

  it("구조화 출력의 이름 설명도 같은 규칙이다", () => {
    expect(RecipeDraftModelOutput.shape.name.description).toContain(
      "이름에 밥이 든 메뉴(덮밥·볶음밥·비빔밥·주먹밥·김밥·리조또 등)는 ' + 밥'을 붙이지 않음",
    );
  });

  it("다른 점심·저녁 메뉴의 ' + 밥' 규칙은 그대로다", () => {
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "점심·저녁이면 그 이름 뒤에 ' + 밥'만 붙인다",
    );
  });
});
