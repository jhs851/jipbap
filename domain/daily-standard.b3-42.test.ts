/**
 * B3-42 하루 기준 계산 함수 (docs/tickets-v3.md B3-42, 묶음 나 "계산 예" 가~파, docs/v3-plan.md 2.5).
 * 계산 예의 날짜는 2026-12-07(월)이다.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  type BmrInput,
  type DailyStandardInput,
  type DailyStandardResult,
  goalTargetOf,
  recommendDailyStandard,
} from "./daily-standard.ts";

const TODAY = "2026-12-07";

const MAN_175: BmrInput = { kind: "formula", sex: "male", heightCm: 175 };

/** 계산 예 가의 사람(남, 1991년생, 175 cm, 75.0 kg, 앉아서 지냄, 근력 운동 함)에 목표만 바꾼다. 목표는 오늘 정한다. */
function exampleGa(
  goal:
    | { kind: "maintain" }
    | { kind: "lose" | "gain"; amountKg: number; weeks: number },
  overrides: Partial<DailyStandardInput> = {},
): DailyStandardInput {
  return withGoal(
    {
      today: TODAY,
      birthYear: 1991,
      currentWeightKg: 75,
      activity: "sedentary",
      strengthTraining: true,
      goal: { kind: "maintain" },
      bmr: MAN_175,
      ...overrides,
    },
    goal,
  );
}

function withGoal(
  input: DailyStandardInput,
  goal:
    | { kind: "maintain" }
    | { kind: "lose" | "gain"; amountKg: number; weeks: number },
): DailyStandardInput {
  if (goal.kind === "maintain") return { ...input, goal };
  return {
    ...input,
    goal: {
      kind: goal.kind,
      ...goalTargetOf(goal, input.currentWeightKg, input.today),
    },
  };
}

function recommended(result: DailyStandardResult) {
  if (!result.ok) throw new Error(`추천이 나와야 한다: ${result.reason}`);
  return result;
}

