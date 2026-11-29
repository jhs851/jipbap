import { describe, expect, it } from "vitest";
import {
  ASSISTANT_ANSWER_MAX_LENGTH,
  checkAssistantAnswer,
  numbersIn,
} from "./assistant-answer.ts";

// B2-30 6번: 답에 나온 숫자를 읽은 값과 비교하는 검사.

describe("numbersIn", () => {
  it("정수, 소수, 세 자리 쉼표, 날짜의 숫자를 꺼낸다", () => {
    expect(numbersIn("1,685 kcal, 148.5 g, 목살 510 g")).toEqual([
      1685, 148.5, 510,
    ]);
    expect(numbersIn('{"date":"2026-12-09","proteinG":118}')).toEqual([
      2026, 12, 9, 118,
    ]);
    expect(numbersIn("12월 9일(수)")).toEqual([12, 9]);
    expect(numbersIn("숫자 없음")).toEqual([]);
  });

  it("세 자리 묶음이 아닌 쉼표는 숫자를 나눈다 (1,2는 1과 2)", () => {
    expect(numbersIn("1,2")).toEqual([1, 2]);
    expect(numbersIn("10,000 g")).toEqual([10000]);
  });
});

describe("checkAssistantAnswer", () => {
  const SOURCES = [
    '{"days":[{"date":"2026-12-09","kcal":1645,"proteinG":118},{"date":"2026-12-11","proteinG":125}],"standard":{"dailyProteinG":165}}',
    "문장: 이번 주 단백질 모자란 날?",
  ];

  it("답의 숫자가 모두 읽은 값에 있으면 앞뒤 공백을 뗀 답이 온다", () => {
    expect(
      checkAssistantAnswer(
        "  수요일(12월 9일) 118 g, 금요일(12월 11일) 125 g이에요. 기준 165 g, 수요일 1,645 kcal.  ",
        SOURCES,
      ),
    ).toEqual({
      ok: true,
      text: "수요일(12월 9일) 118 g, 금요일(12월 11일) 125 g이에요. 기준 165 g, 수요일 1,645 kcal.",
    });
  });

  it("읽은 값에 없는 숫자가 있으면 거절하고 그 숫자를 알려 준다", () => {
    expect(checkAssistantAnswer("수요일 단백질 152 g", SOURCES)).toEqual({
      ok: false,
      reason: "unverified_numbers",
      numbers: [152],
    });
    // 반올림한 소수도 읽은 값이 아니다
    expect(checkAssistantAnswer("118.4 g", SOURCES)).toMatchObject({
      ok: false,
      numbers: [118.4],
    });
  });

  it("세어서 말하는 작은 수(0~7)는 읽은 값에 없어도 된다. 8부터는 있어야 한다", () => {
    expect(checkAssistantAnswer("모자란 날은 2일이에요.", SOURCES).ok).toBe(
      true,
    );
    expect(checkAssistantAnswer("0일, 7일", SOURCES).ok).toBe(true);
    expect(checkAssistantAnswer("8일", SOURCES)).toMatchObject({
      ok: false,
      numbers: [8],
    });
    expect(checkAssistantAnswer("2.5일", SOURCES)).toMatchObject({
      ok: false,
      numbers: [2.5],
    });
  });

  it("숫자가 없는 답은 그대로 받는다", () => {
    expect(checkAssistantAnswer("모자란 날이 없어요.", SOURCES)).toEqual({
      ok: true,
      text: "모자란 날이 없어요.",
    });
  });

  it("빈 답(공백뿐)은 empty, 1,000자를 넘으면 too_long이다. 1,000자는 받는다", () => {
    expect(checkAssistantAnswer("   ", SOURCES)).toEqual({
      ok: false,
      reason: "empty",
      numbers: [],
    });
    const atLimit = "가".repeat(ASSISTANT_ANSWER_MAX_LENGTH);
    expect(checkAssistantAnswer(atLimit, SOURCES).ok).toBe(true);
    expect(checkAssistantAnswer(`${atLimit}가`, SOURCES)).toEqual({
      ok: false,
      reason: "too_long",
      numbers: [],
    });
    // 글자 수는 이모지 하나를 1자로 센다
    expect(checkAssistantAnswer("🍚".repeat(1000), SOURCES).ok).toBe(true);
  });
});
