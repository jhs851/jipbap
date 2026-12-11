import { describe, expect, it } from "vitest";
import {
  type AssistantLogParts,
  assistantLogPathOf,
  bodyNumbersIn,
  MASKED,
  maskAssistantLogParts,
  maskBodyFields,
  maskNumbersInText,
} from "./assistant-log.ts";

// B3-76 6번·api-v3 19.2 가림 표를 줄마다 본다 (순수 함수). 값은 모두 지어낸 것이다(★24).

const parts = (overrides: Partial<AssistantLogParts>): AssistantLogParts => ({
  steps: [],
  reply: null,
  answerCheck: null,
  draft: null,
  weightChangeAnswered: false,
  ...overrides,
});

describe("19.2 표: 칸 이름으로 가림 (maskBodyFields)", () => {
  it("propose_save_body_profile 입력: 몸 정보 칸은 값이 있으면 [가림], null은 그대로", () => {
    expect(
      maskBodyFields({
        birthYear: 1991,
        sex: "male",
        heightCm: 175,
        weightKg: 75,
        skeletalMuscleKg: null,
        bmrKcal: null,
        bmrMeasuredOn: null,
        activity: "active",
        strengthTraining: true,
        goalKind: "lose",
        goalAmountKg: 5,
        goalWeeks: null,
        goalMonths: 3,
        goalUntil: null,
      }),
    ).toEqual({
      birthYear: MASKED,
      sex: MASKED,
      heightCm: MASKED,
      weightKg: MASKED,
      skeletalMuscleKg: null,
      bmrKcal: null,
      bmrMeasuredOn: null,
      activity: MASKED,
      strengthTraining: MASKED,
      goalKind: MASKED,
      goalAmountKg: MASKED,
      goalWeeks: null,
      goalMonths: MASKED,
      goalUntil: null,
    });
  });

  it("save_body_profile 미리 보기 action.input: heightSource는 그대로", () => {
    expect(
      maskBodyFields({
        type: "save_body_profile",
        input: { heightCm: 180, heightSource: "health", weightKg: 80 },
      }),
    ).toEqual({
      type: "save_body_profile",
      input: { heightCm: MASKED, heightSource: "health", weightKg: MASKED },
    });
  });

  it("record_weight: 몸무게·골격근량은 가리고 날짜는 그대로", () => {
    expect(
      maskBodyFields({
        type: "record_weight",
        date: "2027-01-04",
        weightKg: 73,
        skeletalMuscleKg: 33.1,
      }),
    ).toEqual({
      type: "record_weight",
      date: "2027-01-04",
      weightKg: MASKED,
      skeletalMuscleKg: MASKED,
    });
  });

  it("apply_daily_standard: 하루 기준(kcal·proteinG)은 그대로, standard.bmrKcal만 가림", () => {
    expect(
      maskBodyFields({
        ok: true,
        action: { type: "apply_daily_standard", kcal: 2140, proteinG: 150 },
        standard: {
          bmrSource: "calculated",
          bmrKcal: 1659.75,
          warnings: [],
          goalReached: false,
          remeasureBmr: false,
          numbersShownToUserOnly: false,
        },
      }),
    ).toEqual({
      ok: true,
      action: { type: "apply_daily_standard", kcal: 2140, proteinG: 150 },
      standard: {
        bmrSource: "calculated",
        bmrKcal: MASKED,
        warnings: [],
        goalReached: false,
        remeasureBmr: false,
        numbersShownToUserOnly: false,
      },
    });
  });

  it("바뀐 값(fields): 몸 정보 칸은 가리고 하루 기준 칸은 그대로", () => {
    expect(
      maskBodyFields([
        { field: "weightKg", before: 75, after: 73 },
        { field: "goalKind", before: null, after: "lose" },
        { field: "dailyKcal", before: 1800, after: 2140 },
      ]),
    ).toEqual([
      { field: "weightKg", before: MASKED, after: MASKED },
      { field: "goalKind", before: null, after: MASKED },
      { field: "dailyKcal", before: 1800, after: 2140 },
    ]);
  });

  it("사유의 지금 값: age_out_of_range의 age는 가리고 already_set의 하루 기준은 그대로", () => {
    expect(
      maskBodyFields({
        reason: "age_out_of_range",
        currentValues: [{ field: "age", value: 17 }],
      }),
    ).toEqual({
      reason: "age_out_of_range",
      currentValues: [{ field: "age", value: MASKED }],
    });
    expect(
      maskBodyFields({
        reason: "already_set",
        currentValues: [
          { field: "dailyKcal", value: 2140 },
          { field: "dailyProteinG", value: 150 },
        ],
      }),
    ).toEqual({
      reason: "already_set",
      currentValues: [
        { field: "dailyKcal", value: 2140 },
        { field: "dailyProteinG", value: 150 },
      ],
    });
  });

  it("칸 오류(errors)는 칸 이름과 코드만이라 그대로다", () => {
    const errors = {
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "weightKg", code: "out_of_range" }],
    };
    expect(maskBodyFields(errors)).toEqual(errors);
  });

  it("받은 값은 고치지 않는다", () => {
    const input = { weightKg: 73 };
    maskBodyFields(input);
    expect(input).toEqual({ weightKg: 73 });
  });
});