describe("B3-42 1번: 계산 예 가~차가 표의 값과 같다", () => {
  it("가: 감량 5 kg / 13주, 근력 운동 함 → 1,673.75 · 2,140 kcal · 150 g, 경고 없음", () => {
    expect(
      recommendDailyStandard(
        exampleGa({ kind: "lose", amountKg: 5, weeks: 13 }),
      ),
    ).toEqual({
      ok: true,
      kcal: 2140,
      proteinG: 150,
      bmr: { kcal: 1673.75, source: "calculated" },
      warnings: [],
      savable: true,
      remeasureBmr: false,
      goalReached: false,
    });
  });

  it("나: 근력 운동 안 함, 유지 → 2,560 kcal · 68 g", () => {
    const result = recommended(
      recommendDailyStandard(
        exampleGa({ kind: "maintain" }, { strengthTraining: false }),
      ),
    );
    expect(result).toMatchObject({
      kcal: 2560,
      proteinG: 68,
      bmr: { kcal: 1673.75, source: "calculated" },
      warnings: [],
      savable: true,
    });
  });

  it("다: 근력 운동 함, 유지 → 2,560 kcal · 120 g", () => {
    expect(
      recommended(recommendDailyStandard(exampleGa({ kind: "maintain" }))),
    ).toMatchObject({ kcal: 2560, proteinG: 120, warnings: [], savable: true });
  });

  it("라: 감량 5 kg / 5주(주 1.0 kg) → 1,460 kcal · 150 g, 주 경고 없음, 기초대사량 경고 있음", () => {
    expect(
      recommended(
        recommendDailyStandard(
          exampleGa({ kind: "lose", amountKg: 5, weeks: 5 }),
        ),
      ),
    ).toMatchObject({
      kcal: 1460,
      proteinG: 150,
      warnings: ["below_bmr"],
      savable: true,
    });
  });

  it("마: 감량 5 kg / 4주(주 1.25 kg) → 1,190 kcal, 주 경고 + 기초대사량 경고, 저장은 된다", () => {
    expect(
      recommended(
        recommendDailyStandard(
          exampleGa({ kind: "lose", amountKg: 5, weeks: 4 }),
        ),
      ),
    ).toMatchObject({
      kcal: 1190,
      proteinG: 150,
      warnings: ["weekly_loss_over_1kg", "below_bmr"],
      savable: true,
    });
  });

  it("바: 증량 5 kg / 4주, 근력 운동 함 → 3,940 kcal · 120 g, 증량 경고", () => {
    expect(
      recommended(
        recommendDailyStandard(
          exampleGa({ kind: "gain", amountKg: 5, weeks: 4 }),
        ),
      ),
    ).toMatchObject({
      kcal: 3940,
      proteinG: 120,
      warnings: ["weekly_gain_over_1kg"],
      savable: true,
    });
  });

  it("사: 감량 5 kg / 2주 → 약 −189 kcal, 저장 불가", () => {
    const result = recommended(
      recommendDailyStandard(
        exampleGa({ kind: "lose", amountKg: 5, weeks: 2 }),
      ),
    );
    expect(result.kcal).toBe(-190);
    expect(result.savable).toBe(false);
    expect(result.warnings).toEqual(["weekly_loss_over_1kg", "below_bmr"]);
  });

  it("아: 남 2006년생 190 cm 120.0 kg 매우 활동적, 근력 운동 함, 유지 → 2,292.5 · 5,160 kcal · 192 g, 저장 불가", () => {
    expect(
      recommendDailyStandard({
        today: TODAY,
        birthYear: 2006,
        currentWeightKg: 120,
        activity: "very_active",
        strengthTraining: true,
        goal: { kind: "maintain" },
        bmr: { kind: "formula", sex: "male", heightCm: 190 },
      }),
    ).toMatchObject({
      ok: true,
      kcal: 5160,
      proteinG: 192,
      bmr: { kcal: 2292.5, source: "calculated" },
      warnings: [],
      savable: false,
    });
  });

  const exampleJa: DailyStandardInput = {
    today: TODAY,
    birthYear: 1996,
    currentWeightKg: 60,
    activity: "sedentary",
    strengthTraining: false,
    goal: { kind: "maintain" },
    bmr: { kind: "formula", sex: "female", heightCm: 160 },
  };

  it("자: 여 1996년생 160 cm 60.0 kg, 유지 → 계산 1,289 · 1,970 kcal · 55 g (Mifflin-St Jeor)", () => {
    expect(recommendDailyStandard(exampleJa)).toEqual({
      ok: true,
      kcal: 1970,
      proteinG: 55,
      bmr: { kcal: 1289, source: "calculated" },
      warnings: [],
      savable: true,
      remeasureBmr: false,
      goalReached: false,
    });
  });

  it("차: 자에 기초대사량 1,450을 넣음 → 넣은 값을 쓴다, 2,220 kcal · 55 g", () => {
    expect(
      recommendDailyStandard({
        ...exampleJa,
        bmr: { kind: "entered", kcal: 1450, weightKg: 60 },
      }),
    ).toEqual({
      ok: true,
      kcal: 2220,
      proteinG: 55,
      bmr: { kcal: 1450, source: "entered" },
      warnings: [],
      savable: true,
      remeasureBmr: false,
      goalReached: false,
    });
  });
});

describe("B3-42 2번: 활동 계수와 단백질 g/kg", () => {
  const entered = (activity: DailyStandardInput["activity"]) =>
    recommended(
      recommendDailyStandard({
        today: TODAY,
        birthYear: 1991,
        currentWeightKg: 100,
        activity,
        strengthTraining: false,
        goal: { kind: "maintain" },
        bmr: { kind: "entered", kcal: 2000, weightKg: 100 },
      }),
    );

  it("3단계가 1.53 / 1.76 / 2.25다", () => {
    expect(entered("sedentary").kcal).toBe(3060);
    expect(entered("active").kcal).toBe(3520);
    expect(entered("very_active").kcal).toBe(4500);
  });

  const protein = (
    strengthTraining: boolean,
    goal:
      | { kind: "maintain" }
      | { kind: "lose" | "gain"; amountKg: number; weeks: number },
  ) =>
    recommended(
      recommendDailyStandard(
        exampleGa(goal, { strengthTraining, currentWeightKg: 100 }),
      ),
    ).proteinG;

  it("안 함 0.91 (유지·감량·증량 모두), 함 1.6 (유지·증량), 함 + 감량 2.0 — 지금 몸무게에 곱한다", () => {
    expect(protein(false, { kind: "maintain" })).toBe(91);
    expect(protein(false, { kind: "lose", amountKg: 5, weeks: 13 })).toBe(91);
    expect(protein(false, { kind: "gain", amountKg: 5, weeks: 13 })).toBe(91);
    expect(protein(true, { kind: "maintain" })).toBe(160);
    expect(protein(true, { kind: "gain", amountKg: 5, weeks: 13 })).toBe(160);
    expect(protein(true, { kind: "lose", amountKg: 5, weeks: 13 })).toBe(200);
  });
});

