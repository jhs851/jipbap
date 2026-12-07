import type {
  BodyProfileReadView,
  BodyProfileView,
} from "../../../domain/body-profile.ts";
import type { BodyRecommendationView } from "../../../domain/body-recommendation.ts";
import {
  bodyOf,
  draftChanged,
  draftFromRead,
  limitDecimal,
  limitInteger,
  precheck,
} from "./body-input-draft";
import {
  fieldErrorText,
  formatBodyDate,
  formatKcal,
  goalFooterOf,
  profileRowsOf,
  weightSecondNoteOf,
} from "./body-profile-format";
import {
  recommendationRowsOf,
  sameAsCurrent,
  warningTextOf,
} from "./recommendation-format";

const TODAY = "2026-12-07";

/** 계산 예 가 (tickets-v3 묶음 나 공통 용어): 1991년생 남 175.0 cm 75.0 kg, 앉아서, 근력 함, 5 kg / 13주 감량 */
const PROFILE: BodyProfileView = {
  birthYear: 1991,
  sex: "male",
  heightCm: 175,
  heightSource: "manual",
  activity: "sedentary",
  strengthTraining: true,
  goalKind: "lose",
  goalAmountKg: 5,
  goalWeeks: 13,
  goalSetOn: "2026-12-07",
  goalTargetWeightKg: 70,
  goalTargetDate: "2027-03-08",
  bmrKcal: null,
  bmrMeasuredOn: null,
  bmrWeightKg: null,
};

function readOf(
  current: BodyProfileReadView["currentWeight"],
  profile: BodyProfileView | null = PROFILE,
): BodyProfileReadView {
  return { profile, currentWeight: current, staleWeight: null };
}

describe("표기 (48.2~48.4, v2 1.13)", () => {
  test("날짜는 올해면 월.일(요일), 아니면 연도를 붙인다", () => {
    expect(formatBodyDate("2026-12-01", TODAY)).toBe("12.1(화)");
    expect(formatBodyDate("2027-03-08", TODAY)).toBe("2027.3.8(월)");
  });

  test("칼로리는 반올림하고 쉼표, 음수도 그대로", () => {
    expect(formatKcal(1673.75)).toBe("1,674");
    expect(formatKcal(-190)).toBe("-190");
  });

  test("몸 정보 칸: 건강 앱 키는 글자로 알리고, 목표는 두 줄", () => {
    const rows = profileRowsOf({ ...PROFILE, heightSource: "health" }, TODAY);
    expect(rows.map((row) => row.value)).toEqual([
      "1991년 (35세)",
      "넣지 않음",
      "남",
      "175.0 cm · 건강 앱",
      "앉아서 지냄",
      "함",
      "감량 5.0 kg · 13주\n2027.3.8(월)까지 70.0 kg · 12.7(월)에 정함",
    ]);
  });

  test("기초대사량을 넣어 성별·키를 묻지 않았으면 그 칸이 없다", () => {
    const rows = profileRowsOf(
      {
        ...PROFILE,
        sex: null,
        heightCm: null,
        heightSource: null,
        bmrKcal: 1450,
        bmrMeasuredOn: "2026-12-01",
        bmrWeightKg: 75,
      },
      TODAY,
    );
    expect(rows.map((row) => row.label)).not.toContain("키");
    expect(rows[1].value).toBe("1,450 kcal · 12.1(화) 잰 값");
  });
});

