import { describe, expect, it } from "vitest";
import {
  DISLIKED_INGREDIENTS_MAX_LENGTH,
  parseDislikedIngredientsInput,
} from "./disliked-ingredients.ts";

// B2-12 2번: 싫어하는 재료 문장의 입력 검사. 길이는 글자 수로 센다 (DB의 char_length와 같다).

describe("parseDislikedIngredientsInput", () => {
  it("앞뒤 공백을 뗀 문장을 돌려준다. 빈 문장도 받는다", () => {
    expect(parseDislikedIngredientsInput({ text: " 오이, 가지 " })).toEqual({
      ok: true,
      text: "오이, 가지",
    });
    expect(parseDislikedIngredientsInput({ text: "   " })).toEqual({
      ok: true,
      text: "",
    });
  });

  it("최대 길이는 500자이고, 이모지도 한 글자로 센다", () => {
    expect(DISLIKED_INGREDIENTS_MAX_LENGTH).toBe(500);
    expect(parseDislikedIngredientsInput({ text: "🥒".repeat(500) }).ok).toBe(
      true,
    );
    expect(parseDislikedIngredientsInput({ text: "🥒".repeat(501) })).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "text", code: "too_long" }],
    });
  });

  it.each([
    [null],
    [undefined],
    ["오이"],
    [{}],
    [{ text: 1 }],
    [{ text: ["오이"] }],
  ])("%j는 not_text다", (input) => {
    expect(parseDislikedIngredientsInput(input)).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "text", code: "not_text" }],
    });
  });
});