describe("B3-42 3번: 반올림 (칼로리 10 kcal, 단백질 1 g), 경고는 반올림 전 값으로", () => {
  it("가 2,137.76 → 2,140, 자 54.6 → 55 (위 1번), 0.5는 올린다", () => {
    // 넣은 기초대사량 1,450 × 1.53 = 2,218.5 → 2,220 (차). 단백질 0.91 × 55.0 = 50.05 → 50, × 60.5 = 55.055 → 55.
    const at = (weight: number) =>
      recommended(
        recommendDailyStandard({
          today: TODAY,
          birthYear: 1996,
          currentWeightKg: weight,
          activity: "sedentary",
          strengthTraining: false,
          goal: { kind: "maintain" },
          bmr: { kind: "entered", kcal: 1450, weightKg: weight },
        }),
      );
    expect(at(55).proteinG).toBe(50);
    expect(at(60.5).proteinG).toBe(55);
    // 1.6 × 75.3 = 120.48 → 120, × 75.4 = 120.64 → 121
    expect(
      recommended(
        recommendDailyStandard(
          exampleGa({ kind: "maintain" }, { currentWeightKg: 75.3 }),
        ),
      ).proteinG,
    ).toBe(120);
    expect(
      recommended(
        recommendDailyStandard(
          exampleGa({ kind: "maintain" }, { currentWeightKg: 75.4 }),
        ),
      ).proteinG,
    ).toBe(121);
    // 기초대사량 2,222 × 2.25 = 4,999.5 → 5,000 (499.95를 10 단위로 올림)
    expect(
      recommended(
        recommendDailyStandard({
          today: TODAY,
          birthYear: 1991,
          currentWeightKg: 80,
          activity: "very_active",
          strengthTraining: false,
          goal: { kind: "maintain" },
          bmr: { kind: "entered", kcal: 2222, weightKg: 80 },
        }),
      ).kcal,
    ).toBe(5000);
  });

  it("기초대사량 경고는 반올림 전 값으로 판단한다", () => {
    // 넣은 기초대사량 B, 활동적(1.76), 지금 80.0 kg → 목표 몸무게까지 감량 (남은 날을 날짜로 정함)
    const lose = (bmrKcal: number, targetWeightKg: number, days: number) =>
      recommended(
        recommendDailyStandard({
          today: TODAY,
          birthYear: 1991,
          currentWeightKg: 80,
          activity: "active",
          strengthTraining: false,
          goal: {
            kind: "lose",
            targetWeightKg,
            targetDate: addDaysForTest(TODAY, days),
          },
          bmr: { kind: "entered", kcal: bmrKcal, weightKg: 80 },
        }),
      );
    // 1,002 × 1.76 = 1,763.52 − 7.6 × 7,700 ÷ 77 (760) = 1,003.52 → 반올림 1,000은 1,002보다 낮지만 반올림 전은 높다 → 경고 없음
    expect(lose(1002, 72.4, 77)).toMatchObject({ kcal: 1000, warnings: [] });
    // 1,000 × 1.76 = 1,760 − 8.0 × 7,700 ÷ 81 (760.49…) = 999.51 → 반올림 1,000은 같지만 반올림 전은 낮다 → 경고
    expect(lose(1000, 72, 81)).toMatchObject({
      kcal: 1000,
      warnings: ["below_bmr"],
    });
  });
});