describe("입력 화면 값 (48.3)", () => {
  test("몸무게 칸은 오늘 직접 기록이 있을 때만 채운다 (F3-29 10번)", () => {
    const todayManual = draftFromRead(
      readOf({ date: TODAY, weightKg: 75, source: "manual" }),
      [],
      TODAY,
    );
    expect(todayManual.weightKg).toBe("75.0");

    const old = readOf({
      date: "2026-12-05",
      weightKg: 73.6,
      source: "manual",
    });
    expect(draftFromRead(old, [], TODAY).weightKg).toBe("");
    expect(weightSecondNoteOf(old, TODAY)).toBe(
      "마지막 기록: 73.6 kg · 12.5(토) · 직접",
    );
  });

  test("오늘 건강 앱 기록이면 채우지 않고 바뀌는 것을 알린다", () => {
    const health = readOf({ date: TODAY, weightKg: 73.4, source: "health" });
    expect(draftFromRead(health, [], TODAY).weightKg).toBe("");
    expect(weightSecondNoteOf(health, TODAY)).toContain(
      "오늘 건강 앱 기록 73.4 kg이 있습니다.",
    );
  });

  test("소수 칸은 첫째 자리까지, 쉼표는 점으로. 정수 칸은 숫자만", () => {
    expect(limitDecimal("75.55")).toBe("75.5");
    expect(limitDecimal("75,5")).toBe("75.5");
    expect(limitInteger("19a91")).toBe("1991");
  });

  test("건강 앱 키를 고치지 않으면 health, 고치면 manual (F3-29 9번)", () => {
    const draft = draftFromRead(
      readOf(null, { ...PROFILE, heightSource: "health" }),
      [],
      TODAY,
    );
    expect(bodyOf({ ...draft, weightKg: "75.0" }).heightSource).toBe("health");
    expect(
      bodyOf({ ...draft, weightKg: "75.0", heightEdited: true }).heightSource,
    ).toBe("manual");
  });

  test("숫자는 JSON 숫자로, 빈 칸과 유지의 양·기간은 보내지 않는다", () => {
    const draft = draftFromRead(readOf(null), [], TODAY);
    const body = bodyOf({ ...draft, weightKg: "75.0", goalKind: "maintain" });
    expect(body.weightKg).toBe(75);
    expect(body.birthYear).toBe(1991);
    expect(body).not.toHaveProperty("skeletalMuscleKg");
    expect(body).not.toHaveProperty("goalAmountKg");
    expect(body).not.toHaveProperty("bmrKcal");
  });

  test("범위 밖 키는 앞 검사에서 그 칸 문구 (F3-29 6번)", () => {
    const draft = draftFromRead(readOf(null), [], TODAY);
    const errors = precheck(
      { ...draft, weightKg: "75.0", heightCm: "250.1" },
      TODAY,
    );
    expect(errors).toEqual([{ field: "heightCm", code: "out_of_range" }]);
    expect(
      fieldErrorText("heightCm", "out_of_range", {
        today: TODAY,
        goalKind: "lose",
      }),
    ).toBe("키는 100.0~250.0 cm 사이로 넣어 주세요.");
    expect(
      fieldErrorText("birthYear", "out_of_range", {
        today: TODAY,
        goalKind: null,
      }),
    ).toBe("태어난 해는 1926~2012년 사이로 넣어 주세요.");
  });

  test("불러온 값에서 바뀐 칸이 있을 때만 버리기 경고", () => {
    const loaded = draftFromRead(readOf(null), [], TODAY);
    expect(draftChanged(loaded, loaded)).toBe(false);
    expect(draftChanged({ ...loaded, heightCm: "176.0" }, loaded)).toBe(true);
  });

  test("목표 꼬리말: 새 목표, 같은 목표, 숫자 모자람", () => {
    const base = {
      kind: "lose" as const,
      weightKg: "75.0",
      amountKg: "5.0",
      weeks: "13",
      today: TODAY,
    };
    expect(goalFooterOf({ ...base, saved: null })).toBe(
      "2027.3.8(월)까지 70.0 kg (한 주에 약 0.38 kg)",
    );
    expect(goalFooterOf({ ...base, saved: PROFILE })).toBe(
      "지금 목표: 2027.3.8(월)까지 70.0 kg (12.7(월)에 정함). 양이나 기간을 바꾸면 오늘부터 다시 정합니다.",
    );
    expect(goalFooterOf({ ...base, weeks: "", saved: null })).toBe(
      "몸무게·양·기간을 넣으면 목표 날짜와 몸무게가 보입니다.",
    );
  });
});

describe("추천 기준 화면 칸 (48.4)", () => {
  const view: BodyRecommendationView = {
    kcal: 2140,
    proteinG: 150,
    bmr: { kcal: 1673.75, source: "calculated" },
    warnings: [],
    savable: true,
    remeasureBmr: false,
    goalReached: false,
    currentWeight: { date: TODAY, weightKg: 75, source: "manual" },
    staleWeight: null,
    disclaimer: "",
  };

  test("계산 예 가: 지금과 다르면 화살표, VoiceOver는 에서", () => {
    const rows = recommendationRowsOf(
      view,
      { dailyKcal: 1800, dailyProteinG: 165 },
      PROFILE,
      TODAY,
    );
    expect(
      rows.map((row) => row.parts.map((part) => part.text).join("")),
    ).toEqual([
      "1,800 → 2,140 kcal",
      "165 → 150 g",
      "1,674 kcal · 계산값(어림)",
      "75.0 kg · 12.7(월) · 직접",
      "감량 · 2027.3.8(월)까지 70.0 kg",
    ]);
    expect(rows[0].accessibilityLabel).toBe(
      "칼로리, 지금 1,800킬로칼로리에서 추천 2,140킬로칼로리",
    );
  });

  test("같으면 지금과 같음, 둘 다 같으면 닫기", () => {
    const current = { dailyKcal: 2140, dailyProteinG: 150 };
    const rows = recommendationRowsOf(view, current, PROFILE, TODAY);
    expect(rows[0].parts[0].text).toBe("2,140 kcal · 지금과 같음");
    expect(sameAsCurrent(view, current)).toBe(true);
  });

  test("계산 예 사: 저장 불가 숫자 뒤에 표시, 음수 그대로", () => {
    const rows = recommendationRowsOf(
      { ...view, kcal: -190, savable: false },
      { dailyKcal: 1800, dailyProteinG: 165 },
      PROFILE,
      TODAY,
    );
    expect(rows[0].parts.map((part) => part.text).join("")).toBe(
      "1,800 → -190 kcal · 저장할 수 없는 값",
    );
  });

  test("넣은 기초대사량은 잰 날과, 기초대사량보다 낮음 경고는 정수로", () => {
    const entered = {
      ...view,
      bmr: { kcal: 2220, source: "entered" as const },
    };
    const rows = recommendationRowsOf(
      entered,
      null,
      {
        ...PROFILE,
        bmrKcal: 2220,
        bmrMeasuredOn: "2026-12-01",
        bmrWeightKg: 60,
      },
      TODAY,
    );
    expect(rows[2].parts[0].text).toBe("2,220 kcal · 넣은 값 (12.1(화) 잰 값)");
    expect(warningTextOf("below_bmr", view)).toBe(
      "하루 칼로리가 기초대사량(1,674 kcal)보다 낮습니다.",
    );
  });
});
