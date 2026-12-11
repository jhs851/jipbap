import { bodyPastTitle, hiddenBodyLineIds } from "./assistant-body-format";
import { lineContent } from "./assistant-line-format";
import { reasonMessage } from "./assistant-reasons";
import { initialChoices } from "./assistant-selection";
import {
  BODY_TODAY,
  bodyLine,
  DISCLAIMER,
  FIRST_SAVE_LINE,
  GA_INPUT,
  RECORD_LINE,
  standardLine,
} from "./testing/body-line-fixtures";
import { note } from "./testing/proposal-fixtures";

const FORMAT = {
  today: BODY_TODAY,
  recipeNameOf: () => null,
  names: { recipeName: () => null, ingredientName: () => null },
};

describe("F3-31 몸 정보 줄의 글 (design-v3 50.1)", () => {
  it("처음 넣는 몸 정보 저장: 값만, 오늘 몸무게는 새 기록, 목표 날짜까지", () => {
    const content = lineContent(FIRST_SAVE_LINE, null, FORMAT);
    expect(content.title).toBe("몸 정보 저장");
    expect(content.details).toEqual([
      "1991년생 · 남 · 키 175.0 cm",
      "오늘 몸무게 75.0 kg (새 기록)",
      "활동량 앉아서 지냄 · 근력 운동 함",
      "목표 감량 5.0 kg · 13주 → 2027.3.8(월)까지 70.0 kg",
    ]);
    expect(content.footnotes).toEqual([]);
  });

  it("고칠 때는 바뀌는 칸만, 오늘 몸무게가 건강 앱 줄이었으면 설명 줄", () => {
    const line = bodyLine(
      "edit",
      {
        type: "save_body_profile",
        input: {
          ...GA_INPUT,
          heightCm: 180,
          weightKg: 75,
        },
      },
      [
        { field: "heightCm", before: 175, after: 180 },
        { field: "weightKg", before: 73.6, after: 75 },
        { field: "weightSource", before: "health", after: "manual" },
      ],
    );
    expect(lineContent(line, null, FORMAT).details).toEqual([
      "키 175.0 → 180.0 cm",
      "오늘 몸무게 73.6 → 75.0 kg",
      "오늘의 건강 앱 값과 체지방률은 지워지고 넣은 값이 직접 기록이 됩니다.",
    ]);
  });

  it("고칠 때 목표를 바꾸면 전 → 후와 목표 날짜, 오늘부터 다시 정함", () => {
    const input = {
      ...GA_INPUT,
      goalAmountKg: 3,
      goalWeeks: 8,
      weightKg: 75,
    };
    const line = bodyLine("goal", { type: "save_body_profile", input }, [
      { field: "goalAmountKg", before: 5, after: 3 },
      { field: "goalWeeks", before: 13, after: 8 },
      { field: "goalSetOn", before: "2026-11-30", after: BODY_TODAY },
      { field: "goalTargetWeightKg", before: 70, after: 72 },
      { field: "goalTargetDate", before: "2027-03-01", after: "2027-02-01" },
    ]);
    expect(lineContent(line, null, FORMAT).details).toEqual([
      "목표 감량 5.0 kg · 13주 → 감량 3.0 kg · 8주",
      "→ 2027.2.1(월)까지 72.0 kg · 오늘부터 다시 정함",
      "오늘 몸무게 75.0 kg",
    ]);
  });

  it("몸무게 기록: 제목은 오늘, 출처가 바뀌면 괄호, 체지방률이 지워짐", () => {
    const content = lineContent(RECORD_LINE, null, FORMAT);
    expect(content.title).toBe("몸무게 기록: 오늘 72.4 kg");
    expect(content.details).toEqual([
      "73.6 → 72.4 kg (건강 앱 → 직접)",
      "이 날의 체지방률 21.4%는 지워집니다.",
    ]);
  });

  it("하루 기준: 전 → 후, 기초대사량 출처, 경고·상담 문장·숫자 안내·의학 조언 문구", () => {
    const content = lineContent(
      standardLine({
        warnings: ["weekly_loss_over_1kg", "below_bmr"],
        numbersShownToUserOnly: true,
        goalReached: true,
      }),
      null,
      FORMAT,
    );
    expect(content.title).toBe("하루 기준 바꾸기");
    expect(content.details).toEqual([
      "칼로리 1,800 → 2,140 kcal",
      "단백질 165 → 150 g",
      "기초대사량: 계산값(어림)",
      "목표가 끝나 유지 기준으로 계산했습니다. 새 목표는 몸 정보에서 정해 주세요.",
    ]);
    expect(content.warnings).toEqual([
      "한 주에 1 kg 넘게 빼는 목표입니다.",
      "하루 칼로리가 기초대사량보다 낮습니다.",
    ]);
    expect(content.warningNote).toBe(
      "무리한 목표는 건강을 해칠 수 있습니다. 적용하기 전에 의사나 영양 전문가와 상담해 보세요.",
    );
    expect(content.footnotes).toEqual([
      "건강 앱에서 가져온 값으로 계산해, 이 숫자는 AI에게 보내지 않고 여기에만 보입니다.",
      DISCLAIMER,
    ]);
  });

  it("F3-59 1번: 서버가 기초대사량 숫자를 주면 3번 줄과 below_bmr 경고에 숫자 (56.1, 반올림·쉼표)", () => {
    const calculated = lineContent(
      standardLine({
        bmrSource: "calculated",
        bmrKcal: 1673.75,
        warnings: ["below_bmr"],
      }),
      null,
      FORMAT,
    );
    expect(calculated.details).toContain(
      "기초대사량 1,674 kcal · 계산값(어림)",
    );
    expect(calculated.warnings).toEqual([
      "하루 칼로리가 기초대사량(1,674 kcal)보다 낮습니다.",
    ]);
    const entered = lineContent(
      standardLine({ bmrSource: "entered", bmrKcal: 1450 }),
      null,
      FORMAT,
    );
    expect(entered.details).toContain("기초대사량 1,450 kcal · 넣은 값");
  });

  it("F3-59 2번: 숫자가 없는 응답(B3-66 전 서버)은 지금 문장", () => {
    const content = lineContent(
      standardLine({ bmrSource: "entered", warnings: ["below_bmr"] }),
      null,
      FORMAT,
    );
    expect(content.details).toContain("기초대사량: 넣은 값");
    expect(content.warnings).toEqual([
      "하루 칼로리가 기초대사량보다 낮습니다.",
    ]);
  });

  it("지난 할 일 칸의 제목 한 줄 (50.1 표)", () => {
    const titles = [FIRST_SAVE_LINE, RECORD_LINE, standardLine()].map((line) =>
      bodyPastTitle(line.preview.action as never, BODY_TODAY),
    );
    expect(titles).toEqual([
      "몸 정보 저장",
      "몸무게 기록: 오늘 72.4 kg",
      "하루 기준 → 2,140 kcal · 단백질 150 g",
    ]);
  });
});