describe("19.2: AI가 쓴 글의 몸 값 숫자 (maskNumbersInText)", () => {
  it('"73"·"73.0"·"1,659.75"처럼 몸 값과 같은 숫자만 가린다', () => {
    expect(
      maskNumbersInText(
        "몸무게 73 kg(73.0), 기초대사량 1,659.75 kcal, 하루 2140 kcal",
        [73, 1659.75],
      ),
    ).toBe(
      `몸무게 ${MASKED} kg(${MASKED}), 기초대사량 ${MASKED} kcal, 하루 2140 kcal`,
    );
  });

  it("몸 값이 없으면 그대로다", () => {
    expect(maskNumbersInText("73킬로", [])).toBe("73킬로");
  });

  it("bodyNumbersIn은 몸 정보 칸의 숫자만 모은다", () => {
    expect(
      bodyNumbersIn({
        input: { weightKg: 73, date: "2027-01-04", kcal: 2140 },
        fields: [{ field: "heightCm", before: 170, after: 175 }],
        sex: "male",
      }).toSorted((a, b) => a - b),
    ).toEqual([73, 170, 175]);
  });
});

describe("maskAssistantLogParts: 한 줄을 한 번에", () => {
  it("도구 입력의 몸 값 → AI 답·되묻기·알림 조각·거른 답의 같은 숫자도 가린다", () => {
    const masked = maskAssistantLogParts(
      parts({
        steps: [
          {
            call: 1,
            tools: [
              {
                name: "propose_record_weight",
                input: { date: "2027-01-04", weightKg: 73 },
                result: {
                  ok: true,
                  action: { type: "record_weight", weightKg: 73 },
                },
              },
              {
                name: "report_unhandled",
                input: {
                  reason: "out_of_scope",
                  quote: "73 말고",
                  screen: null,
                },
                result: { ok: true },
              },
              {
                name: "ask_clarification",
                input: { question: "73 kg가 맞나요?" },
                result: { ok: true },
              },
            ],
          },
        ],
        reply: {
          kind: "proposal",
          text: "73 kg로 적을게요",
          lines: [
            {
              action: { type: "record_weight", weightKg: 73 },
              ok: true,
              reason: null,
              fields: null,
              changedSlots: 0,
              notices: [],
            },
          ],
          notes: [{ reason: "out_of_scope", quote: "73 말고" }],
        },
        answerCheck: {
          reason: "unverified_numbers",
          numbers: [73, 999],
          text: "73에서 999로",
        },
      }),
      [],
    );
    expect(JSON.stringify(masked)).not.toMatch(/(^|[^0-9])73([^0-9]|$)/);
    expect(masked.steps[0]?.tools.map((tool) => tool.input)).toEqual([
      { date: "2027-01-04", weightKg: MASKED },
      { reason: "out_of_scope", quote: `${MASKED} 말고`, screen: null },
      { question: `${MASKED} kg가 맞나요?` },
    ]);
    expect(masked.reply?.text).toBe(`${MASKED} kg로 적을게요`);
    expect(masked.answerCheck).toEqual({
      reason: "unverified_numbers",
      numbers: [MASKED, 999],
      text: `${MASKED}에서 999로`,
    });
  });

  it("문맥의 몸 값(부르는 쪽이 모은 것)도 AI 글에서 가린다", () => {
    const masked = maskAssistantLogParts(
      parts({
        reply: {
          kind: "answer",
          text: "1991년생이시네요",
          lines: [],
          notes: [],
        },
      }),
      [1991],
    );
    expect(masked.reply?.text).toBe(`${MASKED}년생이시네요`);
  });

  it("몸무게 변화 답(B3-63)이면 답 글 전체를 가린다", () => {
    const masked = maskAssistantLogParts(
      parts({
        steps: [
          {
            call: 1,
            tools: [
              {
                name: "answer_weight_change",
                input: { from: "2026-12-01", to: "2027-01-04" },
                result: { ok: true, answer: MASKED },
              },
            ],
          },
        ],
        reply: {
          kind: "answer",
          text: "12월 1일 75.0 kg → 1월 4일 73.0 kg",
          lines: [],
          notes: [],
        },
        weightChangeAnswered: true,
      }),
      [],
    );
    expect(masked.reply?.text).toBe(MASKED);
    expect(masked.steps[0]?.tools[0]?.input).toEqual({
      from: "2026-12-01",
      to: "2027-01-04",
    });
  });

  it("몸 값이 없는 줄은 그대로다 (식단·설정 할 일, 하루 기준)", () => {
    const plain = parts({
      steps: [
        {
          call: 1,
          tools: [
            {
              name: "propose_update_settings",
              input: { dailyKcal: 2000 },
              result: {
                ok: true,
                action: { type: "update_settings" },
                fields: [{ field: "dailyKcal", before: 1800, after: 2000 }],
                changedSlots: 0,
              },
            },
          ],
        },
      ],
      reply: {
        kind: "proposal",
        text: "2000으로 바꿀게요",
        lines: [],
        notes: [],
      },
    });
    const masked = maskAssistantLogParts(plain, []);
    expect(masked.steps).toEqual(plain.steps);
    expect(masked.reply).toEqual(plain.reply);
  });
});

describe("assistantLogPathOf (19.1)", () => {
  it("초안이면 recipe_draft, 대화 번호가 있으면 conversation, 아니면 sentence", () => {
    expect(assistantLogPathOf({ hasDraft: true, conversationId: 3 })).toBe(
      "recipe_draft",
    );
    expect(assistantLogPathOf({ hasDraft: false, conversationId: 3 })).toBe(
      "conversation",
    );
    expect(assistantLogPathOf({ hasDraft: false, conversationId: null })).toBe(
      "sentence",
    );
  });
});