describe("B3-42 4번: 경고 경계", () => {
  it("주에 빼는 양이 정확히 1.0 kg(라)이면 주 경고가 없고, 넘으면(마) 있다", () => {
    expect(
      recommended(
        recommendDailyStandard(
          exampleGa({ kind: "lose", amountKg: 5, weeks: 5 }),
        ),
      ).warnings,
    ).not.toContain("weekly_loss_over_1kg");
    expect(
      recommended(
        recommendDailyStandard(
          exampleGa({ kind: "lose", amountKg: 5, weeks: 4 }),
        ),
      ).warnings,
    ).toContain("weekly_loss_over_1kg");
    // 1.0 kg을 아주 조금 넘음: 5.1 kg / 5주(주 1.02 kg)
    expect(
      recommended(
        recommendDailyStandard(
          exampleGa({ kind: "lose", amountKg: 5.1, weeks: 5 }),
        ),
      ).warnings,
    ).toContain("weekly_loss_over_1kg");
  });

  it("증량도 같다: 주 1.0 kg은 경고 없음, 넘으면(바) 있음", () => {
    expect(
      recommended(
        recommendDailyStandard(
          exampleGa({ kind: "gain", amountKg: 5, weeks: 5 }),
        ),
      ).warnings,
    ).toEqual([]);
    expect(
      recommended(
        recommendDailyStandard(
          exampleGa({ kind: "gain", amountKg: 5, weeks: 4 }),
        ),
      ).warnings,
    ).toEqual(["weekly_gain_over_1kg"]);
  });

  /** 넣은 기초대사량 1,000, 활동적(1.76) → 하루 쓰는 1,760. 감량 X kg / 11주(77일). */
  const bmr1000 = (amountKg: number) =>
    recommended(
      recommendDailyStandard(
        withGoal(
          {
            today: TODAY,
            birthYear: 1991,
            currentWeightKg: 60,
            activity: "active",
            strengthTraining: true,
            goal: { kind: "maintain" },
            bmr: { kind: "entered", kcal: 1000, weightKg: 60 },
          },
          { kind: "lose", amountKg, weeks: 11 },
        ),
      ),
    );

  it("하루 칼로리가 기초대사량과 같으면 경고가 없고, 낮으면 있다", () => {
    // 7.6 × 7,700 ÷ 77 = 760 → 1,760 − 760 = 1,000 = 기초대사량
    const equal = bmr1000(7.6);
    expect(equal.kcal).toBe(1000);
    expect(equal.warnings).toEqual([]);
    // 7.7 × 7,700 ÷ 77 = 770 → 990 < 1,000
    const below = bmr1000(7.7);
    expect(below.kcal).toBe(990);
    expect(below.warnings).toEqual(["below_bmr"]);
  });
});

describe("B3-42 5번: 저장 불가 경계 (칼로리 1,000~5,000, 단백질 30~400)", () => {
  /** 넣은 기초대사량 bmr, 활동량, 근력 운동, 목표, 몸무게로 계산 */
  const calc = (input: {
    bmrKcal: number;
    activity: DailyStandardInput["activity"];
    weightKg: number;
    strengthTraining: boolean;
    goal?:
      | { kind: "maintain" }
      | { kind: "lose" | "gain"; amountKg: number; weeks: number };
  }) =>
    recommended(
      recommendDailyStandard(
        withGoal(
          {
            today: TODAY,
            birthYear: 1991,
            currentWeightKg: input.weightKg,
            activity: input.activity,
            strengthTraining: input.strengthTraining,
            goal: { kind: "maintain" },
            bmr: {
              kind: "entered",
              kcal: input.bmrKcal,
              weightKg: input.weightKg,
            },
          },
          input.goal ?? { kind: "maintain" },
        ),
      ),
    );

  it("칼로리 1,000은 저장할 수 있고 990은 저장 불가", () => {
    const base = {
      bmrKcal: 1000,
      activity: "active" as const,
      weightKg: 60,
      strengthTraining: true,
    };
    expect(
      calc({ ...base, goal: { kind: "lose", amountKg: 7.6, weeks: 11 } }),
    ).toMatchObject({ kcal: 1000, proteinG: 120, savable: true });
    expect(
      calc({ ...base, goal: { kind: "lose", amountKg: 7.7, weeks: 11 } }),
    ).toMatchObject({ kcal: 990, proteinG: 120, savable: false });
  });

  it("칼로리 5,000은 저장할 수 있고 5,010은 저장 불가", () => {
    const base = {
      activity: "very_active" as const,
      weightKg: 80,
      strengthTraining: false,
    };
    // 2,224 × 2.25 = 5,004 → 5,000, 2,225 × 2.25 = 5,006.25 → 5,010
    expect(calc({ ...base, bmrKcal: 2224 })).toMatchObject({
      kcal: 5000,
      savable: true,
    });
    expect(calc({ ...base, bmrKcal: 2225 })).toMatchObject({
      kcal: 5010,
      savable: false,
    });
  });

  it("단백질 30은 저장할 수 있고 29는 저장 불가 (칼로리는 범위 안)", () => {
    const base = {
      bmrKcal: 1000,
      activity: "sedentary" as const,
      strengthTraining: false,
    };
    // 0.91 × 33.0 = 30.03 → 30, 0.91 × 32.9 = 29.939 → 30, 0.91 × 32.4 = 29.484 → 29
    expect(calc({ ...base, weightKg: 33 })).toMatchObject({
      kcal: 1530,
      proteinG: 30,
      savable: true,
    });
    expect(calc({ ...base, weightKg: 32.4 })).toMatchObject({
      kcal: 1530,
      proteinG: 29,
      savable: false,
    });
  });

  it("단백질 400은 저장할 수 있고 401은 저장 불가 (칼로리는 범위 안)", () => {
    const base = {
      bmrKcal: 2000,
      activity: "sedentary" as const,
      strengthTraining: true,
    };
    // 2.0 × 200.0 = 400, 2.0 × 200.3 = 400.6 → 401. 감량 1 kg / 104주라 칼로리는 3,060 − 10.6 ≈ 3,050.
    const goal = { kind: "lose" as const, amountKg: 1, weeks: 104 };
    expect(calc({ ...base, weightKg: 200, goal })).toMatchObject({
      kcal: 3050,
      proteinG: 400,
      savable: true,
    });
    expect(calc({ ...base, weightKg: 200.3, goal })).toMatchObject({
      kcal: 3050,
      proteinG: 401,
      savable: false,
    });
  });

  it("둘 중 하나만 밖이어도 저장 불가: 칼로리만 밖(아), 단백질만 밖(위)", () => {
    // 아: 5,160 kcal · 192 g (단백질은 범위 안)
    expect(
      recommendDailyStandard({
        today: TODAY,
        birthYear: 2006,
        currentWeightKg: 120,
        activity: "very_active",
        strengthTraining: true,
        goal: { kind: "maintain" },
        bmr: { kind: "formula", sex: "male", heightCm: 190 },
      }),
    ).toMatchObject({ proteinG: 192, savable: false });
  });
});