describe("F3-31 관찰 1·3 (design-v3 50.5)", () => {
  it("관찰 3: 저장 줄의 오늘 몸무게와 같은 오늘 몸무게 기록 줄은 숨긴다", () => {
    const same = bodyLine(
      "same",
      {
        type: "record_weight",
        date: BODY_TODAY,
        weightKg: 75,
        skeletalMuscleKg: null,
      },
      [],
    );
    expect([
      ...hiddenBodyLineIds([FIRST_SAVE_LINE, same, RECORD_LINE], BODY_TODAY),
    ]).toEqual(["same"]);
    // 저장 줄이 없으면 숨기지 않는다
    expect(hiddenBodyLineIds([same], BODY_TODAY).size).toBe(0);
  });

  it("관찰 1: 사유에 recommendation_out_of_range가 있으면 저장 줄은 처음에 빠져 있고 알림이 붙는다", () => {
    const choices = initialChoices([FIRST_SAVE_LINE, RECORD_LINE], true);
    expect(choices.save?.included).toBe(false);
    expect(choices.record?.included).toBe(true);
    expect(lineContent(FIRST_SAVE_LINE, null, FORMAT, true).warnings).toEqual([
      "이 목표로는 하루 기준을 낼 수 없습니다. 넣고 적용하면 몸 정보만 저장되고 하루 기준은 그대로입니다.",
    ]);
  });
});

describe("F3-31 몸 정보 사유 문구 (design-v3 50.4)", () => {
  const text = (...args: Parameters<typeof note>) =>
    reasonMessage(args[0], note(...args), BODY_TODAY);

  it("나이 밖은 나이를 넣고, 없으면 이 나이에는", () => {
    expect(
      text("age_out_of_range", {
        actionType: "recalculate_daily_standard",
        currentValues: [{ field: "age", value: 18 }],
      }),
    ).toBe(
      "18세에는 하루 기준을 추천하지 않습니다. 계산식이 19~78세 성인을 바탕으로 만든 것이라서입니다. 하루 기준은 설정에서 직접 넣어 주세요.",
    );
    expect(text("age_out_of_range")).toMatch(/^이 나이에는 /);
  });

  it("하루 기준 already_set은 지금 기준을 말한다 (설정 줄 문구가 아니다)", () => {
    expect(
      text("already_set", {
        actionType: "recalculate_daily_standard",
        currentValues: [
          { field: "dailyKcal", value: 2140 },
          { field: "dailyProteinG", value: 150 },
        ],
      }),
    ).toBe(
      "하루 기준은 이미 2,140 kcal · 단백질 150 g입니다. 지금 몸 정보로 다시 계산해도 같습니다.",
    );
  });

  it("칸 오류는 줄 이름 앞자리 + 칸 문구 (B3-45 9번 내일 72킬로)", () => {
    expect(
      text("invalid_input", {
        actionType: "record_weight",
        fieldErrors: [{ field: "date", code: "future_date" }],
      }),
    ).toBe("몸무게 기록: 오늘이나 그 전 날짜만 기록할 수 있습니다.");
  });

  it("① 없음·몸무게 없음·저장 불가", () => {
    expect(text("body_consent_required", { actionType: "record_weight" })).toBe(
      "몸 정보 저장 동의가 없어 대화로는 몸 정보를 다룰 수 없습니다. 몸 정보 화면에서 먼저 동의하고 넣어 주세요.",
    );
    expect(text("no_current_weight")).toMatch(/^몸무게 기록이 없어 /);
    expect(text("recommendation_out_of_range")).toMatch(
      /^계산한 기준이 저장할 수 있는 범위/,
    );
  });
});