describe("B3-42 6번: 나이 경계 (계산 예 카, 2026년)", () => {
  const atBirthYear = (birthYear: number, bmr: BmrInput = MAN_175) =>
    recommendDailyStandard(exampleGa({ kind: "maintain" }, { birthYear, bmr }));

  it("2007년생(19세)·1948년생(78세)은 추천이 나온다", () => {
    expect(atBirthYear(2007).ok).toBe(true);
    expect(atBirthYear(1948).ok).toBe(true);
  });

  it("2008년생(18세)·1947년생(79세)은 나이 밖", () => {
    expect(atBirthYear(2008)).toEqual({
      ok: false,
      reason: "age_out_of_range",
      age: 18,
    });
    expect(atBirthYear(1947)).toEqual({
      ok: false,
      reason: "age_out_of_range",
      age: 79,
    });
  });

  it("기초대사량을 넣었어도 같다", () => {
    const entered: BmrInput = { kind: "entered", kcal: 1700, weightKg: 75 };
    expect(atBirthYear(2007, entered).ok).toBe(true);
    expect(atBirthYear(1948, entered).ok).toBe(true);
    expect(atBirthYear(2008, entered)).toMatchObject({
      ok: false,
      reason: "age_out_of_range",
    });
    expect(atBirthYear(1947, entered)).toMatchObject({
      ok: false,
      reason: "age_out_of_range",
    });
  });

  it("나이는 오늘의 해로 센다: 2027-01-01이면 2008년생이 19세", () => {
    expect(
      recommendDailyStandard(
        exampleGa(
          { kind: "maintain" },
          { birthYear: 2008, today: "2027-01-01" },
        ),
      ).ok,
    ).toBe(true);
  });
});

describe("B3-42 7번: 넣은 기초대사량 다시 재기 권함 (계산 예 타, 넣은 날 몸무게 60.0)", () => {
  const at = (currentWeightKg: number) =>
    recommended(
      recommendDailyStandard({
        today: TODAY,
        birthYear: 1996,
        currentWeightKg,
        activity: "sedentary",
        strengthTraining: false,
        goal: { kind: "maintain" },
        bmr: { kind: "entered", kcal: 1450, weightKg: 60 },
      }),
    ).remeasureBmr;

  it("지금 몸무게 65.0·55.0이면 권함 없음, 65.1·54.9면 권함 (5 kg 넘게)", () => {
    expect(at(65)).toBe(false);
    expect(at(55)).toBe(false);
    expect(at(65.1)).toBe(true);
    expect(at(54.9)).toBe(true);
  });

  it("식으로 계산한 기초대사량에는 권함이 없다", () => {
    expect(
      recommended(
        recommendDailyStandard(
          exampleGa({ kind: "maintain" }, { currentWeightKg: 90 }),
        ),
      ).remeasureBmr,
    ).toBe(false);
  });
});

describe("Q-T3-6 A (327행): 목표 몸무게·목표 날짜로 남은 양 ÷ 남은 날 (B3-43 6번이 이 함수를 쓴다)", () => {
  it("가의 목표를 2026-12-07에 정하면 목표 몸무게 70.0, 목표 날짜 2027-03-08", () => {
    expect(
      goalTargetOf({ kind: "lose", amountKg: 5, weeks: 13 }, 75, TODAY),
    ).toEqual({ targetWeightKg: 70, targetDate: "2027-03-08" });
    expect(
      goalTargetOf({ kind: "gain", amountKg: 2.5, weeks: 4 }, 60.3, TODAY),
    ).toEqual({ targetWeightKg: 62.8, targetDate: "2027-01-04" });
  });

  const exampleGaGoal = {
    kind: "lose" as const,
    targetWeightKg: 70,
    targetDate: "2027-03-08",
  };

  it("파: 2027-01-04(36세, 남은 63일), 지금 몸무게 73.0 → 1,648.75 · 2,160 kcal · 146 g, 경고 없음", () => {
    expect(
      recommendDailyStandard({
        ...exampleGa({ kind: "maintain" }),
        today: "2027-01-04",
        currentWeightKg: 73,
        goal: exampleGaGoal,
      }),
    ).toEqual({
      ok: true,
      kcal: 2160,
      proteinG: 146,
      bmr: { kcal: 1648.75, source: "calculated" },
      warnings: [],
      savable: true,
      remeasureBmr: false,
      goalReached: false,
    });
  });

  const recalc = (today: string, currentWeightKg: number) =>
    recommended(
      recommendDailyStandard({
        today,
        birthYear: 1991,
        currentWeightKg,
        activity: "sedentary",
        strengthTraining: true,
        goal: exampleGaGoal,
        bmr: MAN_175,
      }),
    );

  it("목표 날짜 전날은 남은 1일로 계산한다", () => {
    const result = recalc("2027-03-07", 70.1);
    expect(result.goalReached).toBe(false);
    // 36세 70.1 kg: 1,619.75 × 1.53 = 2,478.22 − 0.1 kg × 7,700 ÷ 1일(770) = 1,708.22 → 1,710. 주 0.7 kg
    expect(result).toMatchObject({ kcal: 1710, warnings: [] });
  });

  it("목표 날짜가 오늘이거나 지났으면 유지로 계산하고 goalReached (단백질도 유지 기준 1.6)", () => {
    for (const today of ["2027-03-08", "2027-04-01"]) {
      const result = recalc(today, 72);
      // 36세 남 175 cm 72.0 kg: 720 + 1,093.75 − 180 + 5 = 1,638.75 × 1.53 = 2,507.29 → 2,510
      expect(result).toMatchObject({
        kcal: 2510,
        proteinG: 115,
        warnings: [],
        goalReached: true,
      });
    }
  });

  it("감량 목표는 지금 몸무게가 목표 이하면 닿음, 0.1 kg 위면 아직", () => {
    expect(recalc("2027-01-04", 70).goalReached).toBe(true);
    expect(recalc("2027-01-04", 69.5).goalReached).toBe(true);
    expect(recalc("2027-01-04", 70.1).goalReached).toBe(false);
  });

  it("증량 목표는 지금 몸무게가 목표 이상이면 닿음", () => {
    const gain = (currentWeightKg: number) =>
      recommended(
        recommendDailyStandard({
          today: "2027-01-04",
          birthYear: 1991,
          currentWeightKg,
          activity: "sedentary",
          strengthTraining: true,
          goal: {
            kind: "gain",
            targetWeightKg: 80,
            targetDate: "2027-03-08",
          },
          bmr: MAN_175,
        }),
      );
    expect(gain(80).goalReached).toBe(true);
    expect(gain(80.4).goalReached).toBe(true);
    expect(gain(79.9).goalReached).toBe(false);
  });

  it("유지 목표는 goalReached가 없다", () => {
    expect(
      recommended(recommendDailyStandard(exampleGa({ kind: "maintain" })))
        .goalReached,
    ).toBe(false);
  });
});

describe("B3-42 8번: AI·DB·시계를 부르지 않는다", () => {
  it("오늘은 인자로 받고 파일 안에 시계·네트워크·DB가 없다 (import는 domain/purity.test.ts가 본다)", () => {
    const source = readFileSync(
      resolve(process.cwd(), "domain/daily-standard.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/Date\.now|new Date\(|performance\.now/);
    expect(source).not.toMatch(/fetch\(|process\.env/);
  });
});

function addDaysForTest(date: string, days: number): string {
  const ms = Date.parse(`${date}T00:00:00Z`) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}
